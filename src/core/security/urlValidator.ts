export const MAX_URL_LENGTH = 2048;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^0\.0\.0\.0$/,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
];

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

/**
 * Pure URL validator: enforces HTTPS, max length (2048), and blocks loopback/private network
 * hosts to prevent SSRF or local-network probing.
 */
export function checkCalendarUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Veuillez saisir un lien calendrier (.ics).' };
  }
  if (trimmed.length > MAX_URL_LENGTH) {
    return {
      valid: false,
      error: 'Le lien saisi est trop long (max 2048 caractères).',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Le format du lien calendrier est invalide.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Seuls les liens sécurisés (https://) sont autorisés.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    !host.includes('.') ||
    PRIVATE_HOST_PATTERNS.some((re) => re.test(host))
  ) {
    return { valid: false, error: 'Adresse de serveur non autorisée.' };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}
