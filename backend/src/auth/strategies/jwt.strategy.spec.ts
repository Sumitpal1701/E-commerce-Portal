import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { UsersService } from '../../users/users.service.js';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  const usersService = {
    findById: vi.fn(),
  };
  let strategy: JwtStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    strategy = new JwtStrategy(
      { getOrThrow: vi.fn().mockReturnValue('test-secret') } as unknown as ConfigService,
      usersService as unknown as UsersService,
    );
  });

  it('uses the current database role instead of a stale JWT role', async () => {
    const userId = new Types.ObjectId();
    usersService.findById.mockResolvedValue({
      _id: userId,
      email: 'user@example.com',
      role: 'customer',
      isActive: true,
    });

    await expect(strategy.validate({
      sub: userId.toString(),
      email: 'user@example.com',
      role: 'admin',
    })).resolves.toEqual({
      userId: userId.toString(),
      email: 'user@example.com',
      role: 'customer',
    });
  });

  it('rejects inactive and missing users', async () => {
    usersService.findById.mockResolvedValue(null);
    await expect(strategy.validate({
      sub: new Types.ObjectId().toString(),
      email: 'user@example.com',
      role: 'admin',
    })).rejects.toBeInstanceOf(UnauthorizedException);

    usersService.findById.mockResolvedValue({ isActive: false });
    await expect(strategy.validate({
      sub: new Types.ObjectId().toString(),
      email: 'user@example.com',
      role: 'admin',
    })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
