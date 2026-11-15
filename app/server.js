// ShopEase - lightweight e-commerce server (zero external dependencies)
// Team: Aditya Satyanarayanan (RA2311003011659), Chirag Khodiyar (RA2311003011664)
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const products = require('./products.json');

const PORT = Number(process.env.PORT || 3000);
const APP_VERSION = process.env.APP_VERSION || 'dev';
const DEPLOY_COLOR = process.env.DEPLOY_COLOR || 'local';
const PUBLIC_DIR = path.join(__dirname, 'public');
const STARTED = Date.now();
const orders = [];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req, limit = 1e5) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > limit) { reject(new Error('Payload too large')); req.destroy(); }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function filterProducts({ q, category, sort }) {
  let list = products.slice();
  if (category && category !== 'All') list = list.filter(p => p.category === category);
  if (q) {
    const term = q.toLowerCase().trim();
    list = list.filter(p =>
      p.name.toLowerCase().includes(term) ||
      p.description.toLowerCase().includes(term) ||
      p.category.toLowerCase().includes(term));
  }
  if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  if (sort === 'rating') list.sort((a, b) => b.rating - a.rating);
  return list;
}

function checkout(payload) {
  const errors = [];
  const customer = payload && payload.customer;
  const items = payload && payload.items;
  if (!customer || !customer.name || !customer.email || !customer.address) errors.push('Name, email and address are required');
  if (customer && customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) errors.push('Invalid email address');
  if (!Array.isArray(items) || items.length === 0) errors.push('Cart is empty');
  if (errors.length) return { ok: false, errors };

  const lines = [];
  for (const item of items) {
    const product = products.find(p => p.id === item.id);
    const qty = Number(item.qty);
    if (!product) return { ok: false, errors: [`Unknown product: ${item.id}`] };
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) return { ok: false, errors: [`Invalid quantity for ${product.name}`] };
    if (qty > product.stock) return { ok: false, errors: [`Only ${product.stock} left of ${product.name}`] };
    lines.push({ id: product.id, name: product.name, qty, price: product.price, lineTotal: product.price * qty });
  }
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const shipping = subtotal >= 999 ? 0 : 49;
  const tax = Math.round(subtotal * 0.18);
  const order = {
    orderId: 'SE-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
    customer: { name: customer.name, email: customer.email },
    lines, subtotal, shipping, tax,
    total: subtotal + shipping + tax,
    placedAt: new Date().toISOString(),
    servedBy: DEPLOY_COLOR
  };
  orders.push(order);
  return { ok: true, order };
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: 'Forbidden' });
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA fallback
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) return sendJson(res, 404, { error: 'Not found' });
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(html);
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const { pathname, searchParams } = url;
  try {
    if (req.method === 'GET' && pathname === '/health') {
      return sendJson(res, 200, {
        status: 'UP', app: 'ShopEase', version: APP_VERSION, color: DEPLOY_COLOR,
        uptimeSeconds: Math.round((Date.now() - STARTED) / 1000), products: products.length
      });
    }
    if (req.method === 'GET' && pathname === '/api/info') {
      return sendJson(res, 200, { version: APP_VERSION, color: DEPLOY_COLOR, orders: orders.length });
    }
    if (req.method === 'GET' && pathname === '/api/categories') {
      return sendJson(res, 200, ['All', ...new Set(products.map(p => p.category))]);
    }
    if (req.method === 'GET' && pathname === '/api/products') {
      return sendJson(res, 200, filterProducts({
        q: searchParams.get('q'), category: searchParams.get('category'), sort: searchParams.get('sort')
      }));
    }
    const m = pathname.match(/^\/api\/products\/([\w-]+)$/);
    if (req.method === 'GET' && m) {
      const p = products.find(x => x.id === m[1]);
      return p ? sendJson(res, 200, p) : sendJson(res, 404, { error: 'Product not found' });
    }
    if (req.method === 'POST' && pathname === '/api/checkout') {
      let payload;
      try { payload = JSON.parse(await readBody(req) || '{}'); }
      catch { return sendJson(res, 400, { ok: false, errors: ['Invalid JSON'] }); }
      const result = checkout(payload);
      return sendJson(res, result.ok ? 201 : 400, result);
    }
    if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });
    if (req.method === 'GET') return serveStatic(req, res, pathname);
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { error: 'Internal server error' });
  }
}

function createServer() { return http.createServer(handler); }

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, () => console.log(`ShopEase ${APP_VERSION} (${DEPLOY_COLOR}) listening on :${PORT}`));
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { createServer, filterProducts, checkout };
