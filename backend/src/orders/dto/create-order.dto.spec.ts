import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateOrderDto } from './create-order.dto.js';

describe('CreateOrderDto', () => {
  const required = {
    idempotencyKey: '8e03978e-40d5-43e8-bc93-6894a57f9324',
    items: [{ productId: '507f1f77bcf86cd799439011', quantity: 1 }],
  };

  it('accepts the current checkout address field names', () => {
    const dto = plainToInstance(CreateOrderDto, {
      ...required,
      shippingAddress: {
        fullName: 'A Customer',
        phone: '9876543210',
        address: '1 Market Road',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
      },
    });

    expect(validateSync(dto, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
  });

  it('rejects checkout requests without an idempotency key', () => {
    const dto = plainToInstance(CreateOrderDto, {
      items: required.items,
      shippingAddress: {
        fullName: 'A Customer',
        phone: '9876543210',
        address: '1 Market Road',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411001',
      },
    });

    expect(validateSync(dto).map((error) => error.property)).toContain('idempotencyKey');
  });
});
