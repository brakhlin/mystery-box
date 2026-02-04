const authBase = process.env['NEXT_PUBLIC_AUTH_URL'] ?? 'http://localhost:3001';
const userBase = process.env['NEXT_PUBLIC_USER_URL'] ?? 'http://localhost:3003';
const catalogBase = process.env['NEXT_PUBLIC_CATALOG_URL'] ?? 'http://localhost:3002';
const assetBase = process.env['NEXT_PUBLIC_ASSET_URL'] ?? 'http://localhost:3004';
const unboxingBase = process.env['NEXT_PUBLIC_UNBOXING_URL'] ?? 'http://localhost:3005';

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'content-type': 'application/json' },
        ...options,
      });

      if (!res.ok) {
        throw new Error(`Request failed with status ${res.status}`);
      }

      return res.json();
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
      }
    }
  }

  throw lastError;
}

export const api = {
  register(email: string, password: string) {
    return fetchJson<{ id: string; email: string }>(`${authBase}/v1/auth/register`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  login(email: string, password: string) {
    return fetchJson<{ accessToken?: string; refreshToken?: string; error?: string }>(
      `${authBase}/v1/auth/login`,
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
    );
  },
  getMe(credentialId: string) {
    return fetchJson(`${userBase}/v1/users/me`, {
      headers: { 'content-type': 'application/json', 'x-credential-id': credentialId },
    });
  },
  listBoxes() {
    return fetchJson(`${catalogBase}/v1/boxes`);
  },
  getBox(boxId: string) {
    return fetchJson(`${catalogBase}/v1/boxes/${boxId}`);
  },
  getBoxOdds(boxId: string) {
    return fetchJson(`${catalogBase}/v1/boxes/${boxId}/odds`);
  },
  getOddsSnapshot(snapshotId: string) {
    return fetchJson(`${catalogBase}/v1/odds-snapshots/${snapshotId}`);
  },
  unbox(userId: string, boxId: string, referenceId: string) {
    return fetchJson(`${unboxingBase}/v1/unbox`, {
      method: 'POST',
      body: JSON.stringify({ userId, boxId, referenceId }),
    });
  },
  listAssets(userId: string) {
    return fetchJson(`${assetBase}/v1/assets?userId=${encodeURIComponent(userId)}`);
  },
  creditWallet(userId: string, amountCents: number, currency: string, referenceId: string) {
    return fetchJson(`${assetBase}/v1/assets/wallet/credit`, {
      method: 'POST',
      body: JSON.stringify({ userId, amountCents, currency, referenceId }),
    });
  },
  getWalletBalance(userId: string) {
    return fetchJson<{ userId: string; currency: string; balanceCents: number }>(
      `${assetBase}/v1/assets/wallet/balance?userId=${encodeURIComponent(userId)}`,
    );
  },
};
