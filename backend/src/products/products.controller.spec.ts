import { Test, TestingModule } from '@nestjs/testing';
import { ProductsService } from './products.service.js';
import { ProductsController } from './products.controller.js';
import { ProductReviewsService } from './product-reviews.service.js';

describe('ProductsController', () => {
  let controller: ProductsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        { provide: ProductsService, useValue: {} },
        { provide: ProductReviewsService, useValue: {} },
      ],
    }).compile();

    controller = module.get<ProductsController>(ProductsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
