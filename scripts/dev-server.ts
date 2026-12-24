/** Runs the same API code inside `npm run dev`, so one command starts everything. */
import type { IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { loadEnv, type Plugin } from 'vite';

const ROUTES: Record<string, [file: string, name: string]> = {
  'GET /api/access': ['/api/access.ts', 'GET'],
  'POST /api/access': ['/api/access.ts', 'POST'],
  'DELETE /api/access': ['/api/access.ts', 'DELETE'],
  'POST /api/analyze': ['/api/analyze.ts', 'POST'],
  'POST /api/chat': ['/api/chat.ts', 'POST'],
  'POST /api/report': ['/api/report.ts', 'POST'],
  'POST /api/alternatives': ['/api/alternatives.ts', 'POST'],
  'POST /api/voice-token': ['/api/voice-token.ts', 'POST'],
  'GET /local/calls': ['/local/calls.ts', 'callsEnabled'],
  'POST /local/calls': ['/local/calls.ts', 'startCall'],
  'GET /local/call-status': ['/local/calls.ts', 'callStatus'],
};

function toRequest(req: IncomingMessage): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
  headers.delete('x-real-ip');
  headers.delete('x-forwarded-for');
  headers.delete('x-forwarded-host');
  const hasBody = req.method === 'POST';
  return new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers,
    ...(hasBody && { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' }),
  } as RequestInit);
}

export function devServer(): Plugin {
  return {
    name: 'musef-dev-server',
    apply: 'serve',
    configureServer(server) {
      // Goes into the server process only. Vite never sees these as browser variables.
      const env = loadEnv(server.config.mode, server.config.root, '');
      for (const [key, value] of Object.entries(env)) process.env[key] ??= value;
      process.env.MUSEF_LOCAL = '1';

      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        if (!path.startsWith('/api/') && !['/local/calls', '/local/call-status'].includes(path)) return next();
        const match = ROUTES[`${req.method} ${path}`];
        if (!match) {
          res.statusCode = 404;
          return res.end();
        }
        try {
          const module = await server.ssrLoadModule(match[0]);
          const response: Response = await module[match[1]](toRequest(req));
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
