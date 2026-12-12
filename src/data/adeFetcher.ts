export class AdeFetchError extends Error {
  readonly isNetworkError: boolean;

  constructor(message: string, isNetworkError = false) {
    super(message);
    this.name = 'AdeFetchError';
    this.isNetworkError = isNetworkError;
  }
}

/**
 * Fetches an ADE Campus iCalendar (.ics) feed over HTTP/HTTPS with a timeout
 * and validates that the payload looks like a VCALENDAR document.
 */
export async function fetchAdeIcsFromUrl(
  url: string,
  timeoutMs = 15_000,
): Promise<string> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new AdeFetchError(
      'Le lien du calendrier doit commencer par http:// ou https://.',
      false,
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(trimmed, {
      method: 'GET',
      headers: {
        Accept: 'text/calendar, text/plain, */*',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AdeFetchError(
        `Le serveur du calendrier a répondu avec le code HTTP ${response.status}.`,
        false,
      );
    }

    const text = await response.text();
    if (!text.includes('BEGIN:VCALENDAR')) {
      throw new AdeFetchError(
        'Le lien ne renvoie pas un fichier calendrier (.ics) valide.',
        false,
      );
    }

    return text;
  } catch (err) {
    if (err instanceof AdeFetchError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AdeFetchError(
        'Délai de connexion dépassé. Affichage du calendrier hors-ligne.',
        true,
      );
    }
    throw new AdeFetchError(
      'Connexion impossible. Affichage du calendrier hors-ligne.',
      true,
    );
  } finally {
    clearTimeout(timer);
  }
}
