import { ArrayMaxSize, IsArray, IsMongoId } from 'class-validator';

export class UpdateWishlistDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsMongoId({ each: true })
  productIds!: string[];
}
