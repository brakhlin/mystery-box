import axios from 'axios';

describe('GET /v1/users/me', () => {
  it('should require a credential header', async () => {
    const res = await axios.get(`/v1/users/me`);

    expect(res.status).toBe(200);
    expect(res.data).toEqual({ error: 'missing_credential_id' });
  });
});
