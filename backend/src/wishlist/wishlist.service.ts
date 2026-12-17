import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product } from '../products/schemas/product.schema.js';
import { Wishlist } from './schemas/wishlist.schema.js';
import { UpdateWishlistDto } from './dto/update-wishlist.dto.js';

@Injectable()
export class WishlistService {
  constructor(
    @InjectModel(Wishlist.name) private readonly wishlists: Model<Wishlist>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
  ) {}

  async getWishlist(userId: string) {
    const wishlist = await this.wishlists.findOne({ userId })
      .populate('productIds')
      .lean()
      .exec();

    if (!wishlist) return { exists: false, products: [] };

    const products = (wishlist.productIds as unknown as (Product & { _id: Types.ObjectId })[])
      .filter((product) => product && product.isActive !== false);

    return { exists: true, products };
  }

  async saveWishlist(userId: string, dto: UpdateWishlistDto) {
    const uniqueIds = [...new Set(dto.productIds)];
    const products = uniqueIds.length
      ? await this.products.find({ _id: { $in: uniqueIds }, isActive: true }).exec()
      : [];

    if (products.length !== uniqueIds.length) {
      throw new BadRequestException('One or more wishlist products are unavailable.');
    }

    const productIds = uniqueIds.map((id) => new Types.ObjectId(id));
    await this.wishlists.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { $set: { productIds } },
      { upsert: true, setDefaultsOnInsert: true },
    ).exec();

    return this.getWishlist(userId);
  }
}
