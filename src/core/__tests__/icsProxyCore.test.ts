import { describe, expect, it } from 'vitest';
import { handleIcsProxyRequest } from '../security/icsProxyCore';

describe('handleIcsProxyRequest', () => {
  it('rejects non-GET methods with 405', async () => {
    const req = new Request('https://example.com/api/ics?url=https://edt.uca.fr/test.ics', {
      method: 'POST',
    });
    const res = await handleIcsProxyRequest(req);
    expect(res.status).toBe(405);
  });

  it('rejects missing url parameter with 400', async () => {
    const req = new Request('https://example.com/api/ics');
    const res = await handleIcsProxyRequest(req);
    expect(res.status).toBe(400);
  });

  it('blocks private/SSRF and non-HTTPS targets with 400', async () => {
    const blockedUrls = [
      'http://edt.uca.fr/cal.ics',
      'https://127.0.0.1/secret',
      'https://169.254.169.254/latest/meta-data/',
      'https://localhost:8080/cal.ics',
      'https://192.168.1.1/cal.ics',
    ];
    for (const target of blockedUrls) {
      const req = new Request(
        `https://example.com/api/ics?url=${encodeURIComponent(target)}`,
      );
      const res = await handleIcsProxyRequest(req);
      expect(res.status).toBe(400);
    }
  });
});
