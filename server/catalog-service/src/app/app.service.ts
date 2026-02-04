import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { createHash } from 'crypto';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureSeedData() {
    const count = await this.prisma.box.count();
    if (count > 0) return;
    const box = await this.prisma.box.create({
      data: {
        slug: 'starter-box',
        name: 'Starter Box',
        description: 'MVP starter box',
        imageUrl: null,
        priceCents: 500,
        currency: 'USD',
        status: 'ACTIVE',
      },
    });
    const item = await this.prisma.item.create({
      data: {
        sku: 'item-1',
        name: 'Starter Item',
        brand: 'MVP',
        marketValueCents: 500,
      },
    });
    await this.prisma.boxItemOdds.create({
      data: {
        boxId: box.id,
        itemId: item.id,
        weight: 1,
        tier: 'standard',
      },
    });
    const snapshotJson = { items: [{ itemId: item.id, weight: 1 }] };
    const snapshotHash = createHash('sha256').update(JSON.stringify(snapshotJson)).digest('hex');
    await this.prisma.oddsSnapshot.create({
      data: {
        boxId: box.id,
        version: 1,
        snapshotJson,
        snapshotHash,
      },
    });
  }

  async listBoxes() {
    await this.ensureSeedData();
    return this.prisma.box.findMany({
      where: { status: 'ACTIVE' },
      include: { odds: { include: { item: true } } },
    });
  }

  async getBox(boxId: string) {
    await this.ensureSeedData();
    return this.prisma.box.findUnique({
      where: { id: boxId },
      include: { odds: { include: { item: true } } },
    });
  }

  async getOdds(boxId: string) {
    await this.ensureSeedData();
    const snapshot = await this.prisma.oddsSnapshot.findFirst({
      where: { boxId },
      orderBy: { version: 'desc' },
    });
    return { oddsSnapshotId: snapshot?.id, snapshotHash: snapshot?.snapshotHash };
  }

  async getSnapshot(id: string) {
    return this.prisma.oddsSnapshot.findUnique({ where: { id } });
  }
}
