'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@client/api';
import BrandLogo from './BrandLogo';

type Box = {
  id: string;
  name: string;
  priceCents: number;
  currency: string;
  imageUrl?: string | null;
  odds?: Array<{ item?: { name?: string | null } | null }> | null;
};
type InventoryItem = { id: string; itemId: string; status: string };

const formatMoney = (cents: number, currency: string) => {
  const amount = cents / 100;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
};

export default function Index() {
  const [email, setEmail] = useState('user@example.local');
  const [password, setPassword] = useState('password');
  const [credentialId, setCredentialId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authMenuOpen, setAuthMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [unboxResult, setUnboxResult] = useState<Record<string, unknown> | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [balanceCents, setBalanceCents] = useState<number | null>(null);
  const [balanceCurrency, setBalanceCurrency] = useState<string>('USD');
  const authStorageKey = 'mb-auth';

  useEffect(() => {
    let cancelled = false;

    api
      .listBoxes()
      .then((data) => {
        if (cancelled) return;
        setBoxes(data);
        if (data?.[0]?.id) setSelectedBoxId(data[0].id);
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
    if (!raw) {
      setAuthChecked(true);
      return;
    }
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
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!credentialId) return;
    void refreshBalance();
  }, [credentialId]);

  const userId = credentialId ?? 'anonymous';
  const selectedBox = useMemo(() => boxes.find((box) => box.id === selectedBoxId) ?? null, [boxes, selectedBoxId]);
  const collageImages = useMemo(
    () => boxes.map((box) => box.imageUrl).filter((url): url is string => Boolean(url)).slice(0, 18),
    [boxes],
  );
  const inventoryCount = inventory.length;

  const catalogAssetBase = process.env['NEXT_PUBLIC_CATALOG_URL'] ?? 'http://localhost:3002';
  const resolveImageUrl = (imageUrl?: string | null) => {
    if (!imageUrl) return null;
    if (imageUrl.startsWith('http')) return imageUrl;
    if (imageUrl.startsWith('/')) return `${catalogAssetBase}${imageUrl}`;
    return imageUrl;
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

  const persistCredential = (id: string) => {
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
    window.localStorage.setItem(authStorageKey, JSON.stringify({ credentialId: id, expiresAt }));
    setCredentialId(id);
  };

  const handleLogout = () => {
    window.localStorage.removeItem(authStorageKey);
    setCredentialId(null);
    setAuthMenuOpen(false);
    setBalanceCents(null);
  };

  return (
    <main className="app">
      <header className="app-header">
        <Link className="brand" href="/">
          <BrandLogo />
          <span>MysteryBox</span>
        </Link>
        <nav className="nav-links">
          <a href="#boxes">Boxes</a>
          <Link href="/boxes">All boxes</Link>
          <a href="#how">How it works</a>
          <a href="#inventory">Inventory</a>
        </nav>
        <div className="header-actions">
          {credentialId && balanceCents !== null && (
            <div className="balance-pill">
              <span className="balance-value">{formatMoney(balanceCents, balanceCurrency)}</span>
              <Link className="balance-link" href="#inventory">
                Inventory
              </Link>
            </div>
          )}
          {!authChecked ? null : !credentialId ? (
            <>
              <button
                className="button ghost"
                onClick={() => {
                  setAuthMode('login');
                  setAuthModalOpen(true);
                }}
              >
                Log in
              </button>
              <button
                className="button primary"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthModalOpen(true);
                }}
              >
                Sign up
              </button>
            </>
          ) : (
            <div className="user-menu">
              <button className="button ghost" onClick={() => setAuthMenuOpen((open) => !open)}>
                <span className="user-avatar" aria-hidden="true">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8" />
                  </svg>
                </span>
                <span className="sr-only">Account</span>
              </button>
              {authMenuOpen && (
                <div className="menu-card">
                  <div className="menu-item">Signed in as</div>
                  <div className="menu-value">{credentialId}</div>
                  <button className="button ghost" onClick={handleLogout}>
                    Log out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <section className="collage-strip">
        <Link className="collage-link" href="/boxes" aria-label="View all boxes">
          <div className="collage-canvas">
            {collageImages.length > 0
              ? collageImages.map((url, index) => {
                  const rotate = ((index * 9) % 18) - 9;
                  const offsetX = ((index * 17) % 26) - 13;
                  const offsetY = ((index * 13) % 24) - 12;
                  const floatDelay = `${(index % 6) * 0.3}s`;
                  const top = `${(index * 17) % 70}%`;
                  const left = `${(index * 23) % 75}%`;
                  const size = [120, 140, 160, 180, 200][index % 5];
                  const style: React.CSSProperties = {
                    top,
                    left,
                    width: `${size}px`,
                    height: `${Math.round(size * 0.72)}px`,
                    animationDelay: floatDelay,
                    ['--x' as string]: `${offsetX}px`,
                    ['--y' as string]: `${offsetY}px`,
                    ['--r' as string]: `${rotate}deg`,
                  };
                  return (
                    <div key={`${url}-${index}`} className="collage-tile collage-float" style={style}>
                      <img src={resolveImageUrl(url) ?? ''} alt="Box preview" />
                    </div>
                  );
                })
              : Array.from({ length: 12 }).map((_, index) => (
                  <div key={`placeholder-${index}`} className="collage-tile collage-float placeholder">
                    <span>Box preview</span>
                  </div>
                ))}
          </div>
        </Link>
      </section>

      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Instant unboxing</p>
          <h1>
            Unbox premium drops with a <span>provably fair</span> reveal.
          </h1>
          <p className="subtitle">
            Pick a curated box, unlock your reward, and manage inventory instantly. Built for speed, transparency, and
            real-time payouts.
          </p>
          <div className="hero-actions">
            <button className="button primary">Start unboxing</button>
            <button className="button ghost">View odds</button>
          </div>
          <div className="hero-stats">
            <div>
              <strong>4.9/5</strong>
              <span>Player rating</span>
            </div>
            <div>
              <strong>12k+</strong>
              <span>Unboxes today</span>
            </div>
            <div>
              <strong>Instant</strong>
              <span>Payouts</span>
            </div>
          </div>
        </div>
        <div className="hero-card">
          <div className="card-glow" />
          <p className="card-eyebrow">Featured box</p>
          <h3>{selectedBox?.name ?? 'Starter Box'}</h3>
          {selectedBox?.imageUrl && (
            <div className="hero-media">
              <img src={resolveImageUrl(selectedBox.imageUrl) ?? ''} alt={selectedBox.name} />
            </div>
          )}
          <p className="card-price">{selectedBox ? formatMoney(selectedBox.priceCents, selectedBox.currency) : '$5.00'}</p>
          <div className="card-items">
            <span>Limited skin</span>
            <span>Bonus credit</span>
            <span>Collector badge</span>
          </div>
          <button className="button primary full">Unbox now</button>
        </div>
      </section>

      <section id="how" className="section how">
        <div className="section-header">
          <p className="eyebrow">How it works</p>
          <h2>Three steps to unbox with confidence.</h2>
          <p>Every roll is hashed, every reward is logged, and your inventory updates instantly.</p>
        </div>
        <div className="steps">
          <div className="step-card">
            <span>01</span>
            <h3>Choose a box</h3>
            <p>Browse curated collections with transparent odds and price tiers.</p>
          </div>
          <div className="step-card">
            <span>02</span>
            <h3>Reveal instantly</h3>
            <p>Provably fair rolls pick your reward in real time.</p>
          </div>
          <div className="step-card">
            <span>03</span>
            <h3>Manage inventory</h3>
            <p>Credit items, track history, and cash out without friction.</p>
          </div>
        </div>
      </section>

      <section id="boxes" className="section boxes">
        <div className="section-header">
          <p className="eyebrow">Boxes</p>
          <h2>Curated drops for every budget.</h2>
          <p>Pick a box and reveal your item instantly.</p>
          <div className="section-actions">
            <Link className="button ghost" href="/boxes">
              View all boxes
            </Link>
          </div>
        </div>
        <div className="boxes-grid">
          {boxes.slice(0, 10).map((box) => (
            <button
              key={box.id}
              className={`box-card${selectedBoxId === box.id ? ' active' : ''}`}
              onClick={() => setSelectedBoxId(box.id)}
              type="button"
            >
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
                    .slice(0, 3)
                    .map((name, index) => (
                      <span key={`${box.id}-${name}-${index}`}>{name}</span>
                    ))}
                </div>
              )}
              <span className="box-action">Select box</span>
              <Link className="box-link" href={`/boxes/${box.id}`}>
                View details
              </Link>
            </button>
          ))}
        </div>
        {selectedBox && (
          <div className="detail-panel">
            <div>
              <p className="eyebrow">Selected box</p>
              <h3>{selectedBox.name}</h3>
              <p className="detail-subtitle">
                {formatMoney(selectedBox.priceCents, selectedBox.currency)} · Instant reveal · Fair odds
              </p>
            </div>
            {selectedBox.imageUrl && (
              <div className="detail-media">
                <img src={resolveImageUrl(selectedBox.imageUrl) ?? ''} alt={selectedBox.name} />
              </div>
            )}
            <div className="detail-actions">
              <button
                className="button primary"
                onClick={async () => {
                  if (!selectedBoxId) return;
                  try {
                    const result = await api.unbox(userId, selectedBoxId, `unbox-${Date.now()}`);
                    setUnboxResult(result);
                    await refreshInventory();
                  } catch {
                    setUnboxResult(null);
                  }
                }}
                disabled={!credentialId || !selectedBoxId}
              >
                Unbox now
              </button>
              <button className="button ghost">See odds</button>
            </div>
          </div>
        )}
      </section>

      <section id="inventory" className="section inventory">
        <div className="section-header">
          <p className="eyebrow">Wallet + inventory</p>
          <h2>Track balances and rewards in one place.</h2>
          <p>Run dev credits, check inventory, and view your latest unbox.</p>
        </div>
        <div className="inventory-grid">
          <div className="panel">
            <div className="panel-header">
              <h3>Wallet</h3>
              <span className="chip muted">Dev tools</span>
            </div>
            <p className="panel-value">$10 demo credit</p>
            <div className="panel-actions">
              <button
                className="button primary"
                onClick={async () => {
                  try {
                    await api.creditWallet(userId, 1000, 'USD', `credit-${Date.now()}`);
                    await refreshBalance();
                  } catch {
                    // ignore transient fetch errors
                  }
                }}
                disabled={!credentialId}
              >
                Add demo credit
              </button>
              <button className="button ghost" onClick={refreshInventory} disabled={!credentialId}>
                Sync inventory
              </button>
            </div>
          </div>
          <div className="panel">
            <div className="panel-header">
              <h3>Inventory</h3>
              <span className="chip">{inventoryCount} items</span>
            </div>
            <div className="inventory-list">
              {inventory.length === 0 && <p className="muted-text">No items yet. Unbox your first reward.</p>}
              {inventory.slice(0, 4).map((item) => (
                <div key={item.id} className="inventory-item">
                  <span>{item.itemId}</span>
                  <span className="status">{item.status}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="panel">
            <div className="panel-header">
              <h3>Last unbox</h3>
              <span className="chip muted">Realtime</span>
            </div>
            {unboxResult ? (
              <pre className="result-card">{JSON.stringify(unboxResult, null, 2)}</pre>
            ) : (
              <p className="muted-text">No unbox yet. Choose a box to reveal your reward.</p>
            )}
          </div>
        </div>
      </section>

      <section id="auth" className="section auth">
        <div className="section-header">
          <p className="eyebrow">Account</p>
          <h2>Sign in to sync your rewards.</h2>
          <p>Use the header buttons to register or login.</p>
        </div>
        <div className="auth-card">
          <div className="auth-meta">Credential ID: {credentialId ?? 'not set'}</div>
          {!credentialId && (
            <button
              className="button primary"
              onClick={() => {
                setAuthMode('login');
                setAuthModalOpen(true);
              }}
            >
              Open login
            </button>
          )}
        </div>
      </section>

      {authModalOpen && (
        <div className="modal-backdrop" onClick={() => setAuthModalOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>{authMode === 'login' ? 'Log in' : 'Create account'}</h3>
              <button className="button ghost" onClick={() => setAuthModalOpen(false)}>
                Close
              </button>
            </div>
            <div className="auth-fields">
              <label>
                Email
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email" />
              </label>
              <label>
                Password
                <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" type="password" />
              </label>
            </div>
            <div className="auth-actions">
              {authMode === 'signup' ? (
                <button
                  className="button primary"
                  onClick={async () => {
                    try {
                      const data = await api.register(email, password);
                      persistCredential(data.id);
                      await refreshBalance();
                      setAuthModalOpen(false);
                    } catch {
                      setCredentialId(null);
                    }
                  }}
                >
                  Create account
                </button>
              ) : (
                <button
                  className="button primary"
                  onClick={async () => {
                    try {
                      const data = await api.login(email, password);
                      if (data?.error) return;
                      persistCredential(credentialId ?? email);
                      await refreshBalance();
                      setAuthModalOpen(false);
                    } catch {
                      setCredentialId(null);
                    }
                  }}
                >
                  Log in
                </button>
              )}
              <button
                className="button ghost"
                onClick={() => setAuthMode((mode) => (mode === 'login' ? 'signup' : 'login'))}
              >
                {authMode === 'login' ? 'Need an account?' : 'Already have an account?'}
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="section testimonials">
        <div className="section-header">
          <p className="eyebrow">Testimonials</p>
          <h2>Players love the transparency.</h2>
          <p>“The reveal feels instant and the odds are clear. That’s why we keep coming back.”</p>
        </div>
        <div className="testimonial-grid">
          <div className="testimonial-card">
            <p>“Fast payouts and clean inventory tracking. Exactly what I wanted.”</p>
            <span>— Kai, collector</span>
          </div>
          <div className="testimonial-card">
            <p>“The odds view + provably fair roll are a game changer.”</p>
            <span>— Mya, streamer</span>
          </div>
          <div className="testimonial-card">
            <p>“UI looks premium and the unbox flow is smooth.”</p>
            <span>— Jay, early user</span>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div>
          <Link className="brand" href="/">
            <BrandLogo />
            <span>MysteryBox</span>
          </Link>
          <p className="muted-text">Provably fair unboxing with instant inventory management.</p>
        </div>
        <div className="footer-links">
          <a href="#boxes">Boxes</a>
          <a href="#how">How it works</a>
          <a href="#inventory">Inventory</a>
          <a href="#auth">Account</a>
        </div>
      </footer>
    </main>
  );
}
