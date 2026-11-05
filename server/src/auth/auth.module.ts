import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoginLink, User } from '../entities.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtGuard, OwnerGuard } from './jwt.guard.js';
import { RolesGuard } from './roles.js';
import { CONFIG } from '../config.js';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, LoginLink]),
    JwtModule.register({ global: true, secret: CONFIG.jwtSecret, signOptions: { expiresIn: '60d' } }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtGuard, OwnerGuard, RolesGuard],
  exports: [AuthService, JwtGuard, OwnerGuard, RolesGuard, TypeOrmModule],
})
export class AuthModule {}
