import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { RefundMethod } from '../schemas/order.schema.js';

export class RecordRefundDto {
  @IsEnum(RefundMethod)
  method: RefundMethod;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminNote?: string;
}
