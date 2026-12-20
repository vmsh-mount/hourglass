import { DEFAULTS, withDefaults, matchSite, dayKey, status } from './lib.js';

// MV3 service workers are shut down when idle, so nothing lives in memory:
// time is counted from a timestamp saved in storage.session ("since when has a
// tracked tab been in front?") and folded into today's total on every tick.

const TICK = 'tick';
const MAX_GAP_SEC = 90; // never count more than this per tick (sleep, crashes)
const BLOCKED_PAGE = 'src/blocked.html';

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  if (!settings) await chrome.storage.local.set({ settings: DEFAULTS });
  schedule();
});

chrome.idle.setDetectionInterval(60);
chrome.alarms.get(TICK).then((a) => {
  if (!a) chrome.alarms.create(TICK, { periodInMinutes: 0.5 });
});

chrome.alarms.onAlarm.addListener(schedule);
chrome.tabs.onActivated.addListener(schedule);
chrome.tabs.onRemoved.addListener(schedule);
chrome.tabs.onUpdated.addListener((_id, change) => {
  if (change.url || change.status === 'complete') schedule();
});
chrome.windows.onFocusChanged.addListener(schedule);
chrome.idle.onStateChanged.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) schedule();
});

// Pages ask for a fresh tick before they read the numbers.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg === 'tick') {
    schedule().then(() => reply(true));
    return true;
  }
});

// Ticks run one at a time; events often arrive in bursts.
let chain = Promise.resolve();
function schedule() {
  chain = chain.then(tick).catch((e) => console.error('[hourglass]', e));
  return chain;
}

async function tick() {
  const now = new Date();
  const stored = await chrome.storage.local.get(['settings', 'usage']);
  const settings = withDefaults(stored.settings);
  const usage = stored.usage ?? { day: '', seconds: 0 };
  const { session } = await chrome.storage.session.get('session');

  const today = dayKey(now);
  let used = usage.day === today ? usage.seconds : 0;
  if (session) {
    used += Math.min(MAX_GAP_SEC, Math.max(0, (now.getTime() - session.since) / 1000));
  }

  const st = status(settings, used, now);
  const active = await activeTrackedTab(settings.sites);

  const warned = usage.day === today && usage.warned === true;
  const warn = active && !st.blocked && settings.limitEnabled && st.remainingSec <= 300 && !warned;

  await chrome.storage.local.set({ usage: { day: today, seconds: used, warned: warned || !!warn } });
  await chrome.storage.session.set({
    session: active && !st.blocked ? { since: now.getTime() } : null,
  });

  await applyBlockRules(st.blocked ? settings.sites : []);
  if (st.blocked) await closeOpenTabs(settings.sites);

  // Wake up right when the allowance runs out instead of up to 30 s later.
  if (active && !st.blocked && Number.isFinite(st.remainingSec)) {
    chrome.alarms.create('limit', { when: now.getTime() + st.remainingSec * 1000 + 500 });
  }

  if (warn) {
    const minutes = Math.ceil(st.remainingSec / 60);
    try {
      await chrome.notifications.create({
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/128.png'),
        title: `${minutes} minute${minutes === 1 ? '' : 's'} left`,
        message: 'Your allowance for today is nearly used.',
      });
    } catch (error) {
      // Keep the daily flag so a denied notification isn't retried every tick.
      console.warn('[hourglass] Could not show reminder', error);
    }
  }

  await updateBadge(active && !st.blocked && settings.limitEnabled ? st.remainingSec : null);
}

// The tab the user is looking at, if it is a tracked site and they are at the keyboard.
async function activeTrackedTab(sites) {
  if ((await chrome.idle.queryState(60)) !== 'active') return null;
  const win = await chrome.windows.getLastFocused().catch(() => null);
  if (!win?.focused) return null;
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  return tab?.url && matchSite(tab.url, sites) ? tab : null;
}

// New page loads of a closed site get redirected to the blocked page, carrying the
// original URL along (\0 = the whole match) so the page can offer a way back later.
function siteRegex(domain) {
  return `^https?://([a-z0-9-]+\\.)*${domain.replace(/[.]/g, '\\.')}(:[0-9]+)?([/?#].*)?$`;
}

async function applyBlockRules(sites) {
  const existing = (await chrome.declarativeNetRequest.getDynamicRules()).sort((a, b) => a.id - b.id);
  const want = sites.map(siteRegex);
  const have = existing.map((r) => r.condition.regexFilter);
  if (have.length === want.length && want.every((w, i) => have[i] === w)) return;
  const page = chrome.runtime.getURL(BLOCKED_PAGE);
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id),
    addRules: want.map((regexFilter, i) => ({
      id: i + 1,
      priority: 1,
      action: { type: 'redirect', redirect: { regexSubstitution: `${page}?from=\\0` } },
      condition: { regexFilter, isUrlFilterCaseSensitive: false, resourceTypes: ['main_frame'] },
    })),
  });
}

// Tabs already open on a closed site don't reload by themselves; send them away.
async function closeOpenTabs(sites) {
  const tabs = await chrome.tabs.query({});
  const page = chrome.runtime.getURL(BLOCKED_PAGE);
  await Promise.all(
    tabs
      .filter((t) => t.url && matchSite(t.url, sites))
      .map((t) =>
        chrome.tabs.update(t.id, { url: `${page}?from=${encodeURIComponent(t.url)}` }).catch(() => {}),
      ),
  );
}

async function updateBadge(remainingSec) {
  const text = remainingSec == null ? '' : String(Math.ceil(remainingSec / 60));
  await chrome.action.setBadgeText({ text });
  if (text) {
    await chrome.action.setBadgeBackgroundColor({ color: remainingSec <= 300 ? '#a8553a' : '#3d5a4a' });
    await chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  }
}
