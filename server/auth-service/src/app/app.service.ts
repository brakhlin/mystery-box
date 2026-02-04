import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { createHash } from 'crypto';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private hashPassword(password: string) {
    return createHash('sha256').update(password).digest('hex');
  }

  async register(email: string, password: string) {
    const passwordHash = this.hashPassword(password);
    const credential = await this.prisma.credential.create({
      data: { email, passwordHash, status: 'ACTIVE' },
    });
    return { id: credential.id, email: credential.email };
  }

  async login(email: string, password: string) {
    const credential = await this.prisma.credential.findUnique({ where: { email } });
    if (!credential) {
      return { error: 'invalid_credentials' };
    }
    const passwordHash = this.hashPassword(password);
    if (credential.passwordHash !== passwordHash) {
      return { error: 'invalid_credentials' };
    }
    return {
      accessToken: `access-${credential.id}`,
      refreshToken: `refresh-${credential.id}`,
    };
  }

  refresh() {
    return { accessToken: 'access-refreshed' };
  }

  me() {
    return { ok: true };
  }

  jwks() {
    return { keys: [] };
  }
}
