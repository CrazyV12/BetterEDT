import { handleIcsProxyRequest } from './src/core/security/icsProxyCore';

interface WorkerEnv {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/ics') {
      return handleIcsProxyRequest(request);
    }
    return env.ASSETS.fetch(request);
  },
};
