import axios from 'axios';

describe('GET /v1/provably-fair/status', () => {
  it('should return the current server seed hash', async () => {
    const res = await axios.get(`/v1/provably-fair/status`);

    expect(res.status).toBe(200);
    expect(res.data).toHaveProperty('serverSeedHash');
  });
});
