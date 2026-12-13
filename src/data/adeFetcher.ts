import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkCalendarUrl, MAX_URL_LENGTH } from '../core/security/urlValidator';
import {
  GuardReason,
  PersistedGuardState,
  RateLimitPersistence,
  RequestGuard,
} from './requestGuard';

export { MAX_URL_LENGTH };
export const MAX_ICS_BYTES = 5 * 1024 * 1024; // 5 MB safety cap against oversized payloads
export const DEFAULT_TIMEOUT_MS = 12_000;

const GUARD_STORAGE_KEY = '@mon_edt/rate_limit_v1';

const asyncStorageGuardPersistence: RateLimitPersistence = {
  async load(): Promise<PersistedGuardState | null> {
    const raw = await AsyncStorage.getItem(GUARD_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PersistedGuardState;
    } catch {
      return null;
    }
  },
  async save(state: PersistedGuardState): Promise<void> {
    await AsyncStorage.setItem(GUARD_STORAGE_KEY, JSON.stringify(state));
  },
};

export const sharedRequestGuard = new RequestGuard(
  undefined,
  asyncStorageGuardPersistence,
);

export class AdeFetchError extends Error {
  readonly isNetworkError: boolean;
  readonly isRateLimited: boolean;
  readonly isSilentSkip: boolean;
  readonly reason?: GuardReason;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      isNetworkError?: boolean;
      isRateLimited?: boolean;
      isSilentSkip?: boolean;
      reason?: GuardReason;
      retryAfterSeconds?: number;
    } = {},
  ) {
    super(message);
    this.name = 'AdeFetchError';
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isRateLimited = Boolean(options.isRateLimited);
    this.isSilentSkip = Boolean(options.isSilentSkip);
    this.reason = options.reason;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

/**
 * Validates that a calendar URL uses HTTPS, fits within safe length limits,
 * and does not point to private/loopback network addresses (SSRF protection).
 */
export function validateCalendarUrl(rawUrl: string): string {
  const res = checkCalendarUrl(rawUrl);
  if (!res.valid || !res.normalizedUrl) {
    throw new AdeFetchError(res.error ?? 'Lien calendrier invalide.');
  }
  return res.normalizedUrl;
}

function parseRetryAfterSeconds(header: string | null): number | undefined {
  if (!header) return undefined;
  const numeric = Number.parseInt(header.trim(), 10);
  if (!Number.isNaN(numeric) && numeric > 0) {
    return numeric;
  }
  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) {
    const deltaSec = Math.ceil((dateMs - Date.now()) / 1000);
    return deltaSec > 0 ? deltaSec : undefined;
  }
  return undefined;
}

export interface FetchIcsOptions {
  mode?: 'auto' | 'manual';
  timeoutMs?: number;
  guard?: RequestGuard;
}

/**
 * In web browsers (PC / Safari iOS), university ADE servers do not expose CORS headers.
 * Route browser requests through the same-origin `/api/ics` proxy (or an optional
 * `EXPO_PUBLIC_ICS_PROXY_URL` override), while native Android/iOS apps fetch directly.
 */
function isBrowserRuntime(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

export function resolveFetchTargetUrl(safeUrl: string): string {
  if (!isBrowserRuntime()) {
    return safeUrl;
  }
  const configuredProxy =
    typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_ICS_PROXY_URL
      ? process.env.EXPO_PUBLIC_ICS_PROXY_URL.trim()
      : '';
  const proxyBase = configuredProxy || '/api/ics';
  const separator = proxyBase.includes('?') ? '&' : '?';
  return `${proxyBase}${separator}url=${encodeURIComponent(safeUrl)}`;
}

/**
 * Fetches an iCalendar (.ics) feed with:
 * - strict HTTPS & anti-SSRF URL validation
 * - single-flight deduplication, cooldown, sliding-window rate limits, and circuit breaker
 * - HTTP 429 / Retry-After & 5xx exponential backoff
 * - response size cap (5 MB) and strict timeout (12s)
 */
export async function fetchAdeIcsFromUrl(
  url: string,
  options: FetchIcsOptions = {},
): Promise<string> {
  const safeUrl = validateCalendarUrl(url);
  const mode = options.mode ?? 'manual';
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const guard = options.guard ?? sharedRequestGuard;

  await guard.hydrate();
  const check = guard.canRequest(safeUrl, mode);
  if (!check.allowed) {
    throw new AdeFetchError(
      check.message ?? 'Actualisation temporairement limitée.',
      {
        isRateLimited: true,
        isSilentSkip:
          check.reason === 'AUTO_TTL_FRESH' || check.reason === 'IN_FLIGHT',
        reason: check.reason,
        retryAfterSeconds: check.retryAfterSeconds,
      },
    );
  }

  await guard.beginRequest(safeUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const targetUrl = resolveFetchTargetUrl(safeUrl);
    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/calendar, text/plain;q=0.9',
      },
      signal: controller.signal,
    });

    if (response.status === 429 || response.status >= 500) {
      const retryAfterSec = parseRetryAfterSeconds(
        response.headers.get('retry-after'),
      );
      await guard.recordFailure(safeUrl, {
        httpStatus: response.status,
        retryAfterSeconds: retryAfterSec,
      });
      throw new AdeFetchError(
        response.status === 429
          ? 'Le serveur limite temporairement les requêtes. Réessayez plus tard.'
          : `Le serveur du calendrier est temporairement indisponible (${response.status}).`,
        {
          isNetworkError: true,
          isRateLimited: response.status === 429,
          retryAfterSeconds: retryAfterSec,
        },
      );
    }

    if (!response.ok) {
      guard.releaseInFlight(safeUrl);
      throw new AdeFetchError(
        `Le serveur du calendrier a répondu avec le code HTTP ${response.status}.`,
      );
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const expectedBytes = Number.parseInt(contentLengthHeader, 10);
      if (!Number.isNaN(expectedBytes) && expectedBytes > MAX_ICS_BYTES) {
        guard.releaseInFlight(safeUrl);
        throw new AdeFetchError(
          'Ce calendrier est trop volumineux (limite de sécurité : 5 Mo).',
        );
      }
    }

    const text = await response.text();
    if (text.length > MAX_ICS_BYTES) {
      guard.releaseInFlight(safeUrl);
      throw new AdeFetchError(
        'Ce calendrier dépasse la taille maximale autorisée (5 Mo).',
      );
    }

    if (!text.includes('BEGIN:VCALENDAR')) {
      guard.releaseInFlight(safeUrl);
      throw new AdeFetchError(
        'Le lien ne renvoie pas un fichier calendrier (.ics) valide.',
      );
    }

    await guard.recordSuccess(safeUrl);
    return text;
  } catch (err) {
    if (err instanceof AdeFetchError) {
      throw err;
    }
    await guard.recordFailure(safeUrl);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AdeFetchError(
        'Délai de connexion dépassé. Affichage du calendrier hors-ligne.',
        { isNetworkError: true },
      );
    }
    throw new AdeFetchError(
      'Connexion impossible. Affichage du calendrier hors-ligne.',
      { isNetworkError: true },
    );
  } finally {
    clearTimeout(timer);
  }
}
