import type { Connection, Model } from 'mongoose';
import { Types } from 'mongoose';
import { OrdersService } from './orders.service.js';
import { Order, OrderSchema } from './schemas/order.schema.js';
import { Product } from '../products/schemas/product.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { Cart } from '../cart/schemas/cart.schema.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';

describe('OrdersService', () => {
  const customerId = new Types.ObjectId();
  const productId = new Types.ObjectId();
  const customer = {
    _id: customerId,
    name: 'A Customer',
    email: 'customer@example.com',
  };
  const product = {
    _id: productId,
    name: 'A Product',
    price: 125,
    costPrice: 50,
    imageUrl: 'product.jpg',
  };
  const dto: CreateOrderDto = {
    idempotencyKey: '8e03978e-40d5-43e8-bc93-6894a57f9324',
    items: [
      { productId: productId.toString(), quantity: 1 },
      { productId: productId.toString(), quantity: 2 },
    ],
    shippingAddress: {
      fullName: 'A Customer',
      phone: '9876543210',
      addressLine1: '1 Market Road',
      addressLine2: '',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411001',
      country: 'India',
    },
  };

  it('casts JWT customer IDs to ObjectIds for order ownership queries', () => {
    const customerIdPath = OrderSchema.path('customerId');

    expect(customerIdPath.instance).toBe('ObjectId');
    expect(customerIdPath.cast(customerId.toString())).toEqual(customerId);
  });

  it('declares the product reference needed to load images for older orders', () => {
    const itemsPath = OrderSchema.path('items');

    expect(itemsPath.schema.path('productId').options.ref).toBe('Product');
  });

  it('keeps cost snapshots private on customer order reads', () => {
    const itemsPath = OrderSchema.path('items');

    expect(itemsPath.schema.path('costPrice').options.select).toBe(false);
  });

  it('persists payment status with a pending default', () => {
    const paymentStatusPath = OrderSchema.path('paymentStatus');

    expect(paymentStatusPath.instance).toBe('String');
    expect(paymentStatusPath.options.default).toBe('pending');
  });

  function createService(orderCreate = vi.fn().mockImplementation(async (orders) => orders)) {
    const session = {
      withTransaction: vi.fn(async (callback: () => Promise<void>) => callback()),
      endSession: vi.fn(),
    };
    const connection = {
      startSession: vi.fn().mockResolvedValue(session),
    };
    const orderFind = {
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    };
    const orderById = {
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(null),
    };
    const orderLookup = {
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(null),
    };
    const orderUpdate = {
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(null),
    };
    const userModel = {
      findOne: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue(customer),
        }),
      }),
    };
    const productModel = {
      findOneAndUpdate: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(product),
      }),
      updateOne: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
      }),
      bulkWrite: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
    };
    const orderModel = {
      create: orderCreate,
      find: vi.fn().mockReturnValue(orderFind),
      findById: vi.fn().mockReturnValue(orderById),
      findOne: vi.fn().mockReturnValue(orderLookup),
      findOneAndUpdate: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(null),
      }),
      findByIdAndUpdate: vi.fn().mockReturnValue({
        populate: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(null),
      }),
    };
    const cartModel = {
      updateOne: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
      }),
    };
    const couponsService = {
      validateCode: vi.fn(),
    };
    const service = new OrdersService(
      orderModel as unknown as Model<Order>,
      productModel as unknown as Model<Product>,
      userModel as unknown as Model<User>,
      cartModel as unknown as Model<Cart>,
      couponsService as never,
      connection as unknown as Connection,
    );

    return { service, orderModel, orderFind, orderById, orderLookup, orderUpdate, productModel, cartModel, couponsService, connection, session };
  }

  it('uses database prices, merges duplicate products, and reserves stock', async () => {
    const orderCreate = vi.fn().mockImplementation(async (orders) => orders);
    const { service, productModel, cartModel, session } = createService(orderCreate);

    const result = await service.checkout(customerId.toString(), dto);

    expect(productModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(productModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: productId.toString(),
        isActive: true,
        stock: { $gte: 3 },
      },
      { $inc: { stock: -3 } },
      { new: true, session },
    );
    expect(productModel.findOneAndUpdate.mock.results[0].value.select).toHaveBeenCalledWith('+costPrice');
    expect(orderCreate).toHaveBeenCalledWith(
      [expect.objectContaining({
        customerId,
        idempotencyKey: dto.idempotencyKey,
        items: [
          expect.objectContaining({ price: 125, costPrice: 50, quantity: 3, imageUrl: 'product.jpg' }),
        ],
        total: 375,
        status: 'pending',
        paymentMethod: 'COD',
      })],
      { session },
    );
    expect(result.order.total).toBe(375);
    expect(cartModel.updateOne).toHaveBeenCalledWith(
      { userId: customerId },
      { $set: { items: [] } },
      { session },
    );
  });

  it('revalidates coupons against database prices and stores the calculated discount', async () => {
    const orderCreate = vi.fn().mockImplementation(async (orders) => orders);
    const { service, couponsService, orderModel } = createService(orderCreate);
    couponsService.validateCode.mockResolvedValue({
      code: 'SAVE10',
      discountType: 'percentage',
      discountValue: 10,
      discountAmount: 37.5,
    });

    await service.checkout(customerId.toString(), Object.assign({}, dto, { couponCode: ' save10 ' }));

    expect(couponsService.validateCode).toHaveBeenCalledWith('save10', 375);
    expect(orderModel.create).toHaveBeenCalledWith([expect.objectContaining({
      subtotal: 375,
      discount: 37.5,
      couponCode: 'SAVE10',
      total: 337.5,
    })], expect.objectContaining({ session: expect.any(Object) }));
  });

  it('returns an existing order for a retried checkout without reserving stock twice', async () => {
    const existingOrder = { _id: new Types.ObjectId(), orderNumber: 'PS-existing' };
    const { service, orderLookup, productModel, connection } = createService();
    orderLookup.exec.mockResolvedValue(existingOrder);

    await expect(service.checkout(customerId.toString(), {
      idempotencyKey: dto.idempotencyKey,
      items: [],
      shippingAddress: undefined,
    })).resolves.toEqual({
      message: 'Order placed successfully',
      order: existingOrder,
    });

    expect(productModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(connection.startSession).not.toHaveBeenCalled();
  });

  it('aborts the checkout transaction when coupon validation fails', async () => {
    const { service, productModel, couponsService, session } = createService();
    couponsService.validateCode.mockRejectedValue(new Error('Coupon expired'));

    await expect(service.checkout(customerId.toString(), Object.assign({}, dto, { couponCode: 'EXPIRED' })))
      .rejects.toThrow('Coupon expired');
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
    expect(productModel.updateOne).not.toHaveBeenCalled();
  });

  it('loads product images for existing orders without image snapshots', async () => {
    const { service, orderModel, orderFind } = createService();

    await service.myOrders(customerId.toString());

    expect(orderModel.find).toHaveBeenCalledWith({ customerId: customerId.toString() });
    expect(orderFind.populate).toHaveBeenCalledWith('items.productId', 'imageUrl');
  });

  it('returns only the requested order with customer and product image details', async () => {
    const order = { _id: new Types.ObjectId(), orderNumber: 'PS-123' };
    const { service, orderModel, orderById } = createService();
    orderById.exec.mockResolvedValue(order);

    await expect(service.orderDetails(order._id.toString())).resolves.toBe(order);
    expect(orderModel.findById).toHaveBeenCalledWith(order._id.toString());
    expect(orderById.populate).toHaveBeenNthCalledWith(1, 'customerId', 'name email');
    expect(orderById.populate).toHaveBeenNthCalledWith(2, 'items.productId', 'imageUrl');
  });

  it('returns not found for a missing order detail request', async () => {
    const { service } = createService();
    await expect(service.orderDetails(new Types.ObjectId().toString())).rejects.toThrow('Order not found');
  });

  it('accepts a return request for an owned delivered order within seven days', async () => {
    const orderId = new Types.ObjectId();
    const deliveredOrder = {
      _id: orderId,
      customerId,
      status: 'delivered',
      deliveredAt: new Date(),
    };
    const updatedOrder = {
      ...deliveredOrder,
      returnRequest: { status: 'requested', reason: 'Item arrived damaged', requestedAt: new Date() },
    };
    const { service, orderModel, orderLookup, orderUpdate } = createService();
    orderLookup.exec.mockResolvedValue(deliveredOrder);
    orderModel.findOneAndUpdate.mockReturnValue(orderUpdate);
    orderUpdate.exec.mockResolvedValue(updatedOrder);

    await expect(service.requestReturn(customerId.toString(), orderId.toString(), '  Item arrived damaged  '))
      .resolves.toBe(updatedOrder);

    expect(orderModel.findOne).toHaveBeenCalledWith({ _id: orderId.toString(), customerId: customerId.toString() });
    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: orderId.toString(),
        customerId: customerId.toString(),
        status: 'delivered',
        returnRequest: { $exists: false },
      },
      {
        $set: {
          returnRequest: expect.objectContaining({
            status: 'requested',
            reason: 'Item arrived damaged',
            requestedAt: expect.any(Date),
          }),
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('rejects return requests for non-delivered and expired orders', async () => {
    const { service, orderModel, orderLookup } = createService();
    orderLookup.exec.mockResolvedValue({ status: 'shipped' });

    await expect(service.requestReturn(customerId.toString(), new Types.ObjectId().toString(), 'Not needed'))
      .rejects.toThrow('Only delivered orders can be returned.');
    expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();

    orderLookup.exec.mockResolvedValue({
      status: 'delivered',
      deliveredAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
    });
    await expect(service.requestReturn(customerId.toString(), new Types.ObjectId().toString(), 'Not needed'))
      .rejects.toThrow('The 7-day return window has expired.');
    expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('lets admins approve or reject only pending return requests', async () => {
    const orderId = new Types.ObjectId();
    const reviewedOrder = {
      _id: orderId,
      returnRequest: { status: 'approved', refund: { status: 'pending', amount: 125 } },
    };
    const { service, orderModel, orderUpdate } = createService();
    const pendingOrder = { total: 125 };
    orderModel.findOne.mockReturnValue({
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(pendingOrder),
    });
    orderModel.findOneAndUpdate.mockReturnValue(orderUpdate);
    orderUpdate.exec.mockResolvedValue(reviewedOrder);

    await expect(service.reviewReturnRequest(orderId.toString(), 'approved', 'Return accepted'))
      .resolves.toBe(reviewedOrder);
    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: orderId.toString(), 'returnRequest.status': 'requested' },
      {
        $set: {
          'returnRequest.status': 'approved',
          'returnRequest.reviewedAt': expect.any(Date),
          'returnRequest.adminNote': 'Return accepted',
          'returnRequest.refund': { status: 'pending', amount: 125 },
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('records a full manual refund only for an approved return on a paid order', async () => {
    const orderId = new Types.ObjectId();
    const actorId = new Types.ObjectId();
    const eligibleOrder = { total: 125 };
    const refundedOrder = {
      _id: orderId,
      paymentStatus: 'refunded',
      returnRequest: { status: 'approved', refund: { status: 'completed', amount: 125 } },
    };
    const { service, orderModel, orderLookup, orderUpdate } = createService();
    orderLookup.exec.mockResolvedValue(eligibleOrder);
    orderModel.findOneAndUpdate.mockReturnValue(orderUpdate);
    orderUpdate.exec.mockResolvedValue(refundedOrder);

    await expect(service.recordManualRefund(orderId.toString(), actorId.toString(), {
      method: 'upi',
      reference: 'UPI-123',
      adminNote: 'Refund sent',
    })).resolves.toBe(refundedOrder);

    expect(orderModel.findOne).toHaveBeenCalledWith(expect.objectContaining({
      _id: orderId.toString(),
      paymentStatus: 'paid',
      'returnRequest.status': 'approved',
    }));
    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ 'returnRequest.status': 'approved' }),
      expect.objectContaining({
        $set: expect.objectContaining({
          paymentStatus: 'refunded',
          'returnRequest.refund.status': 'completed',
          'returnRequest.refund.amount': 125,
          'returnRequest.refund.method': 'upi',
          'returnRequest.refund.reference': 'UPI-123',
          'returnRequest.refund.processedBy': actorId,
        }),
      }),
      { new: true, runValidators: true },
    );
  });

  it('requires a reference for bank and UPI refunds', async () => {
    const { service, orderModel } = createService();

    await expect(service.recordManualRefund(new Types.ObjectId().toString(), new Types.ObjectId().toString(), {
      method: 'bank_transfer',
    })).rejects.toThrow('A refund reference is required for bank and UPI refunds.');
    expect(orderModel.findOne).not.toHaveBeenCalled();
  });

  it('records the first delivery time for return-window checks', async () => {
    const orderId = new Types.ObjectId();
    const deliveredOrder = { _id: orderId, status: 'delivered' };
    const orderUpdate = {
      populate: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(deliveredOrder),
    };
    const { service, orderModel, orderById } = createService();
    orderById.exec.mockResolvedValue({
      _id: orderId,
      status: 'shipped',
      paymentMethod: 'COD',
      paymentStatus: 'pending',
    });
    orderModel.findOneAndUpdate.mockReturnValue(orderUpdate);

    await expect(service.updateStatus(orderId.toString(), 'delivered')).resolves.toBe(deliveredOrder);
    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: orderId.toString(), status: 'shipped' },
      {
        $set: { status: 'delivered', deliveredAt: expect.any(Date), paymentStatus: 'paid' },
        $push: {
          statusHistory: {
            status: 'delivered',
            createdAt: expect.any(Date),
          },
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('rejects invalid order status jumps', async () => {
    const { service, orderById, orderModel } = createService();
    orderById.exec.mockResolvedValue({ status: 'pending' });

    await expect(service.updateStatus(new Types.ObjectId().toString(), 'shipped'))
      .rejects.toThrow('Order cannot transition from pending to shipped.');
    expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('repairs a missing payment status on an already-delivered COD order', async () => {
    const orderId = new Types.ObjectId();
    const deliveredAt = new Date('2026-12-03T05:23:36.411Z');
    const deliveredOrder = { _id: orderId, status: 'delivered', deliveredAt, paymentStatus: 'paid' };
    const orderUpdate = {
      populate: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(deliveredOrder),
    };
    const { service, orderModel, orderById } = createService();
    orderById.exec.mockResolvedValue({
      _id: orderId,
      status: 'delivered',
      deliveredAt,
      paymentMethod: 'COD',
    });
    orderModel.findOneAndUpdate.mockReturnValue(orderUpdate);

    await expect(service.updateStatus(orderId.toString(), 'delivered')).resolves.toBe(deliveredOrder);
    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: orderId.toString(), status: 'delivered' },
      { $set: { status: 'delivered', paymentStatus: 'paid' } },
      { new: true, runValidators: true },
    );
  });

  it('stores a shipment ID only after an order has shipped', async () => {
    const orderId = new Types.ObjectId();
    const shippedOrder = { _id: orderId, status: 'shipped', shipmentId: 'TRACK-123' };
    const { service, orderModel, orderUpdate } = createService();
    orderModel.findOneAndUpdate.mockReturnValue(orderUpdate);
    orderUpdate.exec.mockResolvedValue(shippedOrder);

    await expect(service.updateShipment(orderId.toString(), '  TRACK-123  '))
      .resolves.toBe(shippedOrder);
    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: orderId.toString(), status: 'shipped' },
      expect.objectContaining({
        $set: { shipmentId: 'TRACK-123' },
        $push: {
          statusHistory: expect.objectContaining({
            status: 'shipped',
            note: 'Shipment ID updated',
          }),
        },
      }),
      { new: true, runValidators: true },
    );
  });

  it('aborts the transaction when order persistence fails', async () => {
    const failure = new Error('database unavailable');
    const { service, productModel, session } = createService(
      vi.fn().mockRejectedValue(failure),
    );

    await expect(service.checkout(customerId.toString(), dto)).rejects.toBe(failure);
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
    expect(productModel.updateOne).not.toHaveBeenCalled();
  });

  it('rejects fractional quantities before reserving stock', async () => {
    const { service, productModel } = createService();

    await expect(service.checkout(customerId.toString(), {
      idempotencyKey: dto.idempotencyKey,
      items: [{ productId: productId.toString(), quantity: 1.5 }],
      shippingAddress: dto.shippingAddress,
    })).rejects.toThrow('Invalid product or quantity');

    expect(productModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects malformed order lines without an internal server error', async () => {
    const { service, productModel } = createService();

    await expect(service.checkout(customerId.toString(), {
      idempotencyKey: dto.idempotencyKey,
      items: [null],
      shippingAddress: dto.shippingAddress,
    })).rejects.toThrow('Invalid product or quantity');

    expect(productModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('cancels an owned pending order and restores its stock transactionally', async () => {
    const cancelledOrder = {
      _id: new Types.ObjectId(),
      items: [{ productId, quantity: 2 }],
      status: 'cancelled',
    };
    const { service, orderModel, productModel, session } = createService();
    orderModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue(cancelledOrder),
    });

    await expect(service.cancelOrder(customerId.toString(), cancelledOrder._id.toString()))
      .resolves.toBe(cancelledOrder);

    expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: cancelledOrder._id.toString(),
        customerId: customerId.toString(),
        status: { $in: ['pending', 'confirmed'] },
      },
      {
        $set: { status: 'cancelled' },
        $push: {
          statusHistory: {
            status: 'cancelled',
            note: 'Order cancelled before shipment',
            createdAt: expect.any(Date),
          },
        },
      },
      { new: true, session },
    );
    expect(productModel.bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: { _id: productId },
          update: { $inc: { stock: 2 } },
        },
      },
    ], { session });
  });

  it('does not restore stock when an order cannot be cancelled', async () => {
    const { service, productModel } = createService();

    await expect(service.cancelOrder(customerId.toString(), new Types.ObjectId().toString()))
      .rejects.toThrow('This order can no longer be cancelled.');

    expect(productModel.bulkWrite).not.toHaveBeenCalled();
  });
});
