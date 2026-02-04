import axios from 'axios';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

type ScrapedItem = {
  name: string;
  brand?: string | null;
  imageUrl?: string | null;
  marketValueCents?: number | null;
  weight?: number | null;
};

type ScrapedBox = {
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  status: 'ACTIVE';
  imagePath?: string | null;
  sourceImageUrl?: string | null;
  items: ScrapedItem[];
  sourceUrl: string;
};

type CandidateBox = Record<string, unknown>;
type ApiResponse<T> = { code: number; msg: string; data: T };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sourceUrl = process.env.HAPABOX_URL ?? 'https://www.hapabox.com/boxes-list';
const outputPath = process.env.OUTPUT_PATH ?? path.resolve(__dirname, 'hapabox-catalog.json');
const assetsRoot = process.env.ASSETS_ROOT ?? path.resolve(__dirname, '..', 'src', 'assets', 'hapabox');
const apiBase = process.env.HAPABOX_API_BASE ?? 'https://api.hapabox.com';

const api = axios.create({
  baseURL: apiBase,
  timeout: 20000,
  headers: {
    'user-agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    'accept-language': 'en-US,en;q=0.9',
  },
});

const getWithRetry = async <T>(url: string, config: Record<string, unknown>, attempts = 3) => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await api.get<T>(url, config);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
      }
    }
  }
  throw lastError;
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

const parsePriceCents = (value?: string | number | null) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value * 100);
  }
  if (typeof value !== 'string') return 500;
  const match = value.replace(/,/g, '.').match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return 500;
  return Math.round(Number(match[1]) * 100);
};

const resolveUrl = (url: string) => {
  try {
    return new URL(url, sourceUrl).toString();
  } catch {
    return url;
  }
};

const ensureDir = async (target: string) => {
  await fs.mkdir(target, { recursive: true });
};

const downloadImage = async (url: string, targetDir: string, fallbackName: string) => {
  await ensureDir(targetDir);
  const resolvedUrl = resolveUrl(url);
  const response = await axios.get(resolvedUrl, { responseType: 'arraybuffer' });
  const contentType = response.headers['content-type'] as string | undefined;
  const extFromType = contentType?.includes('png')
    ? '.png'
    : contentType?.includes('webp')
      ? '.webp'
      : contentType?.includes('jpeg') || contentType?.includes('jpg')
        ? '.jpg'
        : '';
  const extFromUrl = path.extname(new URL(resolvedUrl).pathname);
  const extension = extFromUrl || extFromType || '.jpg';
  const fileName = `${fallbackName}${extension}`;
  const filePath = path.join(targetDir, fileName);
  await fs.writeFile(filePath, response.data);
  return { fileName, resolvedUrl };
};

const dedupe = (boxes: ScrapedBox[]) => {
  const seen = new Set<string>();
  return boxes.filter((box) => {
    if (seen.has(box.slug)) return false;
    seen.add(box.slug);
    return true;
  });
};

const run = async () => {
  const limit = 10;
  let skip = 0;
  let total = 0;
  const candidates: ScrapedBox[] = [];

  do {
    console.log(`Fetching box list page ${Math.floor(skip / limit) + 1}`);
    const listResponse = await getWithRetry<ApiResponse<{ count: number; rows: CandidateBox[] }>>(
      `${apiBase}/item/list/v2`,
      {
        params: { skip, limit, sort: '', like: false },
      },
    );
    const payload = listResponse.data?.data;
    total = payload?.count ?? 0;
    const rows = payload?.rows ?? [];
    for (const row of rows) {
      if (row?.category !== 'BOX') continue;
      const detailResponse = await getWithRetry<ApiResponse<CandidateBox>>(`${apiBase}/item/${row.id}/detail`, {
        params: { id: row.id, _limit: 200, _skip: 0, isActivity: false, dropBox: false },
      });
      const detail = detailResponse.data?.data ?? {};
      const items = Array.isArray(detail.all)
        ? detail.all.map((item: CandidateBox): ScrapedItem => {
            const probability = typeof item.probability === 'number' ? item.probability : null;
            const weight =
              typeof probability === 'number' ? Math.max(1, Math.round(probability * 1_000_000)) : null;
            return {
              name: String(item.name ?? 'Unknown'),
              brand: (item.brand_name as string | undefined) ?? null,
              imageUrl: (item.img as string | undefined) ?? null,
              marketValueCents:
                typeof item.lowest_org_price === 'number' ? Math.round(item.lowest_org_price * 100) : null,
              weight,
            };
          })
        : [];
      const rowName = typeof row.name === 'string' ? row.name : undefined;
      const detailName = typeof detail.name === 'string' ? detail.name : undefined;
      const rowId = typeof row.id === 'number' || typeof row.id === 'string' ? row.id : 'unknown';
      const description = typeof detail.item_desc === 'string' ? detail.item_desc : 'HapaBox curated drop';
      const detailPrice = typeof detail.lowest_price === 'number' ? detail.lowest_price : null;
      const listPrice = typeof row.lowest_price === 'number' ? row.lowest_price : null;
      const currency = typeof detail.currency === 'string' ? detail.currency : 'USD';
      const imageUrl =
        typeof detail.item_main_imgs === 'string' ? detail.item_main_imgs : typeof row.item_main_imgs === 'string' ? row.item_main_imgs : null;

      candidates.push({
        slug: slugify(rowName ?? detailName ?? `box-${rowId}`),
        name: rowName ?? detailName ?? `Box ${rowId}`,
        description,
        priceCents: parsePriceCents(detailPrice ?? listPrice ?? 5),
        currency,
        status: 'ACTIVE',
        imagePath: null,
        sourceImageUrl: imageUrl,
        items,
        sourceUrl,
      });
      if (candidates.length % 20 === 0) {
        console.log(`Collected ${candidates.length} boxes...`);
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    skip += limit;
  } while (skip < total);

  let boxes = dedupe(candidates);
  if (boxes.length === 0) {
    throw new Error('No boxes found from HapaBox API.');
  }

  await ensureDir(assetsRoot);
  for (const [index, box] of boxes.entries()) {
    if (!box.sourceImageUrl) continue;
    const targetDir = path.join(assetsRoot, box.slug);
    const { fileName } = await downloadImage(box.sourceImageUrl, targetDir, `box-${index + 1}`);
    box.imagePath = `/assets/hapabox/${box.slug}/${fileName}`;
  }

  await fs.writeFile(outputPath, JSON.stringify({ scrapedAt: new Date().toISOString(), sourceUrl, boxes }, null, 2));
  console.log(`Saved ${boxes.length} boxes to ${outputPath}`);
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
