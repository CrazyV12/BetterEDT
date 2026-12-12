export interface RateLimitPersistence {
  load(): Promise<PersistedGuardState | null>;
  save(state: PersistedGuardState): Promise<void>;
}

export interface PersistedGuardState {
  requestTimestampsMs: number[];
  consecutiveFailures: number;
  blockedUntilMs: number;
  lastSuccessByUrl: Record<string, number>;
}

export interface RequestGuardConfig {
  /** Minimum interval between manual refreshes of the same URL (ms) */
  manualCooldownMs: number;
  /** Minimum interval before automatic background refresh on app launch (ms) */
  autoRefreshTtlMs: number;
  /** Max outgoing HTTP requests allowed in a 1-minute sliding window */
  maxRequestsPerMinute: number;
  /** Max outgoing HTTP requests allowed in a 1-hour sliding window */
  maxRequestsPerHour: number;
  /** Initial circuit-breaker backoff on server error (ms) */
  baseBackoffMs: number;
  /** Maximum circuit-breaker backoff (ms) */
  maxBackoffMs: number;
}

export const DEFAULT_GUARD_CONFIG: RequestGuardConfig = {
  manualCooldownMs: 15_000, // 15 seconds between manual refreshes
  autoRefreshTtlMs: 5 * 60_000, // 5 minutes between automatic launch refreshes
  maxRequestsPerMinute: 6,
  maxRequestsPerHour: 30,
  baseBackoffMs: 30_000, // 30s -> 60s -> 120s -> 240s -> max 15min
  maxBackoffMs: 15 * 60_000,
};

export type GuardReason =
  | 'IN_FLIGHT'
  | 'AUTO_TTL_FRESH'
  | 'COOLDOWN'
  | 'RATE_LIMIT_MINUTE'
  | 'RATE_LIMIT_HOUR'
  | 'CIRCUIT_OPEN';

export interface GuardCheckResult {
  allowed: boolean;
  reason?: GuardReason;
  retryAfterSeconds?: number;
  message?: string;
}

const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 3_600_000;

/**
 * Client-side anti-spam, rate-limiting, single-flight deduplication, and circuit-breaker guard.
 * Protects upstream university calendar servers from accidental hammering / DDoS
 * and prevents retry storms during outages (429 / 5xx).
 */
export class RequestGuard {
  private readonly config: RequestGuardConfig;
  private readonly persistence?: RateLimitPersistence;
  private hydrated = false;
  private inFlightUrls = new Set<string>();
  private state: PersistedGuardState = {
    requestTimestampsMs: [],
    consecutiveFailures: 0,
    blockedUntilMs: 0,
    lastSuccessByUrl: {},
  };

  constructor(
    config: Partial<RequestGuardConfig> = {},
    persistence?: RateLimitPersistence,
  ) {
    this.config = { ...DEFAULT_GUARD_CONFIG, ...config };
    this.persistence = persistence;
  }

  async hydrate(): Promise<void> {
    if (this.hydrated || !this.persistence) {
      this.hydrated = true;
      return;
    }
    try {
      const loaded = await this.persistence.load();
      if (loaded) {
        this.state = {
          requestTimestampsMs: Array.isArray(loaded.requestTimestampsMs)
            ? loaded.requestTimestampsMs
            : [],
          consecutiveFailures:
            typeof loaded.consecutiveFailures === 'number'
              ? loaded.consecutiveFailures
              : 0,
          blockedUntilMs:
            typeof loaded.blockedUntilMs === 'number'
              ? loaded.blockedUntilMs
              : 0,
          lastSuccessByUrl: loaded.lastSuccessByUrl ?? {},
        };
      }
    } catch {
      // Ignore persistence read errors; continue with in-memory protection
    } finally {
      this.hydrated = true;
    }
  }

  private async persist(): Promise<void> {
    if (!this.persistence) return;
    try {
      await this.persistence.save(this.state);
    } catch {
      // Best-effort persistence
    }
  }

  private pruneOldTimestamps(nowMs: number): void {
    const cutoff = nowMs - ONE_HOUR_MS;
    this.state.requestTimestampsMs = this.state.requestTimestampsMs.filter(
      (ts) => ts >= cutoff,
    );
  }

  /**
   * Checks whether a request for `url` may proceed right now.
   * Does not consume quota; call `beginRequest` once allowed.
   */
  canRequest(
    url: string,
    mode: 'auto' | 'manual',
    nowMs: number = Date.now(),
  ): GuardCheckResult {
    const normalizedUrl = url.trim();

    // 1. Single-flight deduplication
    if (this.inFlightUrls.has(normalizedUrl)) {
      return {
        allowed: false,
        reason: 'IN_FLIGHT',
        retryAfterSeconds: 2,
        message: 'Actualisation déjà en cours…',
      };
    }

    // 2. Circuit breaker backoff (after 429 / 5xx / repeated failures)
    if (this.state.blockedUntilMs > nowMs) {
      const retrySec = Math.max(
        1,
        Math.ceil((this.state.blockedUntilMs - nowMs) / 1000),
      );
      return {
        allowed: false,
        reason: 'CIRCUIT_OPEN',
        retryAfterSeconds: retrySec,
        message: `Serveur temporairement indisponible. Nouvelle tentative dans ${retrySec} s.`,
      };
    }

    // 3. Per-URL freshness TTL (auto) or cooldown (manual)
    const lastSuccess = this.state.lastSuccessByUrl[normalizedUrl] ?? 0;
    if (lastSuccess > 0) {
      const elapsed = nowMs - lastSuccess;
      if (mode === 'auto' && elapsed < this.config.autoRefreshTtlMs) {
        const retrySec = Math.ceil(
          (this.config.autoRefreshTtlMs - elapsed) / 1000,
        );
        return {
          allowed: false,
          reason: 'AUTO_TTL_FRESH',
          retryAfterSeconds: retrySec,
        };
      }
      if (mode === 'manual' && elapsed < this.config.manualCooldownMs) {
        const retrySec = Math.max(
          1,
          Math.ceil((this.config.manualCooldownMs - elapsed) / 1000),
        );
        return {
          allowed: false,
          reason: 'COOLDOWN',
          retryAfterSeconds: retrySec,
          message: `Déjà à jour. Patientez ${retrySec} s avant de réactualiser.`,
        };
      }
    }

    // 4. Sliding window rate limits (per minute and per hour)
    this.pruneOldTimestamps(nowMs);
    const recentMinute = this.state.requestTimestampsMs.filter(
      (ts) => ts >= nowMs - ONE_MINUTE_MS,
    );
    if (recentMinute.length >= this.config.maxRequestsPerMinute) {
      const oldestInMinute = recentMinute[0] ?? nowMs;
      const retrySec = Math.max(
        1,
        Math.ceil((oldestInMinute + ONE_MINUTE_MS - nowMs) / 1000),
      );
      return {
        allowed: false,
        reason: 'RATE_LIMIT_MINUTE',
        retryAfterSeconds: retrySec,
        message: `Trop de requêtes. Réessayez dans ${retrySec} s.`,
      };
    }

    if (this.state.requestTimestampsMs.length >= this.config.maxRequestsPerHour) {
      const oldestInHour = this.state.requestTimestampsMs[0] ?? nowMs;
      const retrySec = Math.max(
        1,
        Math.ceil((oldestInHour + ONE_HOUR_MS - nowMs) / 1000),
      );
      return {
        allowed: false,
        reason: 'RATE_LIMIT_HOUR',
        retryAfterSeconds: retrySec,
        message: 'Limite horaire d’actualisations atteinte. Affichage hors-ligne.',
      };
    }

    return { allowed: true };
  }

  async beginRequest(url: string, nowMs: number = Date.now()): Promise<void> {
    const normalizedUrl = url.trim();
    this.inFlightUrls.add(normalizedUrl);
    this.pruneOldTimestamps(nowMs);
    this.state.requestTimestampsMs.push(nowMs);
    await this.persist();
  }

  async recordSuccess(url: string, nowMs: number = Date.now()): Promise<void> {
    const normalizedUrl = url.trim();
    this.inFlightUrls.delete(normalizedUrl);
    this.state.consecutiveFailures = 0;
    this.state.blockedUntilMs = 0;
    this.state.lastSuccessByUrl[normalizedUrl] = nowMs;

    // Keep map bounded to latest 10 URLs
    const keys = Object.keys(this.state.lastSuccessByUrl);
    if (keys.length > 10) {
      keys.sort(
        (a, b) =>
          (this.state.lastSuccessByUrl[a] ?? 0) -
          (this.state.lastSuccessByUrl[b] ?? 0),
      );
      for (const oldKey of keys.slice(0, keys.length - 10)) {
        delete this.state.lastSuccessByUrl[oldKey];
      }
    }
    await this.persist();
  }

  /**
   * Records a failed/throttled request and activates exponential backoff when needed
   * (immediately on HTTP 429/503, or after 2+ consecutive failures).
   */
  async recordFailure(
    url: string,
    options: {
      httpStatus?: number;
      retryAfterSeconds?: number;
      nowMs?: number;
    } = {},
  ): Promise<void> {
    const normalizedUrl = url.trim();
    const nowMs = options.nowMs ?? Date.now();
    this.inFlightUrls.delete(normalizedUrl);
    this.state.consecutiveFailures += 1;

    const isRateLimited = options.httpStatus === 429;
    const isServerOverload =
      typeof options.httpStatus === 'number' && options.httpStatus >= 500;

    if (
      isRateLimited ||
      isServerOverload ||
      this.state.consecutiveFailures >= 2
    ) {
      const expBackoff = Math.min(
        this.config.maxBackoffMs,
        this.config.baseBackoffMs *
          Math.pow(2, Math.max(0, this.state.consecutiveFailures - 1)),
      );
      const serverRetryMs =
        options.retryAfterSeconds && options.retryAfterSeconds > 0
          ? Math.min(this.config.maxBackoffMs, options.retryAfterSeconds * 1000)
          : 0;
      const delayMs = Math.max(expBackoff, serverRetryMs);
      this.state.blockedUntilMs = nowMs + delayMs;
    }

    await this.persist();
  }

  releaseInFlight(url: string): void {
    this.inFlightUrls.delete(url.trim());
  }

  async reset(): Promise<void> {
    this.inFlightUrls.clear();
    this.state = {
      requestTimestampsMs: [],
      consecutiveFailures: 0,
      blockedUntilMs: 0,
      lastSuccessByUrl: {},
    };
    await this.persist();
  }
}
