#!/usr/bin/env node
// 静态站点审计：自带静态服务器（模拟 GitHub Pages，无后端 API），
// 记录每个页面的请求清单、传输体积、控制台报错，并输出整页截图。
// 用法：node scripts/audit.mjs --out .preview/audit/baseline [--mobile]
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outArg = args.indexOf('--out');
const OUT = path.resolve(ROOT, outArg >= 0 ? args[outArg + 1] : '.preview/audit/run');
const MOBILE = args.includes('--mobile');
// --host <域名>：用 host-resolver-rules 把域名指到本地静态服务器，模拟线上（无本地 API）的访问路径
const hostArg = args.indexOf('--host');
const HOST = hostArg >= 0 ? args[hostArg + 1] : '127.0.0.1';
const PAGES = ['index.html', 'works.html', 'experience.html', 'about.html'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

function startServer() {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      const data = await fsp.readFile(file);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function findChromium() {
  const cache = path.join(process.env.HOME || '', 'Library/Caches/ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  for (const dir of fs.readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
    const base = path.join(cache, dir, 'chrome-mac-arm64');
    if (!fs.existsSync(base)) continue;
    for (const app of fs.readdirSync(base)) {
      const bin = path.join(base, app, 'Contents/MacOS', app.replace(/\.app$/, ''));
      if (fs.existsSync(bin)) return bin;
    }
  }
  return undefined;
}

async function auditPage(browser, baseUrl, page) {
  const context = await browser.newContext({
    viewport: MOBILE ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const p = await context.newPage();
  const requests = [];
  const consoleErrors = [];
  const pageErrors = [];

  p.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      consoleErrors.push({ type: msg.type(), text: msg.text().slice(0, 300) });
    }
  });
  p.on('pageerror', (err) => pageErrors.push(String(err).slice(0, 300)));
  p.on('response', async (response) => {
    const url = response.url();
    let bytes = 0;
    try {
      const body = await response.body();
      bytes = body.length;
    } catch {
      bytes = Number(response.headers()['content-length'] || 0);
    }
    requests.push({
      url: url.replace(baseUrl, ''),
      status: response.status(),
      type: response.request().resourceType(),
      bytes,
    });
  });

  const t0 = Date.now();
  await p.goto(`${baseUrl}/${page}`, { waitUntil: 'load', timeout: 60000 });
  const loadMs = Date.now() - t0;
  await p.waitForTimeout(2500);

  const shot = path.join(OUT, `${page.replace('.html', '')}${MOBILE ? '.mobile' : ''}.png`);
  await p.screenshot({ path: shot, fullPage: true, animations: 'disabled' });

  const metrics = await p.evaluate(() => ({
    domContentLoaded: Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd || 0),
    loadEvent: Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd || 0),
    brokenImages: Array.from(document.images)
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.currentSrc || img.src),
    imageCount: document.images.length,
  }));

  await context.close();

  const byType = {};
  for (const r of requests) {
    byType[r.type] = (byType[r.type] || 0) + r.bytes;
  }
  const external = [...new Set(requests.map((r) => r.url).filter((u) => /^https?:\/\//.test(u)).map((u) => new URL(u).host))];
  const failed = requests.filter((r) => r.status >= 400);

  return {
    page,
    loadMs,
    metrics,
    requests: requests.sort((a, b) => b.bytes - a.bytes),
    totalBytes: requests.reduce((s, r) => s + r.bytes, 0),
    byType,
    externalHosts: external,
    failed,
    consoleErrors,
    pageErrors,
    screenshot: path.relative(ROOT, shot),
  };
}

const { server, port } = await startServer();
const baseUrl = `http://${HOST}:${port}`;
await fsp.mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: HOST === '127.0.0.1' ? [] : ['--no-proxy-server', `--host-resolver-rules=MAP ${HOST} 127.0.0.1`],
});
const results = [];
try {
  for (const page of PAGES) {
    results.push(await auditPage(browser, baseUrl, page));
  }
} finally {
  await browser.close();
  server.close();
}

const report = { label: path.basename(OUT), mobile: MOBILE, generatedAt: new Date().toISOString(), results };
await fsp.writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));

for (const r of results) {
  const mb = (r.totalBytes / 1048576).toFixed(2);
  console.log(
    `${r.page.padEnd(16)} ${String(r.loadMs).padStart(6)}ms  ${mb.padStart(6)} MB  req=${String(r.requests.length).padStart(3)}  404=${r.failed.length}  consoleErr=${r.consoleErrors.length}  pageErr=${r.pageErrors.length}  brokenImg=${r.metrics.brokenImages.length}`,
  );
  console.log(`   external: ${r.externalHosts.join(', ') || '(none)'}`);
  for (const f of r.failed) console.log(`   FAILED ${f.status} ${f.url}`);
  for (const c of r.consoleErrors.slice(0, 5)) console.log(`   CONSOLE ${c.type}: ${c.text}`);
}
