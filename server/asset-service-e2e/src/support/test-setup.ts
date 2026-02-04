/* eslint-disable */
import axios from 'axios';

module.exports = async function () {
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

  Object.defineProperty(globalThis, 'localStorage', {
    value: storageStub,
    configurable: true,
  });

  Object.defineProperty(globalThis, 'sessionStorage', {
    value: storageStub,
    configurable: true,
  });

  // Configure axios for tests to use.
  const host = process.env.HOST ?? '127.0.0.1';
  const port = process.env.PORT ?? '3004';
  axios.defaults.baseURL = `http://${host}:${port}`;
};
