import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import {
  createHash,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

import { UsersService } from '../users/users.service.js';
import type { UserDocument } from '../users/schemas/user.schema.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private isRefreshTokenValid(
    token: string,
    storedHash: string,
  ): boolean {
    const tokenHash = Buffer.from(
      this.hashRefreshToken(token),
      'hex',
    );
    const savedHash = Buffer.from(storedHash, 'hex');

    if (tokenHash.length !== savedHash.length) {
      return false;
    }

    return timingSafeEqual(tokenHash, savedHash);
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.usersService.findByEmail(dto.email);

    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);

    let user: UserDocument;
    try {
      user = await this.usersService.create({
        name: dto.name,
        email: dto.email,
        password: hashedPassword,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException('Email already registered');
      }
      throw error;
    }

    return {
      message: 'Registration successful',
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email, true);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: '15m',
    });

    const refreshToken = await this.jwtService.signAsync(
      {
        ...payload,
        jti: randomUUID(),
      },
      {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: '7d',
      },
    );

    const refreshTokenHash = this.hashRefreshToken(refreshToken);

    await this.usersService.setRefreshTokenHash(
      user._id.toString(),
      refreshTokenHash,
    );

    return {
      message: 'Login successful',
      accessToken,
      refreshToken,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async refresh(refreshToken: string) {
    let payload: {
      sub: string;
      email: string;
      role: string;
      jti: string;
    };

    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: this.configService.getOrThrow<string>(
          'JWT_REFRESH_SECRET',
        ),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.usersService.findByEmail(
      payload.email,
      true,
    );

    if (
      !user ||
      !user.isActive ||
      user._id.toString() !== payload.sub ||
      !user.refreshTokenHash ||
      !payload.jti
    ) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const isValid = this.isRefreshTokenValid(
      refreshToken,
      user.refreshTokenHash,
    );

    if (!isValid) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const newPayload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    };

    const newAccessToken = await this.jwtService.signAsync(
      newPayload,
      {
        secret: this.configService.getOrThrow<string>(
          'JWT_ACCESS_SECRET',
        ),
        expiresIn: '15m',
      },
    );

    const newRefreshToken = await this.jwtService.signAsync(
      {
        ...newPayload,
        jti: randomUUID(),
      },
      {
        secret: this.configService.getOrThrow<string>(
          'JWT_REFRESH_SECRET',
        ),
        expiresIn: '7d',
      },
    );

    const newRefreshTokenHash = this.hashRefreshToken(newRefreshToken);

    await this.usersService.setRefreshTokenHash(
      user._id.toString(),
      newRefreshTokenHash,
    );

    return {
      message: 'Token refreshed successfully',
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(userId: string) {
    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    await this.usersService.setRefreshTokenHash(userId, null);

    return {
      message: 'Logout successful',
    };
  }
}
