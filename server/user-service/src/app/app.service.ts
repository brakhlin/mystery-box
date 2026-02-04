import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(credentialId?: string) {
    if (!credentialId) {
      return { error: 'missing_credential_id' };
    }
    const user = await this.prisma.user.findUnique({
      where: { authCredentialId: credentialId },
    });
    if (!user) {
      return { error: 'not_found' };
    }
    return user;
  }

  async updateMe(
    credentialId: string | undefined,
    body: { name?: string; avatarUrl?: string; preferences?: Record<string, unknown> },
  ) {
    if (!credentialId) {
      return { error: 'missing_credential_id' };
    }
    const preferences = body.preferences as Prisma.InputJsonValue | undefined;
    const user = await this.prisma.user.upsert({
      where: { authCredentialId: credentialId },
      update: {
        name: body.name,
        avatarUrl: body.avatarUrl,
        preferences,
      },
      create: {
        authCredentialId: credentialId,
        email: `${credentialId}@example.local`,
        name: body.name ?? 'User',
        avatarUrl: body.avatarUrl,
        preferences,
        kycStatus: 'PENDING',
      },
    });
    return user;
  }
}
