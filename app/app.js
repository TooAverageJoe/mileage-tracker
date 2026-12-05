import { SITES, MILES } from './sites.js';
import { longestMatrix } from './routing.js';

// ---------- storage (everything stays on this phone) ----------
const KEY = 'mileage-tracker.v1';
const blank = () => ({ home: null, days: {} });
// home: { label, lat, lon, to: {site: miles}, from: {site: miles} }
// days: { 'YYYY-MM-DD': { stops: ['20221', ...], startHome: bool, endHome: bool } }

function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return blank(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { alert('Could not save on this phone. Storage may be full or blocked.'); }
}
let state = load();

// ---------- distances ----------
const INDEX = Object.fromEntries(SITES.map((s, i) => [s.site, i]));
const SITE = Object.fromEntries(SITES.map(s => [s.site, s]));
const HOME = 'HOME';

// Joe: "between each property, round up to the nearest mile"
const roundUp = m => (m <= 0 ? 0 : Math.ceil(m - 1e-9));

function rawMiles(a, b) {
  if (a === b) return 0;
  if (a === HOME) return state.home?.to?.[b] ?? null;
  if (b === HOME) return state.home?.from?.[a] ?? null;
  return MILES[INDEX[a]][INDEX[b]];
}

// ---------- day screen ----------
const $ = id => document.getElementById(id);
let current = todayStr();

function todayStr(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function shiftDay(str, n) {
  const [y, m, d] = str.split('-').map(Number);
  return todayStr(new Date(y, m - 1, d + n));
}
function getDay(date) {
  return state.days[date] || { stops: [], startHome: true, endHome: true };
}
function putDay(date, day) {
  if (day.stops.length === 0 && day.startHome && day.endHome) delete state.days[date];
  else state.days[date] = day;
  save();
}

function render() {
  const day = getDay(current);
  const [y, m, d] = current.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  $('dateLabel').textContent = (current === todayStr() ? 'Today · ' : '') +
    dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric',
      ...(y !== new Date().getFullYear() && { year: 'numeric' }) });
  $('date').value = current;
  $('startHome').checked = day.startHome;
  $('endHome').checked = day.endHome;

  const points = [];
  if (day.startHome && day.stops.length) points.push({ id: HOME });
  day.stops.forEach((id, i) => points.push({ id, i }));
  if (day.endHome && day.stops.length) points.push({ id: HOME });

  const ol = $('route');
  ol.replaceChildren();
  let total = 0, missing = 0;

  points.forEach((p, k) => {
    if (k > 0) {
      const raw = rawMiles(points[k - 1].id, p.id);
      const leg = document.createElement('li');
      leg.className = 'leg';
      if (raw == null) {
        missing++;
        leg.classList.add('unknown');
        leg.textContent = 'Home miles not set (see Settings)';
      } else {
        const mi = roundUp(raw);
        total += mi;
        leg.textContent = `${mi} mi` + (raw > 0 ? ` (${raw.toFixed(2)} route)` : '');
      }
      ol.append(leg);
    }
    ol.append(stopEl(p, day));
  });

  if (!points.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No stops yet. Type a site number to start the day.';
    ol.append(li);
  }
  $('total').textContent = total;
  $('total').title = missing ? `${missing} leg(s) missing` : '';
}

function stopEl(p, day) {
  const li = document.createElement('li');
  li.className = 'stop' + (p.id === HOME ? ' home' : '');
  const info = document.createElement('div');
  info.className = 'info';
  const num = document.createElement('div');
  num.className = 'num';
  const addr = document.createElement('div');
  addr.className = 'addr';
  if (p.id === HOME) {
    num.textContent = 'Home';
    addr.textContent = state.home ? '' : 'Not set';
  } else {
    num.textContent = p.id;
    addr.textContent = SITE[p.id].address;
  }
  info.append(num, addr);
  li.append(info);

  if (p.i != null) {
    const acts = document.createElement('div');
    acts.className = 'actions';
    const btn = (label, aria, fn, disabled, cls) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', aria);
      b.disabled = disabled; if (cls) b.className = cls;
      b.onclick = fn; acts.append(b);
    };
    const n = day.stops.length;
    btn('↑', 'Move up', () => move(p.i, -1), p.i === 0);
    btn('↓', 'Move down', () => move(p.i, 1), p.i === n - 1);
    btn('✕', 'Remove', () => remove(p.i), false, 'del');
    li.append(acts);
  }
  return li;
}

function move(i, dir) {
  const day = getDay(current);
  const s = day.stops;
  [s[i], s[i + dir]] = [s[i + dir], s[i]];
  putDay(current, day); render();
}
function remove(i) {
  const day = getDay(current);
  if (!confirm(`Remove ${day.stops[i]} from this day?`)) return;
  day.stops.splice(i, 1);
  putDay(current, day); render();
}

function msg(id, text, err = false) {
  $(id).textContent = text;
  $(id).classList.toggle('err', err);
}

$('addForm').onsubmit = e => {
  e.preventDefault();
  const v = $('siteInput').value.trim();
  if (!SITE[v]) { msg('addMsg', v ? `${v} is not one of your sites.` : 'Type a 5-digit site number.', true); return; }
  const day = getDay(current);
  day.stops.push(v);
  putDay(current, day);
  $('siteInput').value = '';
  msg('addMsg', `Added ${v}, ${SITE[v].address}`);
  render();
};
$('siteInput').oninput = () => {
  const v = $('siteInput').value.replace(/\D/g, '');
  $('siteInput').value = v;
  if (v.length === 5) msg('addMsg', SITE[v] ? SITE[v].address : `${v} is not one of your sites.`, !SITE[v]);
  else msg('addMsg', '');
};
$('startHome').onchange = e => { const d = getDay(current); d.startHome = e.target.checked; putDay(current, d); render(); };
$('endHome').onchange = e => { const d = getDay(current); d.endHome = e.target.checked; putDay(current, d); render(); };
$('prev').onclick = () => { current = shiftDay(current, -1); render(); };
$('next').onclick = () => { current = shiftDay(current, 1); render(); };
$('date').onchange = e => { if (e.target.value) { current = e.target.value; render(); } };

// ---------- settings: home ----------
function show(screen) {
  $('day').hidden = screen !== 'day';
  $('settings').hidden = screen !== 'settings';
  if (screen === 'settings') renderHome();
  else render();
}
$('openSettings').onclick = () => show('settings');
$('closeSettings').onclick = () => {
  if (!state.home && !confirm('Home is not set yet. Miles to and from Home will be missing. Continue?')) return;
  show('day');
};

function renderHome() {
  $('homeStatus').textContent = state.home
    ? `Home is set${state.home.label ? ': ' + state.home.label : ''}.`
    : 'Home is not set yet.';
  $('closeSettings').hidden = false;
}

async function setHome(lat, lon, label) {
  msg('homeMsg', 'Working out the longest-route miles from Home to all 49 sites. This takes about a minute…');
  const home = { lat, lon };
  const log = t => msg('homeMsg', `Working out miles from Home… (${t})`);
  const toRow = (await longestMatrix([home], SITES, log))[0];
  const fromCol = (await longestMatrix(SITES, [home], log)).map(r => r[0]);
  const to = {}, from = {};
  SITES.forEach((s, i) => { to[s.site] = toRow[i]; from[s.site] = fromCol[i]; });
  state.home = { label, lat, lon, to, from };
  save();
  msg('homeMsg', 'Home saved. Miles to and from Home are stored on this phone.');
  renderHome();
}

$('useLocation').onclick = () => {
  if (!navigator.geolocation) { msg('homeMsg', 'This phone does not share location with the app.', true); return; }
  msg('homeMsg', 'Getting your location…');
  navigator.geolocation.getCurrentPosition(
    pos => setHome(pos.coords.latitude, pos.coords.longitude, '')
      .catch(err => msg('homeMsg', `Could not reach the map service: ${err.message}. Check your connection and try again.`, true)),
    err => msg('homeMsg', `Could not get location: ${err.message}`, true),
    { enableHighAccuracy: true, timeout: 20000 }
  );
};

$('homeForm').onsubmit = async e => {
  e.preventDefault();
  const q = $('homeAddress').value.trim();
  if (!q) return;
  msg('homeMsg', 'Looking up address…');
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`);
    const hits = await r.json();
    if (!hits.length) { msg('homeMsg', 'Address not found. Try adding city and ZIP.', true); return; }
    await setHome(+hits[0].lat, +hits[0].lon, q);
    $('homeAddress').value = '';
  } catch (err) {
    msg('homeMsg', `Lookup failed: ${err.message}. Check your connection and try again.`, true);
  }
};

// ---------- settings: backup ----------
$('backup').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mileage-backup-${todayStr()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  msg('backupMsg', 'Backup saved to your downloads.');
};
$('restore').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (typeof data !== 'object' || typeof data.days !== 'object') throw new Error('Not a mileage backup');
    if (!confirm('Replace everything on this phone with this backup?')) return;
    state = { ...blank(), ...data };
    save();
    msg('backupMsg', `Restored ${Object.keys(state.days).length} day(s).`);
    renderHome();
  } catch (err) {
    msg('backupMsg', `Could not restore: ${err.message}`, true);
  } finally {
    e.target.value = '';
  }
};

// ---------- start ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (!state.home) {
  show('settings');
  $('closeSettings').hidden = false;
} else {
  show('day');
}
