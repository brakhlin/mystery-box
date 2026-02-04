import axios from 'axios';

describe('GET /v1/assets', () => {
  it('should return assets list for a user', async () => {
    const res = await axios.get(`/v1/assets`, { params: { userId: 'e2e-test' } });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.data)).toBe(true);
  });
});
