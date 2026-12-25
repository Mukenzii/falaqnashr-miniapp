import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

const STORAGE_HOST = /^\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.r2\.cloudflarestorage\.com)(\/.*)$/;

/**
 * Local stand-in for the server's `/r2/<host>/<path>` content proxy: forwards
 * signed download links to the storage host, and nowhere else.
 */
async function forward(req: IncomingMessage, res: ServerResponse) {
  const match = STORAGE_HOST.exec(req.url ?? '');
  if (!match || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.statusCode = 400;
    res.end();
    return;
  }
  const upstream = await fetch(`https://${match[1]}${match[2]}`, {
    method: req.method,
    headers: req.headers.range ? { range: req.headers.range } : {},
  });
  res.statusCode = upstream.status;
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const value = upstream.headers.get(name);
    if (value) res.setHeader(name, value);
  }
  if (!upstream.body) res.end();
  else Readable.fromWeb(upstream.body as never).pipe(res);
}

const contentProxy = (): Plugin => {
  const handler = (req: IncomingMessage, res: ServerResponse) =>
    void forward(req, res).catch(() => {
      res.statusCode = 502;
      res.end();
    });
  return {
    name: 'content-proxy',
    configureServer: (server) => void server.middlewares.use('/r2', handler),
    configurePreviewServer: (server) => void server.middlewares.use('/r2', handler),
  };
};

// `base: './'` lets the built app be served from any folder (e.g. /miniapp/).
export default defineConfig({
  base: './',
  plugins: [react(), contentProxy()],
});
