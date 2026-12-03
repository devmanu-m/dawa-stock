import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const userFields = { id: true, email: true, name: true, createdAt: true };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  // The client uses this to decide whether to show the register page
  async status() {
    return { registrationOpen: (await this.prisma.user.count()) === 0 };
  }

  // Only the very first account can be created. After that, registration is closed,
  // so a stranger cannot sign up to someone's pharmacy.
  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          if ((await tx.user.count()) > 0) {
            throw new ForbiddenException('Registration is closed. This pharmacy already has an account.');
          }
          // The password is hashed with bcrypt before it is saved
          const passwordHash = await bcrypt.hash(dto.password, 10);
          return tx.user.create({
            data: { email, name: dto.name, passwordHash },
            select: userFields,
          });
        },
        // Two sign-ups at the same moment cannot both succeed
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ForbiddenException('Registration is closed. This pharmacy already has an account.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    const valid = user ? await bcrypt.compare(dto.password, user.passwordHash) : false;

    if (!user || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return { access_token: await this.jwt.signAsync({ sub: user.id, email: user.email }) };
  }

  me(id: number) {
    return this.prisma.user.findUnique({ where: { id }, select: userFields });
  }
}