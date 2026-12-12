import { resolve } from 'node:path';
import { createServer } from 'vite';
import { startApi } from '../apps/api/src/server.ts';

const api = await startApi();
try {
  const web = await createServer({
    root: 'apps/web',
    envDir: false,
    server: {
      host: '127.0.0.1', port: Number(process.env.FRONTIS_WEB_PORT ?? 5107), strictPort: true,
      fs: { allow: [resolve('apps/web'), resolve('node_modules')] },
      proxy: { '^/(health|ready)$': api.listeningOrigin, '/api/': api.listeningOrigin },
    },
  });
  await web.listen();
  web.printUrls();
} catch (error) {
  await api.close();
  throw error;
}
