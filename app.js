const $ = id => document.getElementById(id);
const load = (k, d) => JSON.parse(localStorage.getItem(k)) ?? d;
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let S = { gst:'yes', discount:'yes', customer:'yes', pay:'yes', extra:'', type:'', setup:false, name:'My Shop', address:'', phone:'', gstin:'', currency:'₹', tax:18, prefix:'INV-', footer:'Thank you, visit again!', color:'#0b6e69', paper:'a4', ...load('settings', {}) };
let products = load('products', []), bills = load('bills', []), cart = [], shop = null;
const money = n => esc(S.currency) + n.toFixed(2);
const r2 = n => Math.round(n * 100) / 100;
const billNo = () => S.prefix + String(bills.length + 1).padStart(4, '0');
function totals() {
  const sub = r2(cart.reduce((a, i) => a + r2(i.qty * i.price), 0));
  const disc = Math.min(Math.max(S.discount === 'yes' ? +$('disc').value || 0 : 0, 0), sub);
  const tax = r2((sub - disc) * (S.gst === 'yes' ? +S.tax || 0 : 0) / 100);
  return { sub, disc, tax, total: r2(sub - disc + tax) };
}
function render() {
  document.documentElement.style.setProperty('--c', S.color);
  document.body.className = S.paper;
  $('brand').textContent = S.name;
  $('head').innerHTML = `<h2>${esc(S.name)}</h2><p>${esc(S.address)} ${esc(S.phone)}<br>${S.gst === 'yes' && S.gstin ? 'GSTIN: ' + esc(S.gstin) : ''}</p><p>${esc(billNo())} | ${new Date().toLocaleDateString('en-IN')}<br>${S.customer === 'yes' ? esc($('cust').value) + ' ' + esc($('phone').value) : ''}${S.pay === 'yes' ? '<br>Paid by ' + $('mode').value : ''}</p>`;
  const picked = $('pick').value;
  $('pick').innerHTML = products.length ? products.map((p, i) => `<option value="${i}">${esc(p.name)} (${money(p.price)})</option>`).join('') : '<option value="">Add products in the Products tab first</option>';
  if (products[picked]) $('pick').value = picked;
  $('lines').innerHTML = cart.map((i, n) => `<tr><td>${esc(i.name)}${i.note ? '<br><small>' + esc(S.extra) + ': ' + esc(i.note) + '</small>' : ''}</td><td>${i.qty}</td><td>${money(i.price)}</td><td>${money(r2(i.qty * i.price))}</td><td class="noprint"><button data-line="${n}">Remove</button></td></tr>`).join('');
  const t = totals(), half = r2(t.tax / 2);
  $('totals').innerHTML = `Subtotal ${money(t.sub)}<br>` + (t.disc ? `Discount ${money(t.disc)}<br>` : '') + (t.tax ? `CGST ${money(half)}<br>SGST ${money(r2(t.tax - half))}<br>` : '') + `<h3>Total ${money(t.total)}</h3>`;
  $('foot').textContent = S.footer;
  $('cust').parentElement.hidden = S.customer !== 'yes';
  $('discbox').hidden = S.discount !== 'yes';
  $('mode').hidden = S.pay !== 'yes';
  $('note').hidden = !S.extra; $('note').placeholder = S.extra;
  $('plist').innerHTML = products.map((p, i) => `<tr><td>${esc(p.name)}</td><td>${money(p.price)}</td><td><button data-prod="${i}">Delete</button></td></tr>`).join('');
  $('hlist').innerHTML = [...bills].sort((a, b) => b.id.localeCompare(a.id)).map(b => `<tr><td>${esc(b.no)}</td><td>${esc(b.date)}</td><td>${esc(b.cust)}</td><td>${money(b.total)}</td></tr>`).join('') || '<tr><td>No bills yet. Save one from New bill.</td></tr>';
}
const fail = e => { $('status').textContent = 'Cloud error: ' + e.message; };
function saveAll(bill) {
  store('settings', S); store('products', products); store('bills', bills);
  if (shop) {
    shop.set({ settings: S, products }).catch(fail);
    if (bill) shop.collection('bills').doc(bill.id).set(bill).catch(fail);
  }
  render();
}
function parseConfig(text) {
  const c = {};
  for (const m of text.matchAll(/(\w+)\s*["']?\s*:\s*["']([^"']+)["']/g)) c[m[1]] = m[2];
  if (!c.apiKey || !c.projectId) throw new Error('config needs apiKey and projectId');
  return c;
}
async function connect() {
  try {
    shop = null;
    const cfg = parseConfig($('config').value);
    if (firebase.apps.length) await firebase.app().delete();
    firebase.initializeApp(cfg);
    const auth = firebase.auth();
    const user = $('pass').value
      ? (await auth.signInWithEmailAndPassword($('email').value, $('pass').value)).user
      : await new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(u); }); });
    if (!user) throw new Error('enter email and password');
    store('config', $('config').value);
    const ref = firebase.firestore().collection('shops').doc(user.uid);
    $('status').textContent = 'Connecting to cloud…';
    const doc = await ref.get();
    // A new computer takes the cloud shop details; a set-up one keeps its own.
    if (doc.exists && !localStorage.getItem('settings') && !products.length) ({ settings: S, products } = doc.data());
    const cloud = (await ref.collection('bills').get()).docs.map(d => d.data());
    bills = [...new Map([...cloud, ...bills].map(b => [b.id, b])).values()];
    shop = ref;
    bills.forEach(b => ref.collection('bills').doc(b.id).set(b).catch(fail));
    saveAll(); fillSettings(); $('pass').value = '';
    $('status').textContent = 'Cloud backup on';
  } catch (e) { fail(e); }
}
const show = tab => {
  document.querySelectorAll('section').forEach(s => s.classList.toggle('on', s.id === tab));
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
};
const fillSettings = () => document.querySelectorAll('[data-s]').forEach(el => el.value = S[el.dataset.s]);
document.addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.tab) show(d.tab);
  if (d.line) { cart.splice(+d.line, 1); render(); }
  if (d.prod) { products.splice(+d.prod, 1); saveAll(); }
});
document.querySelectorAll('[data-s]').forEach(el => el.onchange = () => { S[el.dataset.s] = el.value; saveAll(); });
$('addp').onclick = () => {
  const name = $('pname').value.trim(), price = +$('price').value;
  if (!name || !(price > 0)) return;
  products.push({ name, price }); $('pname').value = $('price').value = ''; saveAll();
};
$('add').onclick = () => {
  const p = products[$('pick').value], qty = +$('qty').value;
  if (p && qty > 0) { cart.push({ ...p, qty, note: S.extra ? $('note').value.trim() : '' }); $('note').value = ''; render(); }
};
['disc', 'cust', 'phone', 'mode'].forEach(id => $(id).oninput = render);
const reset = () => { cart = []; $('cust').value = $('phone').value = ''; $('disc').value = 0; render(); };
$('clear').onclick = reset;
$('save').onclick = () => {
  if (!cart.length) return;
  render();
  const bill = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), no: billNo(), date: new Date().toLocaleDateString('en-IN'), cust: S.customer === 'yes' ? $('cust').value : '', mode: S.pay === 'yes' ? $('mode').value : '', items: cart, ...totals() };
  window.print();
  bills.push(bill); saveAll(bill); reset();
};
$('login').onclick = connect;
$('help').onclick = () => window.open('index.html');
$('config').value = load('config', '');
fillSettings(); show('bill'); render();
if ($('config').value) connect();

// First-run setup: each business type pre-fills sensible options.
const TYPES = { '🛒 Grocery': [5, ''], '🍽️ Restaurant': [5, 'Cooking note'], '👕 Clothing': [5, 'Size'], '💊 Pharmacy': [5, 'Batch / expiry'], '💇 Salon': [5, 'Staff'], '📱 Electronics': [18, 'Serial / IMEI'], '🏪 Other': [18, ''] };
let step = 0;
const field = k => document.querySelector(`[data-w="${k}"]`);
const drawTypes = () => $('types').innerHTML = Object.keys(TYPES).map(t => `<button data-type="${t}" class="${t === S.type ? 'on' : ''}">${t}</button>`).join('');
function showStep() {
  document.querySelectorAll('.step').forEach((s, i) => s.hidden = i !== step);
  $('back').hidden = step === 0;
  $('next').textContent = step === 3 ? 'Finish and add products' : 'Next';
}
function openWizard() {
  step = 0;
  document.querySelectorAll('[data-w]').forEach(el => el.value = S[el.dataset.w]);
  if (!S.setup && S.name === 'My Shop') field('name').value = '';
  drawTypes(); showStep(); $('wizard').hidden = false;
}
$('types').onclick = e => {
  const t = e.target.dataset.type;
  if (!t) return;
  S.type = t; [field('tax').value, field('extra').value] = TYPES[t]; drawTypes();
};
$('back').onclick = () => { step--; showStep(); };
$('next').onclick = () => {
  if (step === 0 && !field('name').value.trim()) return field('name').focus();
  if (step < 3) { step++; return showStep(); }
  document.querySelectorAll('[data-w]').forEach(el => S[el.dataset.w] = el.value.trim());
  S.setup = true; $('wizard').hidden = true; saveAll(); fillSettings(); show('items');
};
$('redo').onclick = openWizard;
if (!S.setup) openWizard();
