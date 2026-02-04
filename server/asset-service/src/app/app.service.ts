import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private async computeBalance(userId: string) {
    const entries = await this.prisma.walletLedgerEntry.findMany({
      where: { userId },
      select: { type: true, amountCents: true, currency: true },
    });
    if (entries.length === 0) {
      return { currency: 'USD', balanceCents: 0 };
    }
    const currency = entries[0].currency ?? 'USD';
    const balanceCents = entries.reduce((sum, entry) => {
      const sign = ['CREDIT', 'CANCEL'].includes(entry.type)
        ? 1
        : ['DEBIT', 'RESERVE', 'CAPTURE'].includes(entry.type)
          ? -1
          : 0;
      return sum + sign * entry.amountCents;
    }, 0);
    return { currency, balanceCents };
  }

  async reserve(body: { userId: string; amountCents: number; currency: string; referenceId: string }) {
    const balance = await this.computeBalance(body.userId);
    if (balance.balanceCents - body.amountCents < 0) {
      throw new BadRequestException('insufficient_balance');
    }
    const reservation = await this.prisma.walletReservation.create({
      data: {
        userId: body.userId,
        amountCents: body.amountCents,
        currency: body.currency,
        status: 'RESERVED',
        referenceId: body.referenceId,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    await this.prisma.walletLedgerEntry.create({
      data: {
        userId: body.userId,
        type: 'RESERVE',
        amountCents: body.amountCents,
        currency: body.currency,
        reservationId: reservation.id,
        referenceId: body.referenceId,
      },
    });
    return reservation;
  }

  async capture(id: string, referenceId: string) {
    const reservation = await this.prisma.walletReservation.update({
      where: { id },
      data: { status: 'CAPTURED' },
    });
    await this.prisma.walletLedgerEntry.create({
      data: {
        userId: reservation.userId,
        type: 'CAPTURE',
        amountCents: reservation.amountCents,
        currency: reservation.currency,
        reservationId: reservation.id,
        referenceId,
      },
    });
    return reservation;
  }

  async cancel(id: string, referenceId: string) {
    const reservation = await this.prisma.walletReservation.update({
      where: { id },
      data: { status: 'CANCELED' },
    });
    await this.prisma.walletLedgerEntry.create({
      data: {
        userId: reservation.userId,
        type: 'CANCEL',
        amountCents: reservation.amountCents,
        currency: reservation.currency,
        reservationId: reservation.id,
        referenceId,
      },
    });
    return reservation;
  }

  async credit(body: { userId: string; amountCents: number; currency: string; referenceId: string }) {
    return this.prisma.walletLedgerEntry.create({
      data: {
        userId: body.userId,
        type: 'CREDIT',
        amountCents: body.amountCents,
        currency: body.currency,
        referenceId: body.referenceId,
      },
    });
  }

  async debit(body: { userId: string; amountCents: number; currency: string; referenceId: string }) {
    const balance = await this.computeBalance(body.userId);
    if (balance.balanceCents - body.amountCents < 0) {
      throw new BadRequestException('insufficient_balance');
    }
    return this.prisma.walletLedgerEntry.create({
      data: {
        userId: body.userId,
        type: 'DEBIT',
        amountCents: body.amountCents,
        currency: body.currency,
        referenceId: body.referenceId,
      },
    });
  }

  async getBalance(userId: string) {
    const balance = await this.computeBalance(userId);
    return { userId, currency: balance.currency, balanceCents: balance.balanceCents };
  }

  async creditInventory(body: { userId: string; itemId: string; sellValueCents: number; currency: string; referenceId: string }) {
    return this.prisma.inventoryItem.create({
      data: {
        userId: body.userId,
        itemId: body.itemId,
        status: 'PENDING_CAPTURE',
        sellValueCents: body.sellValueCents,
        currency: body.currency,
        source: 'UNBOX',
        sourceRefId: body.referenceId,
      },
    });
  }

  async listInventory(userId: string) {
    return this.prisma.inventoryItem.findMany({ where: { userId } });
  }
}
