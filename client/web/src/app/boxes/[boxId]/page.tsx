'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@client/api';
import BrandLogo from '../../BrandLogo';

type BoxItem = {
  id: string;
  name: string;
  brand?: string | null;
  imageUrl?: string | null;
  marketValueCents?: number | null;
};

type BoxOdds = {
  itemId: string;
  weight: number;
  item?: BoxItem | null;
};

type BoxDetail = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  imageUrl?: string | null;
  odds?: BoxOdds[];
};

type SnapshotItem = { itemId: string; weight: number; tier?: string | null };
type InventoryItem = { id: string; itemId: string; status: string };

const formatMoney = (cents: number, currency: string) => {
  const amount = cents / 100;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
};

export default function BoxDetailPage() {
  const params = useParams<{ boxId: string }>();
  const boxId = params?.boxId;
  const [box, setBox] = useState<BoxDetail | null>(null);
  const [snapshotItems, setSnapshotItems] = useState<SnapshotItem[]>([]);
  const [credentialId, setCredentialId] = useState<string | null>(null);
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const [balanceCurrency, setBalanceCurrency] = useState<string>('USD');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [isUnboxing, setIsUnboxing] = useState(false);
  const [unboxPhase, setUnboxPhase] = useState<'idle' | 'running' | 'stopping'>('idle');
  const [canClaim, setCanClaim] = useState(false);
  const [winningItemId, setWinningItemId] = useState<string | null>(null);
  const [unboxError, setUnboxError] = useState<string | null>(null);
  const [ribbonOffset, setRibbonOffset] = useState(0);
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const ribbonOffsetRef = useRef<number>(0);
  const authStorageKey = 'mb-auth';
  const catalogAssetBase = process.env['NEXT_PUBLIC_CATALOG_URL'] ?? 'http://localhost:3002';

  const resolveImageUrl = (imageUrl?: string | null) => {
    if (!imageUrl) return null;
    if (imageUrl.startsWith('http')) return imageUrl;
    if (imageUrl.startsWith('/')) return `${catalogAssetBase}${imageUrl}`;
    return imageUrl;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(authStorageKey);
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as { credentialId: string; expiresAt: number };
      if (payload.expiresAt > Date.now()) {
        setCredentialId(payload.credentialId);
      } else {
        window.localStorage.removeItem(authStorageKey);
      }
    } catch {
      window.localStorage.removeItem(authStorageKey);
    }
  }, []);

  useEffect(() => {
    if (!boxId) return;
    let cancelled = false;

    const load = async () => {
      try {
        const boxData = (await api.getBox(boxId)) as BoxDetail | null;
        if (cancelled) return;
        setBox(boxData);

        const odds = await api.getBoxOdds(boxId);
        if (cancelled) return;
        if (!odds?.oddsSnapshotId) return;
        const snapshot = await api.getOddsSnapshot(odds.oddsSnapshotId);
        if (cancelled) return;
        const items = (snapshot?.snapshotJson?.items ?? []) as SnapshotItem[];
        setSnapshotItems(items);
      } catch {
        if (!cancelled) setBox(null);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [boxId]);

  const userId = credentialId ?? 'anonymous';

  const refreshBalance = async () => {
    if (!credentialId) return;
    try {
      const data = await api.getWalletBalance(userId);
      setBalanceCents(data.balanceCents);
      setBalanceCurrency(data.currency ?? 'USD');
    } catch {
      setBalanceCents(null);
    }
  };

  const refreshInventory = async () => {
    if (!credentialId) return;
    try {
      const data = await api.listAssets(userId);
      setInventory(data ?? []);
    } catch {
      setInventory([]);
    }
  };

  useEffect(() => {
    if (!credentialId) return;
    void refreshBalance();
    void refreshInventory();
  }, [credentialId]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const oddsRows = useMemo(() => {
    if (!box?.odds?.length) return [];
    const snapshotByItem = new Map(snapshotItems.map((item) => [item.itemId, item]));
    const weightedOdds = box.odds.map((entry) => {
      const snapshotEntry = snapshotByItem.get(entry.itemId);
      return {
        ...entry,
        weight: snapshotEntry?.weight ?? entry.weight ?? 1,
      };
    });
    const totalWeight = weightedOdds.reduce((sum, entry) => sum + (entry.weight ?? 0), 0);
    return weightedOdds
      .map((entry) => ({
        ...entry,
        probability: totalWeight > 0 ? (entry.weight / totalWeight) * 100 : 0,
        marketValueCents: entry.item?.marketValueCents ?? 0,
      }))
      .sort((a, b) => b.marketValueCents - a.marketValueCents);
  }, [box?.odds, snapshotItems]);

  const priceTiers = useMemo(() => {
    if (!oddsRows.length) return new Map<string, number>();
    const values = oddsRows.map((entry) => entry.marketValueCents ?? 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = Math.max(1, max - min);
    const tiers = new Map<string, number>();
    for (const entry of oddsRows) {
      const value = entry.marketValueCents ?? 0;
      const bucket = Math.min(4, Math.max(0, Math.floor(((value - min) / range) * 5)));
      tiers.set(entry.itemId, bucket + 1);
    }
    return tiers;
  }, [oddsRows]);

  const ribbonItems = useMemo(() => {
    if (!oddsRows.length) return [];
    const base = oddsRows.map((entry) => entry.item).filter((item): item is BoxItem => Boolean(item));
    return [...base, ...base, ...base];
  }, [oddsRows]);

  const handleUnbox = async () => {
    if (!credentialId || !boxId || !box) return;
    if (balanceCents !== null && balanceCents < box.priceCents) {
      setUnboxError('Not enough balance to unbox.');
      return;
    }
    setUnboxError(null);
    setIsUnboxing(true);
    setUnboxPhase('running');
    setCanClaim(false);
    setWinningItemId(null);
    try {
      const itemWidth = 140;
      const itemGap = 12;
      const itemStep = itemWidth + itemGap;
      const baseItems = oddsRows.map((entry) => entry.item).filter((item): item is BoxItem => Boolean(item));
      const loopWidth = Math.max(1, baseItems.length * itemStep);

      const result = await api.unbox(userId, boxId, `unbox-${Date.now()}`);
      const winningId = (result as { itemId?: string }).itemId ?? null;
      setWinningItemId(winningId);
      const winnerIndex = baseItems.findIndex((item) => item.id === winningId);
      const containerWidth = ribbonRef.current?.clientWidth ?? 0;
      const centerOffset = containerWidth / 2 - itemWidth / 2;
      const currentOffset = ribbonOffsetRef.current ?? 0;
      const baseSpeed = 1920;
      const desiredTravel = baseSpeed * 2;
      let bestTarget = currentOffset - desiredTravel;
      let bestDiff = Number.POSITIVE_INFINITY;
      for (let k = 1; k <= 5; k += 1) {
        const index = Math.max(0, winnerIndex) + baseItems.length * k;
        const target = -(index * itemStep - centerOffset);
        const delta = target - currentOffset;
        if (delta >= 0) continue;
        const diff = Math.abs(Math.abs(delta) - desiredTravel);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestTarget = target;
        }
      }
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const startOffset = ribbonOffsetRef.current ?? currentOffset;
      const totalDistance = Math.abs(startOffset - bestTarget);
      const speed = totalDistance / 2;
      const startTime = performance.now();
      const animate = (now: number) => {
        const elapsed = (now - startTime) / 1000;
        if (elapsed <= 1) {
          const distance = speed * elapsed;
          const nextOffset = startOffset - distance;
          setRibbonOffset(nextOffset);
          ribbonOffsetRef.current = nextOffset;
          setUnboxPhase('running');
        } else if (elapsed <= 3) {
          const t2 = elapsed - 1;
          const distance = speed + speed * t2 - 0.25 * speed * t2 * t2;
          const nextOffset = startOffset - distance;
          setRibbonOffset(nextOffset);
          ribbonOffsetRef.current = nextOffset;
          setUnboxPhase('stopping');
        } else {
          setRibbonOffset(bestTarget);
          ribbonOffsetRef.current = bestTarget;
          setCanClaim(true);
          return;
        }
        rafRef.current = requestAnimationFrame(animate);
      };
      rafRef.current = requestAnimationFrame(animate);
      await refreshBalance();
      await refreshInventory();
    } catch {
      setUnboxError('Not enough balance to unbox.');
    } finally {
      // modal closes on claim
    }
  };

  const handleClaim = () => {
    setIsUnboxing(false);
    setUnboxPhase('idle');
    setCanClaim(false);
  };

  if (!box) {
    return (
      <main className="app">
        <header className="app-header">
          <Link className="brand" href="/">
            <BrandLogo />
            <span>MysteryBox</span>
          </Link>
          <nav className="nav-links">
            <Link href="/">Home</Link>
            <Link href="/boxes">All boxes</Link>
          </nav>
        </header>
        <section className="section">
          <p className="muted-text">Loading box details…</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="app-header">
        <Link className="brand" href="/">
          <BrandLogo />
          <span>MysteryBox</span>
        </Link>
        <nav className="nav-links">
          <Link href="/">Home</Link>
          <Link href="/boxes">All boxes</Link>
        </nav>
        <div className="header-actions">
          {credentialId && balanceCents !== null && (
            <div className="balance-pill">
              <span className="balance-value">{formatMoney(balanceCents, balanceCurrency)}</span>
              <Link className="balance-link" href="/#inventory">
                Inventory
              </Link>
            </div>
          )}
        </div>
      </header>

      <section className="section box-detail">
        <div className="detail-hero">
          <div>
            <p className="eyebrow">Box detail</p>
            <h1>{box.name}</h1>
            <p className="detail-subtitle">{box.description}</p>
            <button
              className="button primary small"
              disabled={!credentialId || isUnboxing}
              onClick={handleUnbox}
            >
              {credentialId ? `Unbox for ${formatMoney(box.priceCents, box.currency)}` : 'Log in to unbox'}
            </button>
            <span className="chip muted inline-chip">Provably fair odds</span>
          </div>
          {box.imageUrl && (
            <div className="detail-media large">
              <img src={resolveImageUrl(box.imageUrl) ?? ''} alt={box.name} />
            </div>
          )}
        </div>
      </section>

      {unboxError && <p className="muted-text error-text">{unboxError}</p>}

      {isUnboxing && (
        <div className="unbox-modal">
          <div className="unbox-modal-card">
            <div className="ribbon-shell">
              <div className="ribbon-marker" />
              <div
                ref={ribbonRef}
                className={`ribbon-track${unboxPhase === 'stopping' ? ' ribbon-stopping' : ''}`}
                style={{ transform: `translateX(${ribbonOffset}px)` }}
              >
                {ribbonItems.map((item, index) => (
                  <div
                    key={`${item.id}-${index}`}
                    className={`ribbon-item${item.id === winningItemId ? ' ribbon-winning' : ''}`}
                  >
                    {item.imageUrl ? (
                      <img src={resolveImageUrl(item.imageUrl) ?? ''} alt={item.name} />
                    ) : (
                      <div className="odds-placeholder">No image</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <p className="muted-text">
              {canClaim ? 'Your item is ready.' : `Opening ${box.name}…`}
            </p>
            <button className="button primary" disabled={!canClaim} onClick={handleClaim}>
              Claim
            </button>
          </div>
        </div>
      )}

      <section className="section odds-section">
        <div className="section-header">
          <h2>Exact probability for every item</h2>
          <p>Probabilities are derived from the current odds snapshot.</p>
        </div>
        <div className="odds-grid">
          {oddsRows.map((entry) => (
            <div key={entry.itemId} className={`odds-card price-tier-${priceTiers.get(entry.itemId) ?? 3}`}>
              <div className="odds-card-top">
                <div>
                  <h3>{entry.item?.name ?? 'Unknown item'}</h3>
                  {entry.item?.brand && <span className="muted-text">{entry.item.brand}</span>}
                </div>
                <span className="chip">{entry.probability.toFixed(4)}%</span>
              </div>
              <div className="odds-card-body">
                {entry.item?.imageUrl ? (
                  <img src={resolveImageUrl(entry.item.imageUrl) ?? ''} alt={entry.item?.name ?? 'Item'} />
                ) : (
                  <div className="odds-placeholder">No image</div>
                )}
                {typeof entry.item?.marketValueCents === 'number' && (
                  <span className="price">{formatMoney(entry.item.marketValueCents, box.currency)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section inventory">
        <div className="section-header">
          <p className="eyebrow">Inventory</p>
          <h2>Your latest items</h2>
          <p>New wins appear here after unboxing.</p>
        </div>
        <div className="panel">
          <div className="panel-header">
            <h3>Items</h3>
            <span className="chip">{inventory.length} items</span>
          </div>
          <div className="inventory-list">
            {inventory.length === 0 && <p className="muted-text">No items yet.</p>}
            {inventory.slice(0, 6).map((item) => (
              <div key={item.id} className="inventory-item">
                <span>{item.itemId}</span>
                <span className="status">{item.status}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
