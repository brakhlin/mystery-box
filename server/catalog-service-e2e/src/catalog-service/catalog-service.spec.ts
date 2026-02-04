import axios from 'axios';

describe('GET /v1/boxes', () => {
  it('should return at least one active box', async () => {
    const res = await axios.get(`/v1/boxes`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.data)).toBe(true);
    expect(res.data.length).toBeGreaterThan(0);
    expect(res.data[0]).toHaveProperty('id');
  });
});
