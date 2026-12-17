import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Order } from '../orders/schemas/order.schema.js';
import { Product } from './schemas/product.schema.js';
import { ProductReview } from './schemas/product-review.schema.js';
import { CreateProductReviewDto } from './dto/create-product-review.dto.js';

function isDuplicateKeyError(cause: unknown): cause is { code: number } {
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 11000;
}

@Injectable()
export class ProductReviewsService {
  constructor(
    @InjectModel(ProductReview.name) private readonly reviews: Model<ProductReview>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
    @InjectModel(Order.name) private readonly orders: Model<Order>,
  ) {}

  async list(productId: string) {
    if (!Types.ObjectId.isValid(productId)) {
      throw new NotFoundException('Product not found');
    }

    const productExists = await this.products.exists({ _id: productId, isActive: true });
    if (!productExists) {
      throw new NotFoundException('Product not found');
    }

    const id = new Types.ObjectId(productId);
    const [reviews, summary] = await Promise.all([
      this.reviews.find({ productId: id })
        .populate('customerId', 'name')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
        .exec(),
      this.reviews.aggregate([
        { $match: { productId: id } },
        { $group: { _id: null, averageRating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } },
      ]),
    ]);

    return {
      reviews,
      averageRating: summary[0]?.averageRating ?? 0,
      totalReviews: summary[0]?.totalReviews ?? 0,
    };
  }

  async create(customerId: string, productId: string, dto: CreateProductReviewDto) {
    if (!Types.ObjectId.isValid(productId)) {
      throw new NotFoundException('Product not found');
    }
    if (!Types.ObjectId.isValid(customerId)) {
      throw new BadRequestException('Invalid customer account.');
    }

    const id = new Types.ObjectId(productId);
    const productExists = await this.products.exists({ _id: id, isActive: true });
    if (!productExists) {
      throw new NotFoundException('Product not found');
    }
    const verifiedOrder = await this.orders.exists({
      customerId: new Types.ObjectId(customerId),
      status: 'delivered',
      'items.productId': id,
    });
    if (!verifiedOrder) {
      throw new BadRequestException('A review is available only after a delivered purchase.');
    }

    try {
      return await this.reviews.create({
        productId: id,
        customerId: new Types.ObjectId(customerId),
        rating: dto.rating,
        comment: dto.comment?.trim() || '',
      });
    } catch (cause) {
      if (isDuplicateKeyError(cause)) {
        throw new ConflictException('You have already reviewed this product.');
      }
      throw cause;
    }
  }
}
