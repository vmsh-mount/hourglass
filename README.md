<p align="center">
  <img src="icons/128.png" width="72" alt="">
</p>

<h1 align="center">Hourglass</h1>

<p align="center">
  A little time for the sites that pull you in, and hours when they stay closed.<br>
  A small, quiet browser extension for Dia, Chrome, Arc, Brave and Edge.
</p>

<p align="center">
  <a href="#install-it-yourself">Install</a> ·
  <a href="#contributing">Contribute</a> ·
  <a href="https://github.com/vmsh-mount/hourglass/issues">Ideas &amp; issues</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/popup-dark.png">
    <img src="docs/screenshots/popup-light.png" width="420" alt="The toolbar popup: 48 minutes left of 1 hour today, with this week's focus hours listed below.">
  </picture>
</p>

## What it does

- **A daily allowance.** One time budget shared by your distracting sites, with
  its own amount for weekdays and weekends (say 30 minutes on weekdays and an
  hour at weekends). Time counts only while one of those tabs is in front and
  you're at the keyboard. It resets at midnight.
- **Focus hours.** Windows when the sites stay closed whatever is left of your
  allowance, for example 9–11 am and 10–11:30 pm on weekdays and 10 am–noon at
  weekends. Add as many as you like; a window can run past midnight.
- **A calm stop.** When a site closes, its tabs are swapped for a quiet page that
  tells you when it opens again. When it does, that page offers a link back.
- **Nothing leaves your browser.** No account, no server, no tracking. Your
  settings and today's minutes live in the extension's local storage.

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/settings-dark.png">
        <img src="docs/screenshots/settings-light.png" alt="Settings: the list of sites, weekday and weekend allowances, and focus-hour windows on a 24-hour timeline.">
      </picture>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/blocked-dark.png">
        <img src="docs/screenshots/blocked-light.png" alt="The page shown instead of a closed site: That's today's time. Your allowance resets at midnight.">
      </picture>
      <p><sub>Settings (left) and the page you see instead of a closed site (above). Light and dark follow your system.</sub></p>
    </td>
  </tr>
</table>

## Install it yourself

Hourglass isn't on the Chrome Web Store (yet), so you load it as an "unpacked"
extension. It takes about two minutes. It is used daily in Dia and should work in
any Chromium browser; if yours misbehaves, please open an issue.

**1. Get the code**

Either download it: on this page click **Code → Download ZIP**, then unzip it
somewhere you'll keep it (the browser loads it from that folder each time).

Or clone it:

```bash
git clone https://github.com/vmsh-mount/hourglass.git
```

**2. Load it into your browser**

| Browser | Open this page |
|---|---|
| Dia | `dia://extensions` |
| Chrome | `chrome://extensions` |
| Arc | `arc://extensions` |
| Brave | `brave://extensions` |
| Edge | `edge://extensions` |

1. Turn on **Developer mode** (a toggle, usually top right).
2. Click **Load unpacked** and pick the `hourglass` folder (the one with
   `manifest.json` in it).
3. Pin Hourglass to the toolbar, click it, and open **Settings** to choose your
   sites, allowance and focus hours.

**3. Updating**

Pull the latest code (`git pull`) or download the ZIP again into the same
folder, then click the reload icon on Hourglass's card on the extensions page.
Your settings and today's minutes are kept.

### Permissions, and why

| Permission | Used for |
|---|---|
| `tabs` | Seeing which site the tab in front is on, and moving open tabs of a closed site to the "time to focus" page |
| `notifications` | One reminder per day on a tracked site when five minutes or less remain, including short or reduced allowances |
| `idle` | Not counting time while you're away from the keyboard |
| `storage` | Your settings and today's minutes, kept locally |
| `alarms` | A tick every 30 seconds, and a wake-up when the allowance runs out |
| `declarativeNetRequest` + access to all sites | Redirecting a closed site to the "time to focus" page. Access to all sites is needed because you choose the sites |

### Honest limits

Hourglass is a nudge, not a lock. You can switch it off on the extensions page,
or open the site in another browser. If you need something you can't talk your
way around, look at system-level blockers (Cold Turkey, Screen Time).

## Contributing

Hourglass started as one person's tool and is growing in the open. Ideas, bug
reports and pull requests are all welcome, small ones especially.

- **Have an idea?** Look at the [open issues](https://github.com/vmsh-mount/hourglass/issues)
  first; some are labelled
  [`good first issue`](https://github.com/vmsh-mount/hourglass/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).
  Add a 👍 to the ones you'd use, or open a new one.
- **Found a bug?** Open an issue with what you expected and what happened.
- **Want to build something?** Read [CONTRIBUTING.md](CONTRIBUTING.md). It covers
  the layout of the code, how to preview the UI without reloading the extension,
  and what makes a pull request easy to merge.

### Develop

No build step, no dependencies. You need Node 20+ for the tests and tools.

```bash
npm test             # logic tests (node:test)
npm run preview      # the pages in any browser with a fake chrome.* API: http://localhost:8765
npm run screenshots  # retake docs/screenshots (needs Chrome, and `npm run preview` running)
npm run icons        # redraw icons/*.png
```

```
manifest.json           MV3 manifest
src/lib.js              pure logic: domains, allowances, focus windows, block status
src/background.js       service worker: counts time, applies block rules
src/popup.*             toolbar popup
src/options.*           settings page
src/blocked.*           page shown in place of a closed site
src/style.css           shared look, light and dark
test/                   tests for src/lib.js
dev/                    preview server, fake chrome.* API, screenshot script
scripts/make-icons.mjs  draws the icons, no dependencies
```

**How time is counted.** MV3 service workers are stopped when idle, so nothing
is kept in memory. When a tracked tab comes to the front, the worker saves a
timestamp in `chrome.storage.session`. On each tab event or 30-second alarm it
adds the time since then (at most 90 seconds, so a sleeping laptop doesn't eat
the allowance) to today's total in `chrome.storage.local`. Blocking uses
`declarativeNetRequest` redirect rules, added while the sites are closed and
removed when they open again.

## License

MIT, see [LICENSE](LICENSE).
