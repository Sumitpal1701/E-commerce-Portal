import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsMongoId,
  IsString,
  IsOptional,
  IsUUID,
  ValidateIf,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateOrderItemDto {
  @IsMongoId()
  productId: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

export class ShippingAddressDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  fullName: string;

  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phone: string;

  @ValidateIf((address) => !address.address)
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  addressLine1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  addressLine2?: string;

  @ValidateIf((address) => !address.addressLine1)
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  address?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  state: string;

  @ValidateIf((address) => !address.pincode)
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  pincode?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  country?: string;
}

export class CreateOrderDto {
  @IsUUID('4')
  idempotencyKey: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];

  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;
}
