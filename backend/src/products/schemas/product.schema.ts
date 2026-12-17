
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ timestamps: true, collection: 'products' })
export class Product {
  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 150,
  })
  name: string;

  @Prop({
    type: String,
    trim: true,
    uppercase: true,
    unique: true,
    sparse: true,
    index: true,
    maxlength: 64,
  })
  sku?: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  })
  description: string;

  @Prop({
    type: Number,
    required: true,
    min: 0,
  })
  price: number;

  @Prop({
    type: Number,
    min: 0,
    select: false,
  })
  costPrice?: number;

  @Prop({
    type: Number,
    required: true,
    min: 0,
    default: 0,
  })
  stock: number;

  @Prop({
    type: Number,
    min: 0,
    default: 5,
  })
  lowStockThreshold: number;

  @Prop({
    type: String,
    required: true,
    trim: true,
  })
  category: string;

  @Prop({
    type: String,
    default: '',
    trim: true,
  })
  imageUrl: string;

  @Prop({
    type: Boolean,
    default: true,
  })
  isActive: boolean;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
