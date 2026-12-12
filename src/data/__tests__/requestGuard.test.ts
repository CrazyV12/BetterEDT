import { describe, expect, it } from 'vitest';
import { checkCalendarUrl } from '../../core/security/urlValidator';
import {
  buildUcaCalendarUrl,
  MAX_UCA_RESOURCES,
} from '../../core/uca/ucaUrlBuilder';
import {
  PersistedGuardState,
  RateLimitPersistence,
  RequestGuard,
} from '../requestGuard';

const TEST_URL = 'https://edt.uca.fr/jsp/custom/modules/plannings/anonymous_cal.jsp?resources=51820&calType=ical&projectId=4';

describe('Anti-spam, rate limiting, circuit breaker & URL security', () => {
  it('blocks duplicate concurrent in-flight requests (single-flight lock)', async () => {
    const guard = new RequestGuard();
    const t0 = 1_700_000_000_000;

    expect(guard.canRequest(TEST_URL, 'manual', t0).allowed).toBe(true);
    await guard.beginRequest(TEST_URL, t0);

    const dup = guard.canRequest(TEST_URL, 'manual', t0 + 100);
    expect(dup.allowed).toBe(false);
    expect(dup.reason).toBe('IN_FLIGHT');

    await guard.recordSuccess(TEST_URL, t0 + 200);
  });

  it('enforces manual cooldown (15s) and automatic background refresh TTL (5min)', async () => {
    const guard = new RequestGuard({
      manualCooldownMs: 15_000,
      autoRefreshTtlMs: 300_000,
    });
    const t0 = 1_700_000_000_000;

    await guard.beginRequest(TEST_URL, t0);
    await guard.recordSuccess(TEST_URL, t0 + 100);

    // Manual spam 3 seconds later -> blocked by cooldown
    const manualSpam = guard.canRequest(TEST_URL, 'manual', t0 + 3_100);
    expect(manualSpam.allowed).toBe(false);
    expect(manualSpam.reason).toBe('COOLDOWN');
    expect(manualSpam.retryAfterSeconds).toBe(12);

    // Manual after 16 seconds -> allowed
    expect(guard.canRequest(TEST_URL, 'manual', t0 + 16_100).allowed).toBe(true);

    // Auto refresh 2 minutes later -> skipped silently (fresh cache)
    const autoEarly = guard.canRequest(TEST_URL, 'auto', t0 + 120_100);
    expect(autoEarly.allowed).toBe(false);
    expect(autoEarly.reason).toBe('AUTO_TTL_FRESH');

    // Auto refresh after 5+ minutes -> allowed
    expect(guard.canRequest(TEST_URL, 'auto', t0 + 301_000).allowed).toBe(true);
  });

  it('enforces per-minute and per-hour sliding-window rate limits across restarts', async () => {
    let saved: PersistedGuardState | null = null;
    const memPersistence: RateLimitPersistence = {
      async load() {
        return saved;
      },
      async save(state) {
        saved = JSON.parse(JSON.stringify(state)) as PersistedGuardState;
      },
    };

    const guard = new RequestGuard(
      {
        manualCooldownMs: 0,
        maxRequestsPerMinute: 3,
        maxRequestsPerHour: 5,
      },
      memPersistence,
    );

    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 3; i += 1) {
      const url = `${TEST_URL}&i=${i}`;
      expect(guard.canRequest(url, 'manual', t0 + i * 1000).allowed).toBe(true);
      await guard.beginRequest(url, t0 + i * 1000);
      await guard.recordSuccess(url, t0 + i * 1000 + 50);
    }

    // 4th request inside same minute -> blocked
    const minuteBlocked = guard.canRequest(`${TEST_URL}&i=3`, 'manual', t0 + 5000);
    expect(minuteBlocked.allowed).toBe(false);
    expect(minuteBlocked.reason).toBe('RATE_LIMIT_MINUTE');

    // Simulate app restart: new RequestGuard loads persisted timestamps
    const restartedGuard = new RequestGuard(
      {
        manualCooldownMs: 0,
        maxRequestsPerMinute: 3,
        maxRequestsPerHour: 5,
      },
      memPersistence,
    );
    await restartedGuard.hydrate();

    // Still blocked inside the minute even after restart
    expect(
      restartedGuard.canRequest(`${TEST_URL}&i=3`, 'manual', t0 + 10_000).allowed,
    ).toBe(false);

    // 2 minutes later -> 2 more requests succeed, 6th in the hour is blocked
    const t2 = t0 + 120_000;
    for (let i = 3; i < 5; i += 1) {
      const url = `${TEST_URL}&i=${i}`;
      expect(restartedGuard.canRequest(url, 'manual', t2 + i * 1000).allowed).toBe(
        true,
      );
      await restartedGuard.beginRequest(url, t2 + i * 1000);
      await restartedGuard.recordSuccess(url, t2 + i * 1000 + 50);
    }

    const hourBlocked = restartedGuard.canRequest(
      `${TEST_URL}&i=5`,
      'manual',
      t2 + 10_000,
    );
    expect(hourBlocked.allowed).toBe(false);
    expect(hourBlocked.reason).toBe('RATE_LIMIT_HOUR');
  });

  it('opens circuit breaker with exponential backoff on HTTP 429 and 503', async () => {
    const guard = new RequestGuard({
      baseBackoffMs: 30_000,
      maxBackoffMs: 300_000,
    });
    const t0 = 1_700_000_000_000;

    await guard.beginRequest(TEST_URL, t0);
    await guard.recordFailure(TEST_URL, {
      httpStatus: 429,
      retryAfterSeconds: 45,
      nowMs: t0 + 100,
    });

    const blocked = guard.canRequest(TEST_URL, 'manual', t0 + 10_100);
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('CIRCUIT_OPEN');
    expect(blocked.retryAfterSeconds).toBe(35);

    // Second failure doubles backoff to 60s
    const t1 = t0 + 50_000;
    await guard.beginRequest(TEST_URL, t1);
    await guard.recordFailure(TEST_URL, {
      httpStatus: 503,
      nowMs: t1 + 100,
    });
    const blocked2 = guard.canRequest(TEST_URL, 'manual', t1 + 1000);
    expect(blocked2.allowed).toBe(false);
    expect(blocked2.retryAfterSeconds).toBe(60);
  });

  it('rejects non-HTTPS, loopback/private SSRF URLs, oversized URLs, and >15 UCA resources', () => {
    expect(checkCalendarUrl(TEST_URL).valid).toBe(true);
    expect(checkCalendarUrl('http://edt.uca.fr/cal.ics').valid).toBe(false);
    expect(checkCalendarUrl('https://localhost/cal.ics').valid).toBe(false);
    expect(checkCalendarUrl('https://127.0.0.1/cal.ics').valid).toBe(false);
    expect(checkCalendarUrl('https://192.168.1.1/cal.ics').valid).toBe(false);
    expect(checkCalendarUrl('https://10.0.0.5/cal.ics').valid).toBe(false);
    expect(checkCalendarUrl('file:///etc/passwd').valid).toBe(false);
    expect(
      checkCalendarUrl(`https://edt.uca.fr/${'a'.repeat(2100)}`).valid,
    ).toBe(false);

    const tooManyIds = Array.from(
      { length: MAX_UCA_RESOURCES + 1 },
      (_, i) => i + 1,
    );
    expect(() => buildUcaCalendarUrl(tooManyIds)).toThrow();
  });
});
