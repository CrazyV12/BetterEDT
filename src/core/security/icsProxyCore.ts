import { checkCalendarUrl } from './urlValidator';

const PROXY_TIMEOUT_MS = 10_000;
const PROXY_MAX_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * Shared serverless ICS proxy handler (used by Vercel /api/ics and Cloudflare Pages /api/ics).
 * Enforces HTTPS-only, anti-SSRF hostname validation, response size limits, timeout,
 * and VCALENDAR verification while adding short CDN caching to protect university servers.
 */
export async function handleIcsProxyRequest(request: Request): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonError(405, 'Méthode non autorisée.');
  }

  let targetRaw: string | null = null;
  try {
    const reqUrl = new URL(request.url);
    targetRaw = reqUrl.searchParams.get('url');
  } catch {
    return jsonError(400, 'Requête invalide.');
  }

  if (!targetRaw) {
    return jsonError(400, 'Paramètre url manquant.');
  }

  const validation = checkCalendarUrl(targetRaw);
  if (!validation.valid || !validation.normalizedUrl) {
    return jsonError(400, validation.error ?? 'URL calendrier non autorisée.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  try {
    const upstream = await fetch(validation.normalizedUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/calendar, text/plain;q=0.9',
        'User-Agent': 'BetterEDT-WebProxy/1.0',
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (upstream.status === 429 || upstream.status >= 500) {
      const retryAfter = upstream.headers.get('retry-after');
      const headers = new Headers({
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (retryAfter) {
        headers.set('Retry-After', retryAfter);
      }
      return new Response(
        JSON.stringify({
          error: `Serveur calendrier indisponible (${upstream.status}).`,
        }),
        { status: upstream.status, headers },
      );
    }

    if (!upstream.ok) {
      return jsonError(
        502,
        `Le serveur calendrier a répondu avec le code HTTP ${upstream.status}.`,
      );
    }

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      const expected = Number.parseInt(contentLength, 10);
      if (!Number.isNaN(expected) && expected > PROXY_MAX_BYTES) {
        return jsonError(413, 'Fichier calendrier trop volumineux (> 5 Mo).');
      }
    }

    const text = await upstream.text();
    if (text.length > PROXY_MAX_BYTES) {
      return jsonError(413, 'Fichier calendrier trop volumineux (> 5 Mo).');
    }

    if (!text.includes('BEGIN:VCALENDAR')) {
      return jsonError(
        502,
        'La source distante ne renvoie pas un flux iCalendar (.ics) valide.',
      );
    }

    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        // Short edge & browser cache to reduce load on university ADE servers
        'Cache-Control': 'public, max-age=180, s-maxage=300, stale-while-revalidate=600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return jsonError(504, 'Délai dépassé en contactant le serveur calendrier.');
    }
    return jsonError(502, 'Impossible de joindre le serveur calendrier.');
  } finally {
    clearTimeout(timer);
  }
}
