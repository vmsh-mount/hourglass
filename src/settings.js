// Settings live in chrome.storage.sync so they follow your browser account.
// Today's minutes stay in chrome.storage.local per device.

function syncArea() {
  return chrome.storage.sync ?? chrome.storage.local;
}

export async function loadSettings() {
  const sync = syncArea();
  const { settings } = await sync.get('settings');
  if (settings !== undefined) return settings;

  if (sync !== chrome.storage.local) {
    const local = await chrome.storage.local.get('settings');
    if (local.settings !== undefined) {
      await sync.set({ settings: local.settings });
      return local.settings;
    }
  }
  return undefined;
}

export async function saveSettings(settings) {
  await syncArea().set({ settings });
}
