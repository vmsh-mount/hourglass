import { limitFor, withDefaults, dayKey, status, inPeriod, periodsOf, sortWindows, fmtHM, GROUPS, fmtClock, fmtDuration } from './lib.js';
import { loadSettings } from './settings.js';

const $ = (id) => document.getElementById(id);

$('settings').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

async function render() {
  await chrome.runtime.sendMessage('tick').catch(() => {});
  const now = new Date();
  const [rawSettings, stored] = await Promise.all([
    loadSettings(),
    chrome.storage.local.get('usage'),
  ]);
  const s = withDefaults(rawSettings);
  const used = stored.usage?.day === dayKey(now) ? stored.usage.seconds : 0;
  const st = status(s, used, now);

  if (st.reason === 'focus') {
    $('big').textContent = 'Focus time';
    $('sub').textContent = `Sites open again at ${fmtClock(st.until)}`;
  } else if (st.reason === 'limit') {
    $('big').textContent = 'All used';
    $('sub').textContent = 'Your allowance resets at midnight';
  } else if (s.limitEnabled) {
    $('big').textContent = fmtDuration(st.remainingSec);
    $('sub').textContent = `left of ${fmtDuration(limitFor(s, now) * 60)} today`;
  } else {
    $('big').textContent = fmtDuration(used || 0);
    $('sub').textContent = 'spent today, no daily limit';
  }

  const limitSec = limitFor(s, now) * 60;
  const frac = s.limitEnabled && limitSec > 0 ? Math.min(1, used / limitSec) : 0;
  $('fill').style.width = `${(1 - frac) * 100}%`;
  $('bar').classList.toggle('low', s.limitEnabled && st.remainingSec <= 300);
  $('bar').hidden = !s.limitEnabled;

  const f = s.focus;
  const groups = f.enabled ? Object.keys(GROUPS).filter((k) => f[k].length) : [];
  const active = periodsOf(f).filter((p) => inPeriod(p, now));
  $('focus').replaceChildren(
    ...(groups.length
      ? groups.map((k) => {
          const on = f.enabled && active.some((p) => p.days === GROUPS[k].days);
          const row = document.createElement('div');
          row.className = 'period';
          row.innerHTML = `<span class="dot ${on ? 'on' : ''}"></span>`;
          row.append(GROUPS[k].label);
          const t = document.createElement('span');
          t.className = 'muted';
          t.textContent = sortWindows(f[k]).map((w) => `${fmtHM(w.start)}–${fmtHM(w.end)}`).join('\n');
          row.append(t);
          return row;
        })
      : [Object.assign(document.createElement('div'), {
          className: 'period muted',
          innerHTML: '<span class="dot"></span>No focus hours set',
        })]),
  );
}

render();
setInterval(render, 15000);
