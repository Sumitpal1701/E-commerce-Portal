import type { Model } from 'mongoose';
import { Types } from 'mongoose';
import { CartService } from './cart.service.js';
import { Cart } from './schemas/cart.schema.js';
import { Product } from '../products/schemas/product.schema.js';

describe('CartService', () => {
  const userId = new Types.ObjectId();
  const productId = new Types.ObjectId();
  const product = {
    _id: productId,
    name: 'Test product',
    stock: 5,
    isActive: true,
  };

  function createService() {
    const cartQuery = {
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(null),
    };
    const saveQuery = {
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue({
        items: [{ productId: product, quantity: 2 }],
      }),
    };
    const cartModel = {
      findOne: vi.fn().mockReturnValue(cartQuery),
      findOneAndUpdate: vi.fn().mockReturnValue(saveQuery),
    };
    const productModel = {
      find: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue([product]),
      }),
    };
    const service = new CartService(
      cartModel as unknown as Model<Cart>,
      productModel as unknown as Model<Product>,
    );
    return { service, cartModel, productModel, cartQuery, saveQuery };
  }

  it('returns an empty result when the user has no saved cart', async () => {
    const { service, cartModel } = createService();

    await expect(service.getCart(userId.toString())).resolves.toEqual({
      exists: false,
      items: [],
    });
    expect(cartModel.findOne).toHaveBeenCalledWith({ userId: userId.toString() });
  });

  it('validates product stock and persists the user cart', async () => {
    const { service, cartModel, productModel, saveQuery } = createService();

    await expect(service.saveCart(userId.toString(), {
      items: [{ productId: productId.toString(), quantity: 2 }],
    })).resolves.toEqual({
      exists: true,
      items: [{ product, quantity: 2 }],
    });

    expect(productModel.find).toHaveBeenCalledWith({
      _id: { $in: [productId.toString()] },
      isActive: true,
    });
    expect(cartModel.findOneAndUpdate).toHaveBeenCalledWith(
      { userId },
      { $set: { items: [{ productId, quantity: 2 }] } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    expect(saveQuery.populate).toHaveBeenCalledWith('items.productId');
  });

  it('rejects cart quantities above current stock', async () => {
    const { service, cartModel } = createService();

    await expect(service.saveCart(userId.toString(), {
      items: [{ productId: productId.toString(), quantity: 6 }],
    })).rejects.toThrow('Only 5 of Test product are available.');
    expect(cartModel.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
