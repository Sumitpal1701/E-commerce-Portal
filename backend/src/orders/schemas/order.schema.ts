import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export enum OrderStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  PACKED = 'packed',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}
export type OrderDocument = HydratedDocument<Order>;
@Schema({ _id: false })
export class OrderLine {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Product', required: true }) productId: Types.ObjectId;
  @Prop({ required: true }) name: string;
  @Prop({ required: true, min: 0 }) price: number;
  @Prop({ type: Number, min: 0, select: false }) costPrice?: number;
  @Prop({ required: true, min: 1 }) quantity: number;
  @Prop({ type: String, default: '' }) imageUrl?: string;
}
const OrderLineSchema = SchemaFactory.createForClass(OrderLine);
@Schema({ _id: false })
export class DeliveryAddress {
  @Prop({ required: true }) fullName: string;
  @Prop({ required: true }) phone: string;
  @Prop({ required: true }) address: string;
  @Prop({ required: true }) city: string;
  @Prop({ required: true }) state: string;
  @Prop({ required: true }) pincode: string;
}
const DeliveryAddressSchema = SchemaFactory.createForClass(DeliveryAddress);
export enum ReturnRequestStatus {
  REQUESTED = 'requested',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}
export enum RefundStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
}
export enum RefundMethod {
  CASH = 'cash',
  BANK_TRANSFER = 'bank_transfer',
  UPI = 'upi',
  OTHER = 'other',
}
@Schema({ _id: false })
export class ManualRefund {
  @Prop({ type: String, enum: Object.values(RefundStatus), required: true })
  status: RefundStatus;

  @Prop({ type: Number, required: true, min: 0 })
  amount: number;

  @Prop({ type: String, enum: Object.values(RefundMethod) })
  method?: RefundMethod;

  @Prop({ type: String, trim: true, maxlength: 120, default: '' })
  reference?: string;

  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  adminNote?: string;

  @Prop({ type: Date })
  processedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  processedBy?: Types.ObjectId;
}
const ManualRefundSchema = SchemaFactory.createForClass(ManualRefund);
@Schema({ _id: false })
export class OrderReturnRequest {
  @Prop({ type: String, enum: Object.values(ReturnRequestStatus), required: true }) status: ReturnRequestStatus;
  @Prop({ required: true, trim: true, maxlength: 1000 }) reason: string;
  @Prop({ type: Date, required: true }) requestedAt: Date;
  @Prop({ type: Date }) reviewedAt?: Date;
  @Prop({ type: String, trim: true, maxlength: 1000, default: '' }) adminNote?: string;
  @Prop({ type: ManualRefundSchema, default: undefined }) refund?: ManualRefund;
}
const OrderReturnRequestSchema = SchemaFactory.createForClass(OrderReturnRequest);
@Schema({ _id: false })
export class OrderStatusEvent {
  @Prop({ type: String, enum: Object.values(OrderStatus), required: true })
  status: OrderStatus;

  @Prop({ type: String, trim: true, maxlength: 250 })
  note?: string;

  @Prop({ type: Date, required: true })
  createdAt: Date;
}
const OrderStatusEventSchema = SchemaFactory.createForClass(OrderStatusEvent);
@Schema({ timestamps: true, collection: 'orders' })
export class Order {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true }) customerId: Types.ObjectId;
  @Prop({ required: true, unique: true, index: true }) orderNumber: string;
  @Prop({ type: String, trim: true, maxlength: 100 }) idempotencyKey?: string;
  @Prop({ type: [OrderLineSchema], required: true }) items: OrderLine[];
  @Prop({ type: DeliveryAddressSchema, required: true }) shippingAddress: DeliveryAddress;
  @Prop({ required: true, min: 0 }) subtotal: number;
  @Prop({ type: String, trim: true, uppercase: true, maxlength: 40, default: undefined }) couponCode?: string;
  @Prop({ type: Number, required: true, min: 0, default: 0 }) discount: number;
  @Prop({ required: true, min: 0, default: 0 }) shipping: number;
  @Prop({ required: true, min: 0 }) total: number;
  @Prop({ enum: ['COD'], default: 'COD' }) paymentMethod: string;
  @Prop({ type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' }) paymentStatus: string;
  @Prop({ enum: ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'], default: 'pending', index: true }) status: string;
  @Prop({ type: String, trim: true, maxlength: 120 }) shipmentId?: string;
  @Prop({ type: [OrderStatusEventSchema], default: [] }) statusHistory: OrderStatusEvent[];
  @Prop({ type: Date }) deliveredAt?: Date;
  @Prop({ type: OrderReturnRequestSchema, default: undefined }) returnRequest?: OrderReturnRequest;
  createdAt?: Date;
  updatedAt?: Date;
}
export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index(
  { customerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);
