'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createServer, filterProducts, checkout } = require('../server');

let server, base;
test.before(async () => {
  server = createServer();
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('health endpoint reports UP', async () => {
  const res = await fetch(`${base}/health`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.status, 'UP');
});

test('lists all products', async () => {
  const list = await (await fetch(`${base}/api/products`)).json();
  assert.ok(list.length >= 10);
});

test('search filters by keyword', () => {
  const list = filterProducts({ q: 'keyboard' });
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].id, 'p104');
});

test('category filter returns only that category', () => {
  const list = filterProducts({ category: 'Books' });
  assert.ok(list.length > 0 && list.every(p => p.category === 'Books'));
});

test('sort by price ascending', () => {
  const list = filterProducts({ sort: 'price-asc' });
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].price <= list[i].price);
});

test('categories endpoint starts with All', async () => {
  const cats = await (await fetch(`${base}/api/categories`)).json();
  assert.strictEqual(cats[0], 'All');
});

test('unknown product returns 404', async () => {
  const res = await fetch(`${base}/api/products/nope`);
  assert.strictEqual(res.status, 404);
});

test('checkout computes totals', async () => {
  const res = await fetch(`${base}/api/checkout`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer: { name: 'Test', email: 'test@example.com', address: 'Chennai' },
      items: [{ id: 'p203', qty: 2 }]
    })
  });
  assert.strictEqual(res.status, 201);
  const { order } = await res.json();
  assert.strictEqual(order.subtotal, 1398);
  assert.strictEqual(order.shipping, 0);
  assert.strictEqual(order.tax, Math.round(1398 * 0.18));
  assert.strictEqual(order.total, 1398 + order.tax);
  assert.match(order.orderId, /^SE-/);
});

test('checkout rejects empty cart and bad email', () => {
  const r = checkout({ customer: { name: 'A', email: 'bad', address: 'x' }, items: [] });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.errors.length, 2);
});

test('checkout rejects quantity above stock', () => {
  const r = checkout({ customer: { name: 'A', email: 'a@b.co', address: 'x' }, items: [{ id: 'p502', qty: 11 }] });
  assert.strictEqual(r.ok, false);
});
