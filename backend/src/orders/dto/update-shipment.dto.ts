import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateShipmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  shipmentId: string;
}
