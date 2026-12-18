import { createServer } from 'node:http';
import { createReadStream, mkdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ApiError } from './validate.mjs';
import { createStore } from './store.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.glb':'model/gltf-binary', '.gltf':'model/gltf+json', '.wasm':'application/wasm',
  '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp',
  '.svg':'image/svg+xml', '.ico':'image/x-icon', '.woff':'font/woff', '.woff2':'font/woff2',
  '.txt':'text/plain; charset=utf-8', '.zip':'application/zip',
};

function staticFile(req, res, dist) {
  if (!['GET','HEAD'].includes(req.method)) throw new ApiError(405, 'Method not allowed.');
  let path;
  try { path = decodeURIComponent(req.url.split('?')[0]); }
  catch { throw new ApiError(400,'Invalid path.'); }
  if (!path.startsWith('/') || /[\\\0]/.test(path) || path.split('/').some(p=>p.startsWith('.')))
    throw new ApiError(404, 'File unavailable.');
  let file, stat;
  try {
    file = realpathSync(join(dist, path === '/' ? 'index.html' : path));
    if (!file.startsWith(realpathSync(dist) + sep)) throw Error();
    stat = statSync(file);
    if (!stat.isFile()) throw Error();
  } catch { throw new ApiError(404, 'File unavailable. Build the app first.'); }
  res.writeHead(200, {
    'Content-Type':types[extname(file)] || 'application/octet-stream',
    'Content-Length':stat.size,
    'Cache-Control':'no-cache',
    'Content-Security-Policy':"frame-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: https: http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
  });
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

async function readBody(req, limit) {
  if (req.headers['content-type']?.split(';')[0].toLowerCase().trim() !== 'application/json')
    throw new ApiError(415,'Expected a JSON request.');
  const checkSize = (n) => {
    if (n > limit) throw new ApiError(413,'Request exceeds the upload limit. Use a smaller project.');
  };
  checkSize(Number(req.headers['content-length']));
  const buffers = [];
  let length = 0;
  for await (const chunk of req) {
    checkSize(length += chunk.length);
    buffers.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(buffers).toString('utf8')); }
  catch { throw new ApiError(400,'Could not parse JSON.'); }
}

// Bound password hashing and write traffic before doing any expensive work.
function rateLimiter() {
  const buckets = new Map();
  return (key, limit) => {
    const now = Date.now();
    if (buckets.size > 4096) {
      for (const [k,v] of buckets) if (v.until <= now) buckets.delete(k);
      if (buckets.size > 4096 && !buckets.has(key)) throw new ApiError(429,'Server busy. Please retry in a minute.');
    }
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) {
      bucket = {count:0,until:now+60_000};
      buckets.set(key,bucket);
    }
    if (++bucket.count > limit) throw new ApiError(429,'Too many requests. Please retry in a minute.');
  };
}

export function createLabServer({
  database = process.env.DATABASE_PATH || join(root,'data','robosim.sqlite'),
  dist = join(root,'dist'),
  origin = process.env.PUBLIC_ORIGIN,
} = {}) {
  const publicOrigin = origin ? new URL(origin).origin : null;
  if (database !== ':memory:') mkdirSync(dirname(resolve(database)), {recursive:true,mode:0o700});
  const store = createStore(database, {secure:publicOrigin?.startsWith('https:')});
  const limit = rateLimiter();
  let activeHashes = 0;
  const server = createServer({requestTimeout:30_000,headersTimeout:15_000},async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    const send = (status,data) => {
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(data));
    };
    try {
      const path = req.url.split('?')[0];
      if (!path.startsWith('/api/')) return staticFile(req,res,dist);
      const host = req.headers.host;
      const from = req.headers.origin;
      const allowed = publicOrigin ? [publicOrigin] : ['http://'+host,'https://'+host];
      if (!host || (from && !allowed.includes(from)) || req.headers['sec-fetch-site']==='cross-site')
        throw new ApiError(403,'Use the same RoboSim origin.');
      if (path === '/api/health' && req.method === 'GET') return send(200,{ok:true});
      const write = req.method !== 'GET';
      // A cross-origin form cannot set this header and no CORS preflight is granted.
      if (write && req.headers['x-robosim'] !== '1') throw new ApiError(403,'Invalid request.');
      const auth = path.startsWith('/api/auth/');
      const hash = auth && path !== '/api/auth/logout';
      const client = req.socket.remoteAddress;
      limit(client+':all', 600);
      if (write) limit(client+':write', 100);
      if (hash) limit(client+':auth', 30);
      const body = write ? await readBody(req,auth ? 2048 : 8 * 1024 * 1024 + 1024) : undefined;
      if (hash && activeHashes >= 4) throw new ApiError(429,'Sign-in is busy. Please retry in a moment.');
      if (hash) activeHashes++;
      try {
        const result = await store.handle(req,res,path,body);
        send(200,result);
      } finally {
        if (hash) activeHashes--;
      }
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (error instanceof ApiError) send(error.status,{error:error.message});
      else {
        // Never include tokens, submitted code, project content or password values.
        console.error('RoboSim request failed', error.code ?? error.name);
        send(500,{error:'Could not complete the request.'});
      }
    }
  });
  server.once('close',()=>store.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const host = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT || 3030);
  const server = createLabServer();
  server.listen(port,host,()=>console.log('RoboSim listening on',host,port));
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>server.close());
}
