import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { Types } from 'mongoose';
import { Order } from '../orders/schemas/order.schema.js';
import { Product } from './schemas/product.schema.js';
import { ProductReview } from './schemas/product-review.schema.js';
import { ProductReviewsService } from './product-reviews.service.js';

describe('ProductReviewsService', () => {
  const productId = new Types.ObjectId();
  const customerId = new Types.ObjectId();
  const review = {
    rating: 5,
    comment: 'Great quality',
  };

  function createService() {
    const reviewQuery = {
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    };
    const reviewsModel = {
      find: vi.fn().mockReturnValue(reviewQuery),
      aggregate: vi.fn().mockResolvedValue([{ averageRating: 4.5, totalReviews: 2 }]),
      create: vi.fn(),
    };
    const productsModel = { exists: vi.fn().mockResolvedValue({ _id: productId }) };
    const ordersModel = { exists: vi.fn().mockResolvedValue({ _id: new Types.ObjectId() }) };
    const service = new ProductReviewsService(
      reviewsModel as unknown as Model<ProductReview>,
      productsModel as unknown as Model<Product>,
      ordersModel as unknown as Model<Order>,
    );
    return { service, reviewQuery, reviewsModel, productsModel, ordersModel };
  }

  it('only accepts reviews from customers with a delivered order containing the product', async () => {
    const { service, ordersModel, reviewsModel } = createService();
    ordersModel.exists.mockResolvedValue(null);

    await expect(service.create(customerId.toString(), productId.toString(), review))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(ordersModel.exists).toHaveBeenCalledWith({
      customerId,
      status: 'delivered',
      'items.productId': productId,
    });
    expect(reviewsModel.create).not.toHaveBeenCalled();
  });

  it('saves one review per verified customer and product', async () => {
    const { service, reviewsModel } = createService();
    reviewsModel.create.mockResolvedValue({ _id: new Types.ObjectId(), ...review });

    await service.create(customerId.toString(), productId.toString(), review);

    expect(reviewsModel.create).toHaveBeenCalledWith({
      productId,
      customerId,
      rating: 5,
      comment: 'Great quality',
    });
  });

  it('turns the unique-index conflict into a clear duplicate-review error', async () => {
    const { service, reviewsModel } = createService();
    reviewsModel.create.mockRejectedValue({ code: 11000 });

    await expect(service.create(customerId.toString(), productId.toString(), review))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('returns published reviews with their aggregate rating', async () => {
    const { service, reviewQuery, reviewsModel } = createService();
    reviewQuery.exec.mockResolvedValue([{ _id: new Types.ObjectId(), rating: 5 }]);

    await expect(service.list(productId.toString())).resolves.toEqual({
      reviews: [{ _id: expect.any(Types.ObjectId), rating: 5 }],
      averageRating: 4.5,
      totalReviews: 2,
    });
    expect(reviewsModel.aggregate).toHaveBeenCalledWith([
      { $match: { productId } },
      { $group: { _id: null, averageRating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } },
    ]);
  });
});
