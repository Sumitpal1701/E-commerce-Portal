import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product } from '../products/schemas/product.schema.js';
import { Cart } from './schemas/cart.schema.js';
import { UpdateCartDto } from './dto/update-cart.dto.js';

@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
  ) {}

  async getCart(userId: string) {
    const cart = await this.carts.findOne({ userId })
      .populate('items.productId')
      .lean()
      .exec();

    if (!cart) return { exists: false, items: [] };

    const items = cart.items.flatMap((item) => {
      const product = item.productId as unknown as Product & { _id: Types.ObjectId };
      if (!product || product.isActive === false || product.stock < 1) return [];
      return [{
        product,
        quantity: Math.min(item.quantity, product.stock),
      }];
    });

    return { exists: true, items };
  }

  async saveCart(userId: string, dto: UpdateCartDto) {
    const quantities = new Map<string, number>();
    for (const item of dto.items) {
      const id = new Types.ObjectId(item.productId).toString();
      const quantity = (quantities.get(id) || 0) + item.quantity;
      if (quantity > 100) {
        throw new BadRequestException('A product quantity cannot exceed 100.');
      }
      quantities.set(id, quantity);
    }

    const productIds = [...quantities.keys()];
    const products = productIds.length
      ? await this.products.find({ _id: { $in: productIds }, isActive: true }).exec()
      : [];
    const productById = new Map(products.map((product) => [product._id.toString(), product]));

    const items = [...quantities.entries()].map(([id, quantity]) => {
      const product = productById.get(id);
      if (!product) {
        throw new BadRequestException('A cart product is unavailable.');
      }
      if (quantity > product.stock) {
        throw new BadRequestException(`Only ${product.stock} of ${product.name} are available.`);
      }
      return { productId: new Types.ObjectId(id), quantity };
    });

    const cart = await this.carts.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { $set: { items } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).populate('items.productId').lean().exec();

    return {
      exists: true,
      items: cart.items.map((item) => ({
        product: item.productId as unknown as Product,
        quantity: item.quantity,
      })),
    };
  }
}
