'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@client/api';
import BrandLogo from '../BrandLogo';

type Box = {
  id: string;
  name: string;
  priceCents: number;
  currency: string;
  imageUrl?: string | null;
  odds?: Array<{ item?: { name?: string | null } | null }> | null;
};

const formatMoney = (cents: number, currency: string) => {
  const amount = cents / 100;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
};

export default function BoxesPage() {
  const [credentialId, setCredentialId] = useState<string | null>(null);
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const [balanceCurrency, setBalanceCurrency] = useState<string>('USD');
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [visibleCount, setVisibleCount] = useState(10);
  const loaderRef = useRef<HTMLDivElement | null>(null);
  const authStorageKey = 'mb-auth';
  const catalogAssetBase = process.env['NEXT_PUBLIC_CATALOG_URL'] ?? 'http://localhost:3002';

  const resolveImageUrl = (imageUrl?: string | null) => {
    if (!imageUrl) return null;
    if (imageUrl.startsWith('http')) return imageUrl;
    if (imageUrl.startsWith('/')) return `${catalogAssetBase}${imageUrl}`;
    return imageUrl;
  };

  useEffect(() => {
    let cancelled = false;
    api
      .listBoxes()
      .then((data) => {
        if (!cancelled) setBoxes(data ?? []);
      })
      .catch(() => {
        if (!cancelled) setBoxes([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const refreshBalance = async () => {
    if (!credentialId) return;
    try {
      const data = await api.getWalletBalance(credentialId);
      setBalanceCents(data.balanceCents);
      setBalanceCurrency(data.currency ?? 'USD');
    } catch {
      setBalanceCents(null);
    }
  };

  useEffect(() => {
    if (!credentialId) return;
    void refreshBalance();
  }, [credentialId]);

  useEffect(() => {
    const node = loaderRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => Math.min(count + 10, boxes.length));
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [boxes.length]);

  const visibleBoxes = useMemo(() => boxes.slice(0, visibleCount), [boxes, visibleCount]);

  return (
    <main className="app">
      <header className="app-header">
        <Link className="brand" href="/">
          <BrandLogo />
          <span>MysteryBox</span>
        </Link>
        <nav className="nav-links">
          <Link href="/">Home</Link>
          <a href="#grid">Boxes</a>
        </nav>
        <div className="header-actions">
          <Link className="button ghost" href="/">
            Back home
          </Link>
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

      <section className="section boxes-page-hero">
        <div className="section-header">
          <p className="eyebrow">All boxes</p>
          <h1>Browse every HapaBox drop.</h1>
          <p>Scroll to load more. New boxes are added as you explore.</p>
        </div>
      </section>

      <section id="grid" className="section boxes">
        <div className="boxes-grid">
          {visibleBoxes.map((box) => (
            <Link key={box.id} href={`/boxes/${box.id}`} className="box-card link-card">
              <div className="box-card-top">
                <span className="chip">Live</span>
                <span className="price">{formatMoney(box.priceCents, box.currency)}</span>
              </div>
              <div className={`box-media${box.imageUrl ? '' : ' placeholder'}`}>
                {box.imageUrl ? (
                  <img src={resolveImageUrl(box.imageUrl) ?? ''} alt={box.name} />
                ) : (
                  <span>No preview yet</span>
                )}
              </div>
              <h3>{box.name}</h3>
              <p>Premium items, instant reveal, and verified odds.</p>
              {Array.isArray(box.odds) && (
                <div className="box-items">
                  {box.odds
                    .map((entry) => entry.item?.name)
                    .filter((name): name is string => Boolean(name))
                    .slice(0, 4)
                    .map((name, index) => (
                      <span key={`${box.id}-${name}-${index}`}>{name}</span>
                    ))}
                </div>
              )}
            </Link>
          ))}
        </div>

        {visibleCount < boxes.length && (
          <div className="load-more">
            <span>Loading more boxes…</span>
          </div>
        )}
        <div ref={loaderRef} className="lazy-trigger" />
      </section>
    </main>
  );
}
