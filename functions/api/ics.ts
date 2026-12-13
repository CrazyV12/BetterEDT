import { handleIcsProxyRequest } from '../../src/core/security/icsProxyCore';

interface PagesContext {
  request: Request;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleIcsProxyRequest(context.request);
}
