import { PrismaClient } from '@prisma/client';
import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

type CatalogFile = {
  scrapedAt: string;
  sourceUrl: string;
  boxes: Array<{
    slug: string;
    name: string;
    description: string;
    priceCents: number;
    currency: string;
    status: 'ACTIVE' | 'INACTIVE';
    imagePath?: string | null;
    items: Array<{
      name: string;
      brand?: string | null;
      imageUrl?: string | null;
      marketValueCents?: number | null;
      weight?: number | null;
    }>;
  }>;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputPath = process.env.INPUT_PATH ?? path.resolve(__dirname, 'hapabox-catalog.json');
const assetBase = process.env.CATALOG_ASSET_BASE_URL ?? 'http://localhost:3002';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

const prisma = new PrismaClient();

const run = async () => {
  const raw = await fs.readFile(inputPath, 'utf-8');
  const payload = JSON.parse(raw) as CatalogFile;
  const boxes = payload.boxes ?? [];

  for (const box of boxes) {
    const imageUrl = box.imagePath ? `${assetBase}${box.imagePath}` : null;
    const upsertedBox = await prisma.box.upsert({
      where: { slug: box.slug },
      update: {
        name: box.name,
        description: box.description,
        priceCents: box.priceCents,
        currency: box.currency ?? 'USD',
        status: box.status ?? 'ACTIVE',
        imageUrl,
      },
      create: {
        slug: box.slug,
        name: box.name,
        description: box.description,
        priceCents: box.priceCents,
        currency: box.currency ?? 'USD',
        status: box.status ?? 'ACTIVE',
        imageUrl,
      },
    });

    await prisma.boxItemOdds.deleteMany({ where: { boxId: upsertedBox.id } });

    const oddsEntries: { itemId: string; weight: number; tier?: string | null }[] = [];
    for (const [index, item] of box.items.entries()) {
      const sku = `hapabox-${box.slug}-${index + 1}-${slugify(item.name)}`;
      const weight = typeof item.weight === 'number' && Number.isFinite(item.weight) ? item.weight : 1;
      const upsertedItem = await prisma.item.upsert({
        where: { sku },
        update: {
          name: item.name,
          brand: item.brand ?? null,
          imageUrl: item.imageUrl ?? null,
          marketValueCents: item.marketValueCents ?? box.priceCents,
        },
        create: {
          sku,
          name: item.name,
          brand: item.brand ?? null,
          imageUrl: item.imageUrl ?? null,
          marketValueCents: item.marketValueCents ?? box.priceCents,
        },
      });

      await prisma.boxItemOdds.create({
        data: {
          boxId: upsertedBox.id,
          itemId: upsertedItem.id,
          weight,
          tier: 'standard',
        },
      });
      oddsEntries.push({ itemId: upsertedItem.id, weight, tier: 'standard' });
    }

    const snapshotJson = { items: oddsEntries };
    const snapshotHash = createHash('sha256').update(JSON.stringify(snapshotJson)).digest('hex');
    const existingSnapshot = await prisma.oddsSnapshot.findUnique({ where: { snapshotHash } });
    if (!existingSnapshot) {
      const latest = await prisma.oddsSnapshot.findFirst({
        where: { boxId: upsertedBox.id },
        orderBy: { version: 'desc' },
      });
      await prisma.oddsSnapshot.create({
        data: {
          boxId: upsertedBox.id,
          version: (latest?.version ?? 0) + 1,
          snapshotJson,
          snapshotHash,
        },
      });
    }
  }
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
