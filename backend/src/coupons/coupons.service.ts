import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { Coupon, CouponDiscountType } from './schemas/coupon.schema.js';

function isDuplicateKeyError(cause: unknown): cause is { code: number } {
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 11000;
}

@Injectable()
export class CouponsService {
  constructor(@InjectModel(Coupon.name) private readonly coupons: Model<Coupon>) {}

  async create(dto: CreateCouponDto) {
    const expiresAt = new Date(dto.expiresAt);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new BadRequestException('Coupon expiry must be in the future.');
    }
    this.validateDiscount(dto.discountType, dto.discountValue);
    try {
      return await this.coupons.create({
        code: dto.code.trim().toUpperCase(),
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        expiresAt,
        isActive: dto.isActive,
      });
    } catch (cause) {
      if (isDuplicateKeyError(cause)) throw new ConflictException('A coupon with this code already exists.');
      throw cause;
    }
  }

  findAll() {
    return this.coupons.find().sort({ createdAt: -1 }).lean().exec();
  }

  async validateCode(code: string, subtotal: number) {
    const normalizedCode = code.trim().toUpperCase();
    const coupon = await this.coupons.findOne({ code: normalizedCode, isActive: true }).lean().exec();
    if (!coupon) throw new BadRequestException('Coupon code is invalid or inactive.');
    if (coupon.expiresAt <= new Date()) throw new BadRequestException('This coupon has expired.');
    this.validateDiscount(coupon.discountType, coupon.discountValue);

    const discountAmount = coupon.discountType === CouponDiscountType.PERCENTAGE
      ? Math.min(subtotal, Math.round(subtotal * coupon.discountValue) / 100)
      : Math.min(subtotal, coupon.discountValue);

    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountAmount: Math.round(discountAmount * 100) / 100,
    };
  }

  async setActive(id: string, isActive: boolean) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Coupon not found.');
    const coupon = await this.coupons.findByIdAndUpdate(
      id,
      { $set: { isActive } },
      { new: true, runValidators: true },
    ).lean().exec();
    if (!coupon) throw new NotFoundException('Coupon not found.');
    return coupon;
  }

  private validateDiscount(type: CouponDiscountType, value: number) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new BadRequestException('Discount must be greater than zero.');
    }
    if (type === CouponDiscountType.PERCENTAGE && value > 100) {
      throw new BadRequestException('Percentage discount cannot exceed 100%.');
    }
  }
}
