import { api } from './api';

describe('api', () => {
  it('should work', () => {
    expect(api).toBeDefined();
    expect(typeof api.listBoxes).toBe('function');
    expect(typeof api.unbox).toBe('function');
  });
});
