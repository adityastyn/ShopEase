// ShopEase storefront
const state = { category: 'All', q: '', sort: '', products: [], all: [], cart: loadCart() };
const $ = sel => document.querySelector(sel);
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
const AISLES = {
  'All': { color: 'var(--all)', label: 'Everything' },
  'Electronics': { color: 'var(--electronics)', label: 'Electronics' },
  'Fashion': { color: 'var(--fashion)', label: 'Fashion' },
  'Home & Kitchen': { color: 'var(--home)', label: 'Home & Kitchen' },
  'Books': { color: 'var(--books)', label: 'Books' },
  'Sports': { color: 'var(--sports)', label: 'Sports' }
};
const FREE_DELIVERY = 999;
const colorOf = cat => (AISLES[cat] || AISLES.All).color;
const ICON = {
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.7 4.9 17.5 6 11.8l-4.3-4 5.8-.7z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

function loadCart() { try { return JSON.parse(localStorage.getItem('shopease-cart')) || {}; } catch { return {}; } }
function saveCart() {
  try { localStorage.setItem('shopease-cart', JSON.stringify(state.cart)); } catch {}
  const count = Object.values(state.cart).reduce((s, l) => s + l.qty, 0);
  const el = $('#cartCount');
  if (el.textContent !== String(count)) { el.textContent = count; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2000); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function findProduct(id) { return state.all.find(p => p.id === id); }

/* ---------- Aisles & featured ---------- */
async function init() {
  const [cats, all] = await Promise.all([fetch('/api/categories').then(r => r.json()), fetch('/api/products').then(r => r.json())]);
  state.all = all;
  $('#categories').innerHTML = cats.map(c =>
    `<button class="aisle" data-cat="${esc(c)}" style="--c:${colorOf(c)}" aria-pressed="${c === state.category}">${esc((AISLES[c] || { label: c }).label)}</button>`).join('');
  renderFeatured();
  await loadProducts();
}

function renderFeatured() {
  const pick = state.all.slice().sort((a, b) => b.rating - a.rating)[0];
  if (!pick) return;
  const box = $('#featured');
  box.style.setProperty('--tile', colorOf(pick.category));
  box.innerHTML = `
    <span class="featured-tag">Today's pick, rated ${pick.rating}</span>
    <div class="featured-emoji" aria-hidden="true">${pick.icon}</div>
    <div class="featured-info">
      <div><h3>${esc(pick.name)}</h3><p>${esc(pick.description)}</p></div>
      <span class="featured-price">${inr(pick.price)}</span>
    </div>
    <button class="btn" data-add="${pick.id}">Add to cart</button>`;
}

/* ---------- Catalogue ---------- */
async function loadProducts() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category !== 'All') params.set('category', state.category);
  if (state.sort) params.set('sort', state.sort);
  state.products = await (await fetch('/api/products?' + params)).json();
  renderProducts();
}

function addControl(p) {
  const line = state.cart[p.id];
  if (!line) return `<button class="add-btn" data-add="${p.id}" aria-label="Add ${esc(p.name)} to cart">${ICON.plus}</button>`;
  return `<div class="qty" role="group" aria-label="${esc(p.name)} quantity">
    <button data-dec="${p.id}" aria-label="Remove one">−</button><span>${line.qty}</span><button data-inc="${p.id}" aria-label="Add one">+</button>
  </div>`;
}

function card(p) {
  return `<article class="card" style="--tile:${colorOf(p.category)}">
    <div class="tile">
      <span class="tile-emoji" aria-hidden="true">${p.icon}</span>
      <span class="tile-rating" aria-label="Rated ${p.rating} out of 5">${ICON.star}${p.rating}</span>
      ${p.stock <= 12 ? `<span class="tile-stock">Only ${p.stock} left</span>` : ''}
      <div class="tile-add" data-ctl="${p.id}">${addControl(p)}</div>
    </div>
    <div class="card-info">
      <h4>${esc(p.name)}</h4>
      <p>${esc(p.description)}</p>
      <span class="price">${inr(p.price)}</span>
    </div>
  </article>`;
}

function renderProducts() {
  const list = state.products;
  const grouped = state.category === 'All' && !state.q && !state.sort;
  if (grouped) {
    $('#resultInfo').innerHTML = `Shop by aisle<small>${list.length} products</small>`;
    const cats = [...new Set(list.map(p => p.category))];
    $('#grid').innerHTML = cats.map(c => {
      const items = list.filter(p => p.category === c);
      return `<section class="shelf" style="--c:${colorOf(c)}">
        <div class="shelf-head"><h3>${esc(c)}</h3><button class="link-btn" data-cat="${esc(c)}">See all ${items.length}</button></div>
        <div class="grid">${items.map(card).join('')}</div>
      </section>`;
    }).join('');
    return;
  }
  const title = state.q ? `Results for “${esc(state.q)}”` : (state.category === 'All' ? 'All products' : esc(state.category));
  $('#resultInfo').innerHTML = `${title}<small>${list.length} item${list.length === 1 ? '' : 's'}</small>`;
  $('#grid').innerHTML = list.length
    ? `<div class="grid" style="padding-top:var(--s3)">${list.map(card).join('')}</div>`
    : `<div class="empty"><strong>Nothing matches “${esc(state.q)}”</strong>Try a shorter word, or browse an aisle above.</div>`;
}

function refreshControls(id) {
  const p = findProduct(id);
  document.querySelectorAll(`[data-ctl="${id}"]`).forEach(el => { el.innerHTML = addControl(p); });
}

function setCategory(cat) {
  state.category = cat;
  document.querySelectorAll('.aisle').forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
  loadProducts();
  $('#catalogue').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Cart ---------- */
function changeQty(id, delta) {
  const p = findProduct(id);
  if (!p) return;
  const max = Math.min(10, p.stock);
  const line = state.cart[id] || { id, name: p.name, price: p.price, icon: p.icon, category: p.category, qty: 0 };
  const next = line.qty + delta;
  if (next > max) return toast(`You can add up to ${max} of this item`);
  if (next <= 0) delete state.cart[id]; else { line.qty = next; state.cart[id] = line; }
  saveCart(); refreshControls(id);
  if (delta > 0 && next === 1) toast(`Added ${p.name}`);
  if ($('#drawer').classList.contains('open') && $('#drawerTitle').textContent === 'Your cart') render('cart');
}

function totals() {
  const subtotal = Object.values(state.cart).reduce((s, l) => s + l.price * l.qty, 0);
  const shipping = subtotal === 0 || subtotal >= FREE_DELIVERY ? 0 : 49;
  const tax = Math.round(subtotal * 0.18);
  return { subtotal, shipping, tax, total: subtotal + shipping + tax };
}

function totalsHtml(t) {
  return `<div class="totals">
    <div><span>Subtotal</span><span>${inr(t.subtotal)}</span></div>
    <div><span>Delivery</span>${t.shipping ? `<span>${inr(t.shipping)}</span>` : '<span class="free">Free</span>'}</div>
    <div><span>GST (18%)</span><span>${inr(t.tax)}</span></div>
    <div class="grand"><span>Total</span><span>${inr(t.total)}</span></div>
  </div>`;
}

function openDrawer(view = 'cart') {
  $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false');
  $('#overlay').classList.add('show'); render(view); $('#closeDrawer').focus();
}
function closeDrawer() {
  $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true');
  $('#overlay').classList.remove('show');
}

function render(view) {
  const body = $('#drawerBody'), foot = $('#drawerFoot');
  const lines = Object.values(state.cart);
  const t = totals();
  if (view === 'cart') {
    $('#drawerTitle').textContent = 'Your cart';
    if (!lines.length) {
      body.innerHTML = '<div class="empty-cart"><span class="logo-mark" aria-hidden="true"><i></i><i></i><i></i></span><strong>Your cart is empty</strong>Tap the + on any product to add it here.</div>';
      foot.innerHTML = '<button class="btn btn-ghost btn-block" data-close>Keep shopping</button>';
      return;
    }
    body.innerHTML = lines.map(l => `
      <div class="line">
        <span class="line-tile" style="--tile:${colorOf(l.category)}" aria-hidden="true">${l.icon}</span>
        <div>
          <div class="line-name">${esc(l.name)}</div>
          <div class="line-unit">${inr(l.price)} each</div>
          <div class="line-actions">
            <div class="stepper" role="group" aria-label="Quantity for ${esc(l.name)}">
              <button data-dec="${l.id}" aria-label="Remove one">−</button><span>${l.qty}</span><button data-inc="${l.id}" aria-label="Add one">+</button>
            </div>
            <button class="remove" data-rm="${l.id}">Remove</button>
          </div>
        </div>
        <div class="line-total">${inr(l.price * l.qty)}</div>
      </div>`).join('');
    const pct = Math.min(100, Math.round(t.subtotal / FREE_DELIVERY * 100));
    const progress = `<div class="progress"><p>${t.subtotal >= FREE_DELIVERY ? 'You get free delivery' : `Add ${inr(FREE_DELIVERY - t.subtotal)} more for free delivery`}</p><div class="bar"><i style="width:${pct}%"></i></div></div>`;
    foot.innerHTML = progress + totalsHtml(t) + '<button class="btn btn-block" data-view="checkout">Go to checkout</button>';
  } else if (view === 'checkout') {
    $('#drawerTitle').textContent = 'Checkout';
    body.innerHTML = `
      <form class="checkout" id="checkoutForm" novalidate>
        <label class="field"><span>Full name</span><input name="name" autocomplete="name" required></label>
        <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="field"><span>Delivery address</span><textarea name="address" rows="3" autocomplete="street-address" required></textarea></label>
        <label class="field"><span>Card number</span><input name="card" inputmode="numeric" placeholder="4242 4242 4242 4242"><small>Demo store: no payment is taken.</small></label>
        <p id="formError" class="error" role="alert"></p>
      </form>`;
    foot.innerHTML = totalsHtml(t) + `
      <div style="display:grid;gap:var(--s2)">
        <button class="btn btn-block" type="submit" form="checkoutForm">Place order for ${inr(t.total)}</button>
        <button class="btn btn-ghost btn-block" data-view="cart">Back to cart</button>
      </div>`;
  }
}

async function placeOrder(form) {
  const fd = new FormData(form);
  const payload = {
    customer: { name: fd.get('name'), email: fd.get('email'), address: fd.get('address') },
    items: Object.values(state.cart).map(l => ({ id: l.id, qty: l.qty }))
  };
  const btn = document.querySelector('button[form=checkoutForm]'); btn.disabled = true;
  try {
    const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (!data.ok) { $('#formError').textContent = data.errors.join('. ') + '.'; btn.disabled = false; return; }
    const ids = Object.keys(state.cart);
    state.cart = {}; saveCart(); ids.forEach(refreshControls);
    $('#drawerTitle').textContent = 'Order placed';
    $('#drawerBody').innerHTML = `<div class="done">
      <div class="done-mark">${ICON.check}</div>
      <h3>Thanks, ${esc(data.order.customer.name.split(' ')[0])}!</h3>
      <p>Your order of ${inr(data.order.total)} is confirmed.</p>
      <div class="order-id">${data.order.orderId}</div>
      <p>We'd email the receipt to ${esc(data.order.customer.email)}.</p>
    </div>`;
    $('#drawerFoot').innerHTML = '<button class="btn btn-block" data-close>Keep shopping</button>';
  } catch { $('#formError').textContent = 'Could not reach the store. Check your connection and place the order again.'; btn.disabled = false; }
}

async function loadDeployInfo() {
  try {
    const h = await (await fetch('/health')).json();
    const colors = { blue: '#8FB3FF', green: '#A8D5A2' };
    $('#deployInfo').innerHTML =
      `<span class="pill"><span class="dot" style="background:${colors[h.color] || '#C9B8FF'}"></span>Live on ${esc(h.color)}</span>` +
      `<span class="pill">${esc(h.version)}</span>` +
      `<span class="pill">Health ${esc(h.status)}</span>`;
  } catch { $('#deployInfo').innerHTML = '<span class="pill">Health unknown</span>'; }
}

/* ---------- Events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.cat) setCategory(t.dataset.cat);
  if (t.dataset.add) changeQty(t.dataset.add, 1);
  if (t.dataset.inc) changeQty(t.dataset.inc, 1);
  if (t.dataset.dec) changeQty(t.dataset.dec, -1);
  if (t.dataset.rm) { const id = t.dataset.rm; delete state.cart[id]; saveCart(); refreshControls(id); render('cart'); }
  if (t.dataset.view) render(t.dataset.view);
  if ('close' in t.dataset) closeDrawer();
});
document.addEventListener('submit', e => { if (e.target.id === 'checkoutForm') { e.preventDefault(); placeOrder(e.target); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#drawer').classList.contains('open')) closeDrawer();
  if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); $('#search').focus(); }
});
$('#cartBtn').onclick = () => openDrawer('cart');
$('#closeDrawer').onclick = closeDrawer;
$('#overlay').onclick = closeDrawer;
let debounce;
$('#search').addEventListener('input', e => { clearTimeout(debounce); debounce = setTimeout(() => { state.q = e.target.value.trim(); loadProducts(); }, 250); });
$('#sort').onchange = e => { state.sort = e.target.value; loadProducts(); };

saveCart(); init(); loadDeployInfo();
