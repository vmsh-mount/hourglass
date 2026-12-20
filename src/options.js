import { withDefaults, normalizeDomain, dayKey, fmtDuration, GROUPS, groupOf, toMin, sortWindows, limitFor } from './lib.js';
import { loadSettings, saveSettings } from './settings.js';

const $ = (id) => document.getElementById(id);

let settings;

async function load() {
  settings = withDefaults(await loadSettings());
  render();
  renderToday();
}

async function save() {
  await saveSettings(settings);
  const el = $('saved');
  el.classList.add('show');
  clearTimeout(save.t);
  save.t = setTimeout(() => el.classList.remove('show'), 1200);
  render();
  renderToday();
}

function render() {
  const chips = $('chips');
  chips.replaceChildren(
    ...settings.sites.map((domain) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.append(domain);
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '×';
      x.setAttribute('aria-label', `Remove ${domain}`);
      x.onclick = () => {
        settings.sites = settings.sites.filter((d) => d !== domain);
        save();
      };
      chip.append(x);
      return chip;
    }),
  );
  if (!settings.sites.length) chips.innerHTML = '<span class="muted">No sites yet.</span>';

  $('limitEnabled').checked = settings.limitEnabled;
  $('limitSection').classList.toggle('off', !settings.limitEnabled);
  const todayKey = groupOf(new Date());
  for (const input of document.querySelectorAll('.limit input')) {
    const key = input.dataset.key;
    if (document.activeElement !== input) input.value = settings.limits[key];
    const card = $(`limit-${key}`);
    card.classList.toggle('is-today', key === todayKey);
    card.querySelector('.badge').hidden = key !== todayKey;
  }

  const f = settings.focus;
  $('focusEnabled').checked = f.enabled;
  $('focusSection').classList.toggle('off', !f.enabled);
  // Don't rebuild while a time field is being edited, or it loses focus.
  if (!document.activeElement?.matches('#groups input')) {
    $('groups').replaceChildren(...Object.keys(GROUPS).map(groupView));
  } else {
    for (const key of Object.keys(GROUPS)) drawTimeline(key);
  }
}

function el(tag, props = {}, children = []) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

function groupView(key) {
  const g = GROUPS[key];
  const isToday = groupOf(new Date()) === key;
  const windows = settings.focus[key];

  const head = el('div', { className: 'group-head' }, [
    el('h3', {}, [g.label, ...(isToday ? [el('span', { className: 'badge', textContent: 'Today' })] : [])]),
    el('span', { className: 'muted', textContent: g.range }),
  ]);
  const timeline = el('div', { className: 'timeline', id: `tl-${key}` });
  timeline.setAttribute('aria-hidden', 'true');
  const ticks = el('div', { className: 'ticks' }, ['00', '06', '12', '18', '24'].map((t) => el('span', { textContent: t })));

  const list = windows.length
    ? el('ul', { className: 'windows' }, windows.map((w) => windowRow(key, w)))
    : el('p', { className: 'empty muted', textContent: `No focus windows on ${g.label.toLowerCase()}.` });

  const add = el('button', { type: 'button', className: 'link', textContent: '+ Add a window' });
  add.onclick = () => {
    const last = sortWindows(windows).at(-1);
    const startMin = last ? (toMin(last.end) + 60) % 1440 : 9 * 60;
    const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    settings.focus[key] = [...windows, { start: hm(startMin), end: hm((startMin + 60) % 1440) }];
    save();
  };

  const card = el('div', { className: 'group' }, [head, timeline, ticks, list, add]);
  queueMicrotask(() => drawTimeline(key));
  return card;
}

function windowRow(key, w) {
  const time = (field) => {
    const input = el('input', { type: 'time', value: w[field] });
    input.setAttribute('aria-label', field === 'start' ? 'From' : 'To');
    input.onchange = () => {
      if (!input.value) return;
      w[field] = input.value;
      len.textContent = lengthOf(w);
      save();
    };
    return input;
  };
  const len = el('span', { className: 'len muted', textContent: lengthOf(w) });
  const x = el('button', { type: 'button', className: 'x', textContent: '×' });
  x.setAttribute('aria-label', `Remove ${w.start} to ${w.end}`);
  x.onclick = () => {
    settings.focus[key] = settings.focus[key].filter((o) => o !== w);
    save();
  };
  return el('li', {}, [time('start'), el('span', { className: 'muted', textContent: 'to' }), time('end'), len, x]);
}

function lengthOf(w) {
  let m = toMin(w.end) - toMin(w.start);
  if (m <= 0) m += 1440;
  return fmtDuration(m * 60).replace(' min', 'm').replace(' h', 'h');
}

// Bars on a 24-hour track; a window past midnight wraps to the start of the track.
function drawTimeline(key) {
  const tl = document.getElementById(`tl-${key}`);
  if (!tl) return;
  const pct = (m) => `${(m / 1440) * 100}%`;
  const segs = [];
  for (const w of settings.focus[key]) {
    const s = toMin(w.start), e = toMin(w.end);
    if (s === e) continue;
    if (s < e) segs.push([s, e]);
    else segs.push([s, 1440], [0, e]);
  }
  const children = segs.map(([s, e]) => el('span', { className: 'seg' }, []));
  children.forEach((c, i) => {
    c.style.left = pct(segs[i][0]);
    c.style.width = pct(segs[i][1] - segs[i][0]);
  });
  if (groupOf(new Date()) === key) {
    const now = new Date();
    const n = el('span', { className: 'now', title: 'Now' });
    n.style.left = pct(now.getHours() * 60 + now.getMinutes());
    children.push(n);
  }
  tl.replaceChildren(...children);
}

async function renderToday() {
  await chrome.runtime.sendMessage('tick').catch(() => {});
  const { usage } = await chrome.storage.local.get('usage');
  const used = usage?.day === dayKey(new Date()) ? usage.seconds : 0;
  const limitSec = limitFor(settings, new Date()) * 60;
  $('todayText').textContent = used < 60
    ? `Nothing used yet today, out of ${fmtDuration(limitSec)}.`
    : `${fmtDuration(used)} of ${fmtDuration(limitSec)} used today.`;
  const frac = limitSec ? Math.min(1, used / limitSec) : 1;
  $('todayFill').style.width = `${frac * 100}%`;
  $('todayBar').classList.toggle('low', frac >= 0.85);
}

$('addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const domain = normalizeDomain($('addInput').value);
  if (!domain) {
    $('addError').textContent = 'That doesn’t look like a domain. Try something like reddit.com.';
    return;
  }
  $('addError').textContent = '';
  $('addInput').value = '';
  if (!settings.sites.includes(domain)) {
    settings.sites = [...settings.sites, domain];
    save();
  }
});
$('addInput').addEventListener('input', () => ($('addError').textContent = ''));

$('limitEnabled').addEventListener('change', (e) => {
  settings.limitEnabled = e.target.checked;
  save();
});
for (const input of document.querySelectorAll('.limit input')) {
  input.addEventListener('change', () => {
    const key = input.dataset.key;
    const n = Math.round(Number(input.value));
    if (input.value !== '' && Number.isFinite(n)) settings.limits[key] = Math.min(1440, Math.max(0, n));
    input.value = settings.limits[key];
    save();
  });
}
$('focusEnabled').addEventListener('change', (e) => {
  settings.focus.enabled = e.target.checked;
  save();
});
load();
setInterval(renderToday, 30000);
