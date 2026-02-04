process.env.LOCALSTORAGE_FILE = process.env.LOCALSTORAGE_FILE ?? '/tmp/node-localstorage';

const storageStub = {
  getItem() {
    return null;
  },
  setItem() {},
  removeItem() {},
  clear() {},
  key() {
    return null;
  },
  length: 0,
};

try {
  delete (globalThis as { localStorage?: unknown }).localStorage;
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
} catch {
  // ignore if globals are non-configurable
}

Object.defineProperty(globalThis, 'localStorage', {
  value: storageStub,
  configurable: true,
});

Object.defineProperty(globalThis, 'sessionStorage', {
  value: storageStub,
  configurable: true,
});
