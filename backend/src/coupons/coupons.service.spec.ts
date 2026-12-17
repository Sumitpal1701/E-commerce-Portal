import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { CouponsService } from './coupons.service.js';
import { CouponDiscountType } from './schemas/coupon.schema.js';

describe('CouponsService', () => {
  const couponId = new Types.ObjectId();
  const couponsModel = {
    create: vi.fn(),
    findOne: vi.fn(),
    find: vi.fn(),
    findByIdAndUpdate: vi.fn(),
  };
  const service = new CouponsService(couponsModel as never);

  beforeEach(() => vi.clearAllMocks());

  it('normalizes codes and rounds percentage discounts to currency precision', async () => {
    couponsModel.findOne.mockReturnValue({
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue({
        _id: couponId,
        code: 'SAVE10',
        discountType: CouponDiscountType.PERCENTAGE,
        discountValue: 10,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    });

    await expect(service.validateCode(' save10 ', 123.45)).resolves.toEqual({
      code: 'SAVE10',
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 10,
      discountAmount: 12.35,
    });
    expect(couponsModel.findOne).toHaveBeenCalledWith({ code: 'SAVE10', isActive: true });
  });

  it('caps fixed discounts at the order subtotal', async () => {
    couponsModel.findOne.mockReturnValue({
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue({
        code: 'SAVE500',
        discountType: CouponDiscountType.FIXED,
        discountValue: 500,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    });

    await expect(service.validateCode('SAVE500', 150)).resolves.toMatchObject({
      discountAmount: 150,
    });
  });

  it('rejects expired and over-100-percent coupons', async () => {
    couponsModel.findOne.mockReturnValue({
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue({
        code: 'EXPIRED',
        discountType: CouponDiscountType.PERCENTAGE,
        discountValue: 101,
        expiresAt: new Date(Date.now() - 60_000),
      }),
    });

    await expect(service.validateCode('EXPIRED', 100)).rejects.toThrow('This coupon has expired.');
    couponsModel.findOne.mockReturnValue({
      lean: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue({
        code: 'INVALID',
        discountType: CouponDiscountType.PERCENTAGE,
        discountValue: 101,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    });
    await expect(service.validateCode('INVALID', 100)).rejects.toBeInstanceOf(BadRequestException);
  });
});
