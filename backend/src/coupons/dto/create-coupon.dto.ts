import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { CouponDiscountType } from '../schemas/coupon.schema.js';

export class CreateCouponDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{3,40}$/)
  code: string;

  @IsEnum(CouponDiscountType)
  discountType: CouponDiscountType;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  discountValue: number;

  @IsDateString()
  expiresAt: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ValidateCouponDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{3,40}$/)
  code: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000000000)
  subtotal: number;
}

export class SetCouponActiveDto {
  @IsBoolean()
  isActive: boolean;
}
