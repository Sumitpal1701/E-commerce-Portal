import { UserRole } from '../users/schemas/user.schema.js';
import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { Connection, Model } from 'mongoose';
import { Cart } from '../cart/schemas/cart.schema.js';
import { Order } from './schemas/order.schema.js';
import { Product } from '../products/schemas/product.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { OrderStatus, RefundStatus, ReturnRequestStatus } from './schemas/order.schema.js';
import { RecordRefundDto } from './dto/record-refund.dto.js';
import { CouponsService } from '../coupons/coupons.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orders: Model<Order>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
    private readonly couponsService: CouponsService,
    @InjectConnection() private readonly connection: Connection,
  ) {}
  async checkout(userId: string, body: CreateOrderDto) {
    if (!body?.idempotencyKey) {
      throw new BadRequestException('Checkout idempotency key is required.');
    }
    const customerId = new Types.ObjectId(userId);
    const idempotencyFilter = { customerId, idempotencyKey: body.idempotencyKey };
    const existingOrder = await this.orders.findOne(idempotencyFilter).lean().exec();
    if (existingOrder) {
      return { message: 'Order placed successfully', order: existingOrder };
    }

    const rawAddress = body?.shippingAddress;
    const a = rawAddress ? {
      fullName: String(rawAddress.fullName || '').trim(),
      phone: String(rawAddress.phone || '').trim(),
      address: String(rawAddress.address || [rawAddress.addressLine1, rawAddress.addressLine2].filter(Boolean).join(', ')).trim(),
      city: String(rawAddress.city || '').trim(),
      state: String(rawAddress.state || '').trim(),
      pincode: String(rawAddress.pincode || rawAddress.postalCode || '').trim(),
    } : null;

    const rawItems = Array.isArray(body?.items)
      ? body.items.map((item) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new BadRequestException('Invalid product or quantity');
          }
          return {
            productId: item.productId,
            quantity: item.quantity,
          };
        })
      : [];
    if (body?.couponCode !== undefined && body.couponCode !== null && typeof body.couponCode !== 'string') {
      throw new BadRequestException('Invalid coupon code.');
    }
    const couponCode = typeof body?.couponCode === 'string' ? body.couponCode.trim() : '';

    if (!rawItems.length) {
      throw new BadRequestException('Your cart is empty. Add a product before placing the order.');
    }
    if (rawItems.length > 50) {
      throw new BadRequestException('An order cannot contain more than 50 products.');
    }

    if (!a || !['fullName', 'phone', 'address', 'city', 'state', 'pincode'].every(k => String(a[k as keyof typeof a] || '').trim())) {
      throw new BadRequestException('Please fill in your full name, phone, complete address, city, state and PIN code.');
    }

    const quantities = new Map<string, number>();
    for (const item of rawItems) {
      const id = String(item.productId || '');
      const quantity = Number(item.quantity);
      if (!Types.ObjectId.isValid(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        throw new BadRequestException('Invalid product or quantity');
      }

      const productId = new Types.ObjectId(id).toString();
      const combinedQuantity = (quantities.get(productId) || 0) + quantity;
      if (combinedQuantity > 100) {
        throw new BadRequestException('A product quantity cannot exceed 100.');
      }
      quantities.set(productId, combinedQuantity);
    }

    const session = await this.connection.startSession();
    let placedOrder: Order | null = null;
    try {
      await session.withTransaction(async () => {
          const lines: {
            productId: Types.ObjectId;
            name: string;
            price: number;
            quantity: number;
            imageUrl?: string;
            costPrice?: number;
          }[] = [];
          let subtotal = 0;
          for (const [id, qty] of quantities) {
            const product = await this.products.findOneAndUpdate(
              { _id: id, isActive: true, stock: { $gte: qty } },
              { $inc: { stock: -qty } },
              { new: true, session },
            ).select('+costPrice').exec();
            if (!product) {
              throw new BadRequestException('Product unavailable or stock is insufficient');
            }
            lines.push({
              productId: product._id as Types.ObjectId,
              name: product.name,
              price: product.price,
              quantity: qty,
              imageUrl: product.imageUrl,
              ...(typeof product.costPrice === 'number'
                ? { costPrice: product.costPrice }
                : {}),
            });
            subtotal += product.price * qty;
          }
          const coupon = couponCode
            ? await this.couponsService.validateCode(couponCode, subtotal)
            : null;
          const discount = coupon?.discountAmount ?? 0;
          const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
          const [order] = await this.orders.create([{
            customerId,
            idempotencyKey: body.idempotencyKey,
            orderNumber: `PS-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            items: lines,
            shippingAddress: a,
            subtotal,
            shipping: 0,
            discount,
            total,
            ...(coupon ? { couponCode: coupon.code } : {}),
            paymentMethod: 'COD',
            paymentStatus: 'pending',
            status: OrderStatus.PENDING,
            statusHistory: [{
              status: OrderStatus.PENDING,
              note: 'Order placed',
              createdAt: new Date(),
            }],
          }], { session });
          await this.carts.updateOne(
            { userId: customerId },
            { $set: { items: [] } },
            { session },
          ).exec();
        placedOrder = order;
      });
      if (!placedOrder) {
        throw new Error('Checkout transaction completed without creating an order.');
      }
      return { message: 'Order placed successfully', order: placedOrder };
    } catch (error) {
      const duplicateKey = typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
      if (duplicateKey) {
        const committedOrder = await this.orders.findOne(idempotencyFilter).lean().exec();
        if (committedOrder) {
          return { message: 'Order placed successfully', order: committedOrder };
        }
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }
  myOrders(userId: string) {
    return this.orders.find({ customerId: userId })
      .populate('items.productId', 'imageUrl')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }
  allOrders() {
    return this.orders.find()
      .populate('customerId', 'name email')
      .populate('items.productId', 'imageUrl')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }
  async orderDetails(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }

    const order = await this.orders.findById(id)
      .populate('customerId', 'name email')
      .populate('items.productId', 'imageUrl')
      .lean()
      .exec();
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }
  async requestReturn(userId: string, id: string, reason: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 5 || normalizedReason.length > 1000) {
      throw new BadRequestException('Return reason must be between 5 and 1000 characters.');
    }

    const order = await this.orders.findOne({ _id: id, customerId: userId }).lean().exec();
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    if (order.status !== 'delivered') {
      throw new BadRequestException('Only delivered orders can be returned.');
    }
    if (order.returnRequest) {
      throw new BadRequestException('A return request has already been submitted for this order.');
    }

    const deliveredAt = order.deliveredAt || order.updatedAt || order.createdAt;
    const deliveryTime = deliveredAt ? new Date(deliveredAt).getTime() : Number.NaN;
    if (!Number.isFinite(deliveryTime) || Date.now() - deliveryTime > RETURN_WINDOW_MS || deliveryTime > Date.now()) {
      throw new BadRequestException('The 7-day return window has expired.');
    }

    const returnRequest = {
      status: ReturnRequestStatus.REQUESTED,
      reason: normalizedReason,
      requestedAt: new Date(),
    };
    const updatedOrder = await this.orders.findOneAndUpdate(
      { _id: id, customerId: userId, status: 'delivered', returnRequest: { $exists: false } },
      { $set: { returnRequest } },
      { new: true, runValidators: true },
    ).lean().exec();
    if (!updatedOrder) {
      throw new BadRequestException('The order is no longer eligible for a return request.');
    }
    return updatedOrder;
  }
  returnRequests() {
    return this.orders.find({ 'returnRequest.status': { $in: Object.values(ReturnRequestStatus) } })
      .populate('customerId', 'name email')
      .sort({ 'returnRequest.requestedAt': -1 })
      .lean()
      .exec();
  }
  async reviewReturnRequest(id: string, status: string, adminNote = '') {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }
    const reviewStatuses: string[] = [ReturnRequestStatus.APPROVED, ReturnRequestStatus.REJECTED];
    if (!reviewStatuses.includes(status)) {
      throw new BadRequestException('Invalid return request status.');
    }

    const pendingOrder = await this.orders.findOne({
      _id: id,
      'returnRequest.status': ReturnRequestStatus.REQUESTED,
    }).lean().exec();
    if (!pendingOrder) {
      throw new BadRequestException('No pending return request exists for this order.');
    }

    const fields: Record<string, unknown> = {
      'returnRequest.status': status,
      'returnRequest.reviewedAt': new Date(),
      'returnRequest.adminNote': adminNote.trim(),
    };
    if (status === ReturnRequestStatus.APPROVED) {
      fields['returnRequest.refund'] = {
        status: RefundStatus.PENDING,
        amount: pendingOrder.total,
      };
    }
    const order = await this.orders.findOneAndUpdate(
      { _id: id, 'returnRequest.status': ReturnRequestStatus.REQUESTED },
      { $set: fields },
      { new: true, runValidators: true },
    )
      .populate('customerId', 'name email')
      .lean()
      .exec();
    if (!order) {
      throw new BadRequestException('No pending return request exists for this order.');
    }
    return order;
  }

  async recordManualRefund(id: string, actorUserId: string, dto: RecordRefundDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }
    const reference = dto.reference?.trim() || '';
    if (['upi', 'bank_transfer'].includes(dto.method) && !reference) {
      throw new BadRequestException('A refund reference is required for bank and UPI refunds.');
    }

    const refundFilter = {
        _id: id,
        paymentStatus: 'paid',
        'returnRequest.status': ReturnRequestStatus.APPROVED,
        $or: [
          { 'returnRequest.refund.status': RefundStatus.PENDING },
          { 'returnRequest.refund': { $exists: false } },
        ],
    };
    const eligibleOrder = await this.orders.findOne(refundFilter).select('total').lean().exec();
    if (!eligibleOrder) {
      throw new BadRequestException(
        'Only an approved return with a pending refund on a paid order can be marked refunded.',
      );
    }

    const order = await this.orders.findOneAndUpdate(
      refundFilter,
      {
        $set: {
          paymentStatus: 'refunded',
          'returnRequest.refund.status': RefundStatus.COMPLETED,
          'returnRequest.refund.amount': eligibleOrder.total,
          'returnRequest.refund.method': dto.method,
          'returnRequest.refund.reference': reference,
          'returnRequest.refund.adminNote': dto.adminNote?.trim() || '',
          'returnRequest.refund.processedAt': new Date(),
          'returnRequest.refund.processedBy': new Types.ObjectId(actorUserId),
        },
      },
      { new: true, runValidators: true },
    ).populate('customerId', 'name email').lean().exec();

    if (!order) {
      throw new BadRequestException(
        'Only an approved return with a pending refund on a paid order can be marked refunded.',
      );
    }
    return order;
  }
  async cancelOrder(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }

    return this.cancelOrderWithFilter({
      _id: id,
      customerId: userId,
      status: { $in: ['pending', 'confirmed'] },
    });
  }

  private async cancelOrderWithFilter(filter: Record<string, unknown>) {
    const session = await this.connection.startSession();
    try {
      let cancelledOrder: Order | null = null;
      await session.withTransaction(async () => {
        const order = await this.orders.findOneAndUpdate(
          filter,
          {
            $set: { status: 'cancelled' },
            $push: {
              statusHistory: {
                status: 'cancelled',
                note: 'Order cancelled before shipment',
                createdAt: new Date(),
              },
            },
          },
          { new: true, session },
        ).exec();
        if (!order) {
          throw new BadRequestException('This order can no longer be cancelled.');
        }

        await this.products.bulkWrite(order.items.map(item => ({
          updateOne: {
            filter: { _id: item.productId },
            update: { $inc: { stock: item.quantity } },
          },
        })), { session });
        cancelledOrder = order;
      });
      if (!cancelledOrder) {
        throw new Error('Cancellation transaction completed without updating an order.');
      }
      return cancelledOrder;
    } finally {
      await session.endSession();
    }
  }

  async updateStatus(id: string, status: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }
    const transitions: Record<string, string[]> = {
      pending: ['confirmed', 'cancelled'],
      confirmed: ['packed', 'cancelled'],
      packed: ['shipped', 'cancelled'],
      shipped: ['delivered'],
      delivered: [],
      cancelled: [],
    };
    if (!Object.hasOwn(transitions, status)) {
      throw new BadRequestException('Invalid order status');
    }
    const existing = await this.orders.findById(id).lean().exec();
    if (!existing) throw new NotFoundException('Order not found');
    if (status === 'cancelled') {
      return this.cancelOrderWithFilter({
        _id: id,
        status: { $in: ['pending', 'confirmed', 'packed'] },
      });
    }
    if (
      status !== existing.status &&
      !transitions[existing.status]?.includes(status)
    ) {
      throw new BadRequestException(
        `Order cannot transition from ${existing.status} to ${status}.`,
      );
    }
    const update: Partial<Order> = { status };
    if (status === 'delivered' && !existing.deliveredAt) {
      update.deliveredAt = existing.status === 'delivered'
        ? existing.updatedAt || existing.createdAt || new Date()
        : new Date();
    }
    if (
      status === 'delivered' &&
      existing.paymentMethod === 'COD' &&
      existing.paymentStatus !== 'paid' &&
      existing.paymentStatus !== 'refunded'
    ) {
      update.paymentStatus = 'paid';
    }
    const statusChanged = status !== existing.status;
    const updateOperation: Record<string, unknown> = { $set: update };
    if (statusChanged) {
      updateOperation.$push = {
        statusHistory: {
          status,
          createdAt: new Date(),
        },
      };
    }
    const row = await this.orders.findOneAndUpdate(
      { _id: id, status: existing.status },
      updateOperation,
      { new: true, runValidators: true },
    ).populate('customerId', 'name email').exec();
    if (!row) {
      throw new BadRequestException('Order status changed; reload and try again.');
    }
    return row;
  }

  async updateShipment(id: string, shipmentId: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Order not found');
    }
    const normalizedShipmentId = shipmentId.trim();
    if (normalizedShipmentId.length < 2 || normalizedShipmentId.length > 120) {
      throw new BadRequestException('Shipment ID must be between 2 and 120 characters.');
    }

    const order = await this.orders.findOneAndUpdate(
      { _id: id, status: 'shipped' },
      {
        $set: { shipmentId: normalizedShipmentId },
        $push: {
          statusHistory: {
            status: 'shipped',
            note: 'Shipment ID updated',
            createdAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true },
    ).exec();
    if (!order) {
      throw new BadRequestException('A shipment ID can only be set for shipped orders.');
    }
    return order;
  }
  async overview() {
    const salesStart = new Date();
    salesStart.setUTCHours(0, 0, 0, 0);
    salesStart.setUTCDate(salesStart.getUTCDate() - 29);
    const qualifyingSalesMatch = {
      status: { $ne: 'cancelled' },
      paymentStatus: { $ne: 'refunded' },
      $or: [{ paymentStatus: 'paid' }, { status: 'delivered' }],
    };
    const completeCostData = {
      $and: [
        { $gt: [{ $size: '$items' }, 0] },
        {
          $allElementsTrue: {
            $map: {
              input: '$items',
              as: 'item',
              in: { $isNumber: '$$item.costPrice' },
            },
          },
        },
      ],
    };
    const totalCost = {
      $reduce: {
        input: '$items',
        initialValue: 0,
        in: {
          $add: [
            '$$value',
            { $multiply: ['$$this.costPrice', '$$this.quantity'] },
          ],
        },
      },
    };
    const [products, customers, orders, sales, salesByDay, pending, delivered, lowStock, pendingReturns, topProducts] = await Promise.all([
      this.products.countDocuments({ isActive: true }),
      this.users.countDocuments({ role: UserRole.CUSTOMER, isActive: true }),
      this.orders.countDocuments(),
      this.orders.aggregate([
        { $match: qualifyingSalesMatch },
        { $group: {
          _id: null,
          amount: { $sum: '$total' },
          orderCount: { $sum: 1 },
          grossProfit: {
            $sum: {
              $cond: [
                completeCostData,
                { $subtract: ['$total', totalCost] },
                0,
              ],
            },
          },
          incompleteCostOrders: {
            $sum: { $cond: [completeCostData, 0, 1] },
          },
        } },
      ]),
      this.orders.aggregate([
        { $match: {
          createdAt: { $gte: salesStart },
          status: { $ne: 'cancelled' },
          paymentStatus: { $ne: 'refunded' },
          $or: [{ paymentStatus: 'paid' }, { status: 'delivered' }],
        } },
        { $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 },
        } },
        { $sort: { _id: 1 } },
      ]),
      this.orders.countDocuments({ status: { $in: ['pending','confirmed','packed','shipped'] } }),
      this.orders.countDocuments({ status: 'delivered' }),
      this.products.countDocuments({
        isActive: true,
        $expr: { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] },
      }),
      this.orders.countDocuments({ 'returnRequest.status': ReturnRequestStatus.REQUESTED }),
      this.orders.aggregate([
        { $match: qualifyingSalesMatch },
        { $unwind: '$items' },
        { $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          units: { $sum: '$items.quantity' },
          revenue: {
            $sum: { $multiply: ['$items.price', '$items.quantity'] },
          },
        } },
        { $sort: { units: -1, revenue: -1 } },
        { $limit: 5 },
      ]),
    ]);
    const recentOrders = await this.orders.find()
      .populate('customerId', 'name email')
      .populate('items.productId', 'imageUrl')
      .sort({ createdAt: -1 })
      .limit(7)
      .lean()
      .exec();
    const salesSummary = sales[0];
    return {
      products,
      customers,
      orders,
      revenue: salesSummary?.amount || 0,
      averageOrderValue: salesSummary?.orderCount
        ? salesSummary.amount / salesSummary.orderCount
        : 0,
      grossProfit: salesSummary?.grossProfit || 0,
      incompleteCostOrders: salesSummary?.incompleteCostOrders || 0,
      salesByDay,
      pending,
      delivered,
      lowStock,
      pendingReturns,
      topProducts,
      recentOrders,
    };
  }
  customersList() { return this.users.find({ role: UserRole.CUSTOMER }).select('name email isActive createdAt').sort({ createdAt: -1 }).lean().exec(); }
}

