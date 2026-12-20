import { withDefaults, dayKey, status, fmtClock } from './lib.js';
import { loadSettings } from './settings.js';

const $ = (id) => document.getElementById(id);

// The URL arrives raw from a redirect rule, or encoded when an open tab is sent here.
function originalUrl() {
  const i = location.href.indexOf('?from=');
  if (i < 0) return null;
  let raw = location.href.slice(i + 6);
  if (/^https?%3A/i.test(raw)) {
    try { raw = decodeURIComponent(raw); } catch { return null; }
  }
  return /^https?:\/\//i.test(raw) ? raw : null;
}

const from = originalUrl();
if (from) $('site').textContent = new URL(from).hostname.replace(/^www\./, '');

async function render() {
  const now = new Date();
  const [rawSettings, stored] = await Promise.all([
    loadSettings(),
    chrome.storage.local.get('usage'),
  ]);
  const s = withDefaults(rawSettings);
  const used = stored.usage?.day === dayKey(now) ? stored.usage.seconds : 0;
  const st = status(s, used, now);

  if (st.reason === 'focus') {
    $('title').textContent = 'Time to focus.';
    $('sub').textContent = `This site opens again at ${fmtClock(st.until)}.`;
  } else if (st.reason === 'limit') {
    $('title').textContent = 'That’s today’s time.';
    $('sub').textContent = 'Your allowance resets at midnight.';
  } else {
    $('title').textContent = 'Open again.';
    $('sub').textContent = 'You have time left on this site.';
  }

  const back = $('back');
  back.hidden = st.blocked || !from;
  if (from) back.href = from;
}

render();
setInterval(render, 20000);
chrome.storage.onChanged.addListener(render);
