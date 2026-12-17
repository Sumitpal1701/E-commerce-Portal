import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type ProductReviewDocument = HydratedDocument<ProductReview>;

@Schema({ timestamps: true, collection: 'product_reviews' })
export class ProductReview {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  customerId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating: number;

  @Prop({ type: String, trim: true, maxlength: 1500, default: '' })
  comment: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ProductReviewSchema = SchemaFactory.createForClass(ProductReview);
ProductReviewSchema.index({ productId: 1, customerId: 1 }, { unique: true });
ProductReviewSchema.index({ productId: 1, createdAt: -1 });
