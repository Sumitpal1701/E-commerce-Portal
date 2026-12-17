import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { InventoryMovementType } from '../schemas/inventory-movement.schema.js';

export class CreateInventoryMovementDto {
  @IsEnum([InventoryMovementType.STOCK_IN, InventoryMovementType.STOCK_OUT])
  type: InventoryMovementType.STOCK_IN | InventoryMovementType.STOCK_OUT;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  quantity: number;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
