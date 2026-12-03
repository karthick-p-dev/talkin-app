const http = require('http');
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const target = new URL(process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8080');
const port = Number(process.env.PORT || 8081);
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml', '.map': 'application/json',
};

function proxy(req, res) {
  const up = http.request(
    { hostname: target.hostname, port: target.port || 80, path: req.url, method: req.method,
      headers: { ...req.headers, host: target.host } },
    (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); },
  );
  up.on('error', () => { res.writeHead(502); res.end('Backend unreachable'); });
  req.pipe(up);
}

function serveFile(req, res) {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(dist, path.normalize(rel));
  if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ not found. Run: npm run web:build');
  process.exit(1);
}
http.createServer((req, res) => (req.url.startsWith('/api') ? proxy(req, res) : serveFile(req, res)))
  .listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port} (api -> ${target.origin})`));
