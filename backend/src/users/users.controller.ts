import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/guards/admin.guard.js';
import { JwtAuthGuard } from '../auth/strategies/jwt-auth.guard.js';
import { UsersService } from './users.service.js';

@Controller({ path: 'users', version: '1' })
@UseGuards(JwtAuthGuard, AdminGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('customers')
  findCustomers() {
    return this.usersService.findCustomers();
  }
}
