import axios from 'axios';

describe('GET /v1/auth/me', () => {
  it('should return ok', async () => {
    const res = await axios.get(`/v1/auth/me`);

    expect(res.status).toBe(200);
    expect(res.data).toEqual({ ok: true });
  });
});
