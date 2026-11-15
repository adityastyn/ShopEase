// ShopEase frontend
const state = { category: 'All', q: '', sort: '', products: [], cart: loadCart() };
const $ = sel => document.querySelector(sel);
const inr = n => '₹' + Number(n).toLocaleString('en-IN');

function loadCart() { try { return JSON.parse(localStorage.getItem('shopease-cart')) || {}; } catch { return {}; } }
function saveCart() { try { localStorage.setItem('shopease-cart', JSON.stringify(state.cart)); } catch {} updateCount(); }
function updateCount() { $('#cartCount').textContent = Object.values(state.cart).reduce((s, l) => s + l.qty, 0); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function loadCategories() {
  const cats = await (await fetch('/api/categories')).json();
  $('#categories').innerHTML = cats.map(c =>
    `<button class="chip ${c === state.category ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
}

async function loadProducts() {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.category !== 'All') params.set('category', state.category);
  if (state.sort) params.set('sort', state.sort);
  state.products = await (await fetch('/api/products?' + params)).json();
  renderProducts();
}

function renderProducts() {
  const list = state.products;
  $('#resultInfo').textContent = `${list.length} product${list.length === 1 ? '' : 's'}` +
    (state.q ? ` matching “${state.q}”` : '') + (state.category !== 'All' ? ` in ${state.category}` : '');
  if (!list.length) { $('#grid').innerHTML = '<div class="empty">No products found. Try another search.</div>'; return; }
  $('#grid').innerHTML = list.map(p => `
    <article class="card">
      <div class="thumb">${p.icon}</div>
      <div class="card-body">
        <span class="cat">${esc(p.category)}</span>
        <h3>${esc(p.name)}</h3>
        <p class="desc">${esc(p.description)}</p>
        <div class="row"><span class="price">${inr(p.price)}</span><span class="rating">★ ${p.rating}</span></div>
        <button class="btn" data-add="${p.id}">Add to cart</button>
      </div>
    </article>`).join('');
}

function addToCart(id) {
  const p = state.products.find(x => x.id === id);
  if (!p) return;
  const line = state.cart[id] || { id, name: p.name, price: p.price, icon: p.icon, stock: p.stock, qty: 0 };
  if (line.qty >= Math.min(10, p.stock)) return toast('Maximum quantity reached');
  line.qty++; state.cart[id] = line; saveCart(); toast(`Added ${p.name}`);
}

function totals() {
  const subtotal = Object.values(state.cart).reduce((s, l) => s + l.price * l.qty, 0);
  const shipping = subtotal === 0 || subtotal >= 999 ? 0 : 49;
  const tax = Math.round(subtotal * 0.18);
  return { subtotal, shipping, tax, total: subtotal + shipping + tax };
}

function openDrawer(view = 'cart') { $('#drawer').classList.add('open'); $('#overlay').classList.add('show'); render(view); }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#overlay').classList.remove('show'); }

function render(view) {
  const body = $('#drawerBody');
  const lines = Object.values(state.cart);
  if (view === 'cart') {
    $('#drawerTitle').textContent = 'Your Cart';
    if (!lines.length) { body.innerHTML = '<div class="empty">🛒<br>Your cart is empty.</div>'; return; }
    const t = totals();
    body.innerHTML = lines.map(l => `
      <div class="line">
        <span class="ic">${l.icon}</span>
        <div><div>${esc(l.name)}</div>
          <div class="qty"><button data-dec="${l.id}">−</button><span>${l.qty}</span><button data-inc="${l.id}">+</button>
          <button data-rm="${l.id}" title="Remove">🗑</button></div></div>
        <strong>${inr(l.price * l.qty)}</strong>
      </div>`).join('') + `
      <div class="totals">
        <div><span>Subtotal</span><span>${inr(t.subtotal)}</span></div>
        <div><span>Shipping</span><span>${t.shipping ? inr(t.shipping) : 'FREE'}</span></div>
        <div><span>GST (18%)</span><span>${inr(t.tax)}</span></div>
        <div class="grand"><span>Total</span><span>${inr(t.total)}</span></div>
      </div>
      <p><button class="btn" style="width:100%" data-view="checkout">Proceed to checkout</button></p>`;
  } else if (view === 'checkout') {
    $('#drawerTitle').textContent = 'Checkout';
    body.innerHTML = `
      <form class="checkout" id="checkoutForm">
        <input name="name" placeholder="Full name" required>
        <input name="email" type="email" placeholder="Email" required>
        <textarea name="address" rows="3" placeholder="Delivery address" required></textarea>
        <input name="card" placeholder="Card number (simulated — no real payment)" inputmode="numeric">
        <div id="formError" class="error"></div>
        <button class="btn" type="submit">Place order · ${inr(totals().total)}</button>
        <button class="btn secondary" type="button" data-view="cart">Back to cart</button>
      </form>`;
  }
}

async function placeOrder(form) {
  const fd = new FormData(form);
  const payload = {
    customer: { name: fd.get('name'), email: fd.get('email'), address: fd.get('address') },
    items: Object.values(state.cart).map(l => ({ id: l.id, qty: l.qty }))
  };
  const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
  try {
    const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (!data.ok) { $('#formError').textContent = data.errors.join('. '); btn.disabled = false; return; }
    state.cart = {}; saveCart();
    $('#drawerTitle').textContent = 'Order placed';
    $('#drawerBody').innerHTML = `<div class="success"><div class="big">✅</div>
      <h3>Thank you, ${esc(data.order.customer.name)}!</h3>
      <p>Order <strong>${data.order.orderId}</strong> · ${inr(data.order.total)}</p>
      <p class="muted">This is a simulated checkout. Served by the <b>${esc(data.order.servedBy)}</b> environment.</p>
      <button class="btn" id="continueBtn">Continue shopping</button></div>`;
  } catch { $('#formError').textContent = 'Network error, please try again.'; btn.disabled = false; }
}

async function loadDeployInfo() {
  try {
    const h = await (await fetch('/health')).json();
    const colors = { blue: '#3b82f6', green: '#22c55e' };
    $('#deployInfo').innerHTML = `<span class="dot" style="background:${colors[h.color] || '#aaa'}"></span>` +
      `env: ${esc(h.color)} · build: ${esc(h.version)} · status: ${esc(h.status)}`;
  } catch { $('#deployInfo').textContent = 'Deployment: unknown'; }
}

document.addEventListener('click', e => {
  const t = e.target;
  if (t.dataset.cat) { state.category = t.dataset.cat; document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === t)); loadProducts(); }
  if (t.dataset.add) addToCart(t.dataset.add);
  if (t.dataset.inc) { const l = state.cart[t.dataset.inc]; if (l.qty < Math.min(10, l.stock)) l.qty++; saveCart(); render('cart'); }
  if (t.dataset.dec) { const l = state.cart[t.dataset.dec]; l.qty--; if (l.qty <= 0) delete state.cart[l.id]; saveCart(); render('cart'); }
  if (t.dataset.rm) { delete state.cart[t.dataset.rm]; saveCart(); render('cart'); }
  if (t.dataset.view) render(t.dataset.view);
  if (t.id === 'continueBtn') closeDrawer();
});
document.addEventListener('submit', e => { if (e.target.id === 'checkoutForm') { e.preventDefault(); placeOrder(e.target); } });
$('#cartBtn').onclick = () => openDrawer('cart');
$('#closeDrawer').onclick = closeDrawer;
$('#overlay').onclick = closeDrawer;
let debounce;
$('#search').addEventListener('input', e => { clearTimeout(debounce); debounce = setTimeout(() => { state.q = e.target.value.trim(); loadProducts(); }, 250); });
$('#sort').onchange = e => { state.sort = e.target.value; loadProducts(); };

updateCount(); loadCategories(); loadProducts(); loadDeployInfo();
