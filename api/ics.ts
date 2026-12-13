import { handleIcsProxyRequest } from '../src/core/security/icsProxyCore';

export async function GET(request: Request): Promise<Response> {
  return handleIcsProxyRequest(request);
}
