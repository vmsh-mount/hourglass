import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey } from '../src/lib.js';

let worker = 0;

async function setup(t, seconds = 290) {
  const now = new Date(2026, 0, 5, 12);
  t.mock.timers.enable({ apis: ['Date'], now: now.getTime() });
  const settings = { sites: ['example.org'], limits: { weekdays: 10, weekends: 10 } };
  const local = { settings, usage: { day: dayKey(now), seconds } };
  const session = {};
  const area = (data) => ({
    get: async () => structuredClone(data),
    set: async (values) => Object.assign(data, structuredClone(values)),
  });
  const event = { addListener() {} };
  const tab = { id: 1, url: 'https://example.org/' };
  const create = t.mock.fn(async () => {});
  let tick;
  globalThis.chrome = {
    storage: { local: area(local), session: area(session), onChanged: event },
    runtime: { onInstalled: event, onStartup: event, onMessage: event, getURL: (path) => path },
    idle: { setDetectionInterval() {}, queryState: async () => 'active', onStateChanged: event },
    windows: { getLastFocused: async () => ({ focused: true }), onFocusChanged: event },
    alarms: { get: async () => true, create() {}, onAlarm: { addListener(fn) { tick = fn; } } },
    tabs: {
      onActivated: event, onRemoved: event, onUpdated: event,
      query: async () => [tab],
      update: async (id, changes) => Object.assign(tab, changes),
    },
    declarativeNetRequest: { getDynamicRules: async () => [], updateDynamicRules() {} },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    notifications: { create },
  };
  t.after(() => { delete globalThis.chrome; });
  async function restart() {
    await import(`../src/background.js?worker=${++worker}`);
  }
  await restart();
  return {
    local, settings, tab, create, restart,
    async advance(seconds = 0) {
      t.mock.timers.tick(seconds * 1000);
      await tick();
    },
  };
}

for (const elapsed of [10, 30]) {
  test(`warn once when 310 seconds drop to ${310 - elapsed}`, async (t) => {
    const { advance, create, restart, local } = await setup(t);
    await advance();
    assert.equal(create.mock.callCount(), 0);
    await advance(elapsed);
    assert.equal(create.mock.calls[0].arguments[0].title, '5 minutes left');
    await advance(30);
    assert.equal(local.usage.warned, true);
    await restart();
    await advance(30);
    assert.equal(create.mock.callCount(), 1);
    await advance(86400);
    assert.equal(local.usage.warned, false);
    await advance(90);
    await advance(90);
    await advance(30);
    assert.equal(create.mock.callCount(), 2);
  });
}

test('only warn on an active tracked site with an enabled, open allowance', async (t) => {
  const { advance, settings, tab, create } = await setup(t, 320);
  settings.limitEnabled = false;
  await advance();
  settings.limitEnabled = true;
  tab.url = 'https://untracked.example/';
  await advance();
  settings.focus = { enabled: true, weekdays: [{ start: '11:00', end: '13:00' }] };
  tab.url = 'https://example.org/';
  await advance();
  assert.match(tab.url, /blocked.html/);
  assert.equal(create.mock.callCount(), 0);
});

test('short allowances and limit changes share one daily reminder', async (t) => {
  const { advance, settings, create } = await setup(t, 0);
  settings.limits.weekdays = 3;
  await advance();
  assert.equal(create.mock.calls[0].arguments[0].title, '3 minutes left');
  settings.limits.weekdays = 10;
  await advance();
  settings.limits.weekdays = 4;
  await advance();
  assert.equal(create.mock.callCount(), 1);
});

test('notification failure still allows counting and blocking', async (t) => {
  const { advance, create, local, tab } = await setup(t, 550);
  t.mock.method(console, 'warn', () => {});
  create.mock.mockImplementation(async () => { throw new Error('denied'); });
  await advance();
  await advance(30);
  assert.equal(local.usage.seconds, 580);
  await advance(20);
  assert.match(tab.url, /blocked.html/);
  assert.equal(create.mock.callCount(), 1);
});
