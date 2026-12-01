import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Connect, type Plugin, type ProxyOptions } from 'vite';

const localTarget = 'http://127.0.0.1:8000';
const localPeers = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const guardLocalApi: Connect.NextHandleFunction = (request, response, next) => {
  const localRequest = request as typeof request & {
    headers: { host?: string; origin?: string; 'sec-fetch-site'?: string };
    socket: { remoteAddress?: string; encrypted?: boolean };
  };
  const { host, origin, 'sec-fetch-site': fetchSite } = localRequest.headers;
  const loopbackHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host ?? '');
  const protocol = localRequest.socket.encrypted ? 'https' : 'http';
  const sameOrigin = !origin || origin === `${protocol}://${host}`;
  const trustedSite = !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';

  if (loopbackHost && sameOrigin && trustedSite && localPeers.has(localRequest.socket.remoteAddress ?? '')) {
    next();
    return;
  }

  response.writeHead(403, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify({ detail: 'Local workspace access requires a same-origin localhost request.' }));
};

function localApiGuard(): Plugin {
  return {
    name: 'fraudbridge-local-api-guard',
    configureServer(server) {
      server.middlewares.use('/api', guardLocalApi);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api', guardLocalApi);
    },
  };
}

export default defineConfig(({ mode }) => {
  const { FB_API_TARGET } = loadEnv(mode, '.', 'FB_');
  const { FB_LOCAL_STAFF_KEY } = loadEnv(mode, '.local/fraudbridge', 'FB_LOCAL_');
  const target = FB_API_TARGET || localTarget;
  const localStaffKey = target === localTarget ? FB_LOCAL_STAFF_KEY : undefined;
  const proxy: Record<string, ProxyOptions> = {
    '^/api/': {
      target,
      changeOrigin: true,
      ...(localStaffKey && { headers: { 'X-Staff-Key': localStaffKey } }),
    },
  };

  return {
    plugins: [react(), ...(localStaffKey ? [localApiGuard()] : [])],
    server: {
      proxy,
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.local/**'] },
    },
    preview: { proxy },
  };
});
