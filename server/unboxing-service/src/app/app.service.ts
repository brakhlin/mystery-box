import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { createHash, createHmac, randomBytes } from 'crypto';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureSeed() {
    const existing = await this.prisma.serverSeed.findFirst({ where: { status: 'ACTIVE' } });
    if (existing) return existing;
    const seed = randomBytes(32).toString('hex');
    const seedHash = createHash('sha256').update(seed).digest('hex');
    return this.prisma.serverSeed.create({
      data: {
        seedHash,
        seedCiphertext: seed,
        status: 'ACTIVE',
      },
    });
  }

  async status() {
    const seed = await this.ensureSeed();
    return { serverSeedHash: seed.seedHash };
  }

  async setClientSeed(userId: string, clientSeed: string) {
    return this.prisma.clientSeedPreference.upsert({
      where: { userId },
      update: { clientSeed },
      create: { userId, clientSeed },
    });
  }

  async rotateSeed() {
    const seed = randomBytes(32).toString('hex');
    const seedHash = createHash('sha256').update(seed).digest('hex');
    return this.prisma.serverSeed.create({
      data: {
        seedHash,
        seedCiphertext: seed,
        status: 'ACTIVE',
      },
    });
  }

  private async fetchJson(url: string, options?: RequestInit) {
    const res = await fetch(url, {
      headers: { 'content-type': 'application/json' },
      ...options,
    });
    return res.json();
  }

  async unbox(userId: string, boxId: string, referenceId: string) {
    const seed = await this.ensureSeed();
    const catalogBase = process.env.CATALOG_SERVICE_URL ?? 'http://localhost:3002';
    const assetBase = process.env.ASSET_SERVICE_URL ?? 'http://localhost:3004';

    const box = await this.fetchJson(`${catalogBase}/v1/boxes/${boxId}`);
    const odds = await this.fetchJson(`${catalogBase}/v1/boxes/${boxId}/odds`);
    const snapshot = await this.fetchJson(`${catalogBase}/v1/odds-snapshots/${odds.oddsSnapshotId}`);

    const clientSeedPref = await this.prisma.clientSeedPreference.findUnique({ where: { userId } });
    const clientSeed = clientSeedPref?.clientSeed ?? 'default';

    const existingNonce = await this.prisma.userNonce.findUnique({ where: { userId } });
    const nonceValue = existingNonce ? existingNonce.nonce + BigInt(1) : BigInt(1);
    const nonceRecord = await this.prisma.userNonce.upsert({
      where: { userId },
      update: { nonce: nonceValue },
      create: { userId, nonce: nonceValue },
    });
    const nonce = nonceRecord.nonce;

    const reservation = await this.fetchJson(`${assetBase}/v1/assets/wallet/reservations`, {
      method: 'POST',
      body: JSON.stringify({
        userId,
        amountCents: box.priceCents,
        currency: box.currency,
        referenceId,
      }),
    });

    const hmac = createHmac('sha256', seed.seedCiphertext)
      .update(`${clientSeed}:${nonce}:${boxId}:${odds.snapshotHash}`)
      .digest('hex');
    const roll = parseInt(hmac.slice(0, 8), 16) / 0xffffffff;
    const items = snapshot.snapshotJson?.items ?? [];
    const totalWeight = items.reduce((sum: number, item: { weight: number }) => sum + item.weight, 0);
    let cursor = roll * totalWeight;
    let chosen = items[0]?.itemId ?? 'unknown';
    for (const item of items) {
      cursor -= item.weight;
      if (cursor <= 0) {
        chosen = item.itemId;
        break;
      }
    }

    const attempt = await this.prisma.unboxAttempt.create({
      data: {
        userId,
        boxId,
        priceCents: box.priceCents,
        currency: box.currency,
        clientSeed,
        nonce,
        serverSeedHash: seed.seedHash,
        oddsSnapshotId: odds.oddsSnapshotId,
        oddsSnapshotHash: odds.snapshotHash,
        status: 'COMPLETED',
      },
    });

    await this.prisma.unboxOutcome.create({
      data: {
        unboxAttemptId: attempt.id,
        itemId: chosen,
        rollHash: hmac,
        rollFloat: roll,
      },
    });

    await this.fetchJson(`${assetBase}/v1/assets/credit`, {
      method: 'POST',
      body: JSON.stringify({
        userId,
        itemId: chosen,
        sellValueCents: box.priceCents,
        currency: box.currency,
        referenceId,
      }),
    });

    await this.fetchJson(`${assetBase}/v1/assets/wallet/reservations/${reservation.id}/capture`, {
      method: 'POST',
      body: JSON.stringify({ referenceId }),
    });

    return {
      attemptId: attempt.id,
      itemId: chosen,
      serverSeedHash: seed.seedHash,
      clientSeed,
      nonce: nonce.toString(),
    };
  }
}
