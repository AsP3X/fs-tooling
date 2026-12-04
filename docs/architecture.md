# Architecture

← [Back to main README](../README.md) · [Documentation index](./README.md)

The product is a Manifest V3 **content script** plus a small **service worker** (API key storage, GitHub update check, and custom-domain inject). Chrome and Edge load the same package.

Declared content scripts match `*.freshservice.com` and `*.myfreshworks.com`. A **custom CNAME desk** does not match those patterns. The user adds that origin on the extension **Desk URL** options page (`sth.desks` in `chrome.storage.local`). First install, **Settings → Configure desk URL**, and the toolbar icon on a non-desk tab open `options.html` via `tabs.create` (and focus an existing tab when there is one) — `openOptionsPage` from an MV3 worker is unreliable if the worker is killed before the tab exists. Optional host permission is requested **on that options page in the same click as Add** (a worker round-trip first would drop Chrome's user-gesture). The worker then registers `content.js` for those matches and allows `/api/v2` proxy only to default SaaS hosts or saved desks. No tenant hostname is hardcoded.

```
src/
  content.ts            Content-script entry (host, observer)
  background.ts         Service worker — API key + GitHub update check
  lib/                  Pure or DOM-scrape helpers (unit-tested)
    context.ts          list / detail / other + module
    dates.ts            Ticket cell dates + journey Start-from-title
    match.ts            AND/OR idle / status / start / progress
    filters.ts          Ordered colored highlight rules + criterion registry
    range.ts            Inclusive from–to keys for the results overlay
    secrets.ts          Message the worker (or sessionStorage in userscripts)
    updates.ts          GitHub latest-release compare + dismiss rule
    settings.ts         localStorage merge + normalize
    rows.ts             tr.et-tr → RowItem
    sort.ts             Visible-page comparator
    visual-order.ts     Row offsets for the visual-only sort
    emphasis.ts         Which cell explains a highlight (outline target)
    stats.ts            Buckets and snapshots (no names)
    detect.ts           tickets vs journeys
    api/                Freshservice v2 client, ticket/journey enrich, range list
  page/                 Host-page mutations (highlight, visual sort, start column, observers)
  panel/                Shadow-DOM UI (html/css + event wiring)
    features.ts         Context-gated cards + registerPanelFeature()
extension/
  manifest.json         MV3 shell (version stamped at build)
```

Vite bundles `src/content.ts` as an IIFE to `dist/sth-extension/content.js`. A packager then copies the manifest, `background.js`, generates icons, wraps a userscript header, and zips the folder.

When an API key is saved, `enrichList` overlays `updated_at` / status (tickets) and custom start dates / child-ticket progress (journeys) onto visible rows, and loads off-page matches for **Open marked** and statistics (capped at 500). Without a key, the panel stays DOM-only.

A from–to **date range** (`startFrom` / `startTo`) is a separate overlay, not part of idle/status highlighting. It stays **disabled until an API key is saved**. With a key, set From / To and click **Apply** — dates are not queried on change. Tickets are listed by `updated_at`; journeys by start date (API custom field, then `Start DD-MM-YYYY` in the title). Results render in **Range results**. The live Freshservice table is never hidden, rebuilt, or de-paginated.

## Isolation

- **JavaScript world:** isolated from the Freshservice Ember app. DOM is shared.
- **UI:** floating panel lives in an open shadow root (`#sth-host`) so host CSS cannot restyle it.
- **Page CSS:** idle-row highlight and the Start date column are injected into `document.head` as `#sth-page-style`.

## Persistence

| Key | Where | Contents |
|-----|--------|----------|
| `sth-settings-v2` | Page `localStorage` | Module, expanded panel `x`/`y` (plus `yBottom`, the bottom gap when docked in the lower half), collapsed FAB `fabX`/`fabY`, per-page filters/views |
| `sth-history-v2` | Page `localStorage` | Legacy list-snapshot history (no longer written) |
| `sth-ops-v1` | Page `localStorage` | Ticket ops ledger: ticket ids, status labels, timestamps, assignment-to-self flags. No names or subjects. |
| `sth.apiKey` | Extension `chrome.storage.local` (service worker) | Freshservice API key. Never written to page storage. |
| `sth.desks` | Extension `chrome.storage.local` (service worker) | User-configured custom desk origins (`https://host`). Empty on SaaS-only installs. |
| `sth.updates.cache` | Extension `chrome.storage.local` (service worker) | Last GitHub `/releases/latest` snapshot + ETag, max-age 24h |
| `sth.updates.dismissed` | Extension `chrome.storage.local` (service worker) | Addon version the user dismissed (e.g. `2.8.0`). Toast stays hidden until a newer version. |

Panel settings keys live on the **host page** origin so a Tampermonkey install and the extension share views. The API key does not: the extension keeps it in the worker; the userscript build falls back to `sessionStorage`.

## Addon updates

The service worker GETs GitHub’s [latest release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) (`/repos/AsP3X/fs-tooling/releases/latest`), at most once per 24 hours (ETag revalidation after that; 15 minutes after a failed fetch). Release tags are `vMAJOR.MINOR.PATCH` on `master` (see `.github/workflows/release.yml`). In-dev tags `indev-VERSION` on `dev` publish a prerelease that is not latest (`.github/workflows/indev.yml`). Comparison uses the addon version (`2.8.5`) and ignores a historical CI build suffix (`v2.7.0-42`), so a new zip of the same version does not notify.

If that version is newer than `chrome.runtime.getManifest().version` and has not been dismissed, the panel shows a toast. **Dismiss** writes `sth.updates.dismissed` and hides the toast until a higher version is published. **Settings → About** always shows the installed version and publisher, and **Check for updates** forces a GitHub fetch (skips the 24h cache). When a newer release exists, About shows a link to it even if the toast was dismissed. The userscript build has no worker and skips the check.

## Context-based features

`detectContext` returns `{ module, surface }` (`list` | `detail` | `other`). Built-in cards in `panel.html` set `data-feature="…"` and `applyFeatureVisibility` hides anything that does not match the current page.

To add a new context-specific card without restyling the panel:

1. Implement a `PanelFeature` (`id`, `modules`, `surfaces`, `mount`, optional `sync`).
2. Call `registerPanelFeature` from a module imported by `src/content.ts`.
3. Reuse existing classes (`card`, `tagbox`, `chip`, `hint`, …). The plugin host is `#featureMount`.

## Highlight filters

Each module has an ordered list of **filters** (defaults + custom). Each filter has a color, All/Any matching, and an extensible `criteria` bag. Criteria are registered in `src/lib/filters.ts` (`registerCriterion` / `registerFilterPage`) so a new list type can add dimensions without rewriting the panel.

Ticket defaults that identify a **field** ship a **Unicode regex** (`iu`) the user can edit in Manage; **Default regex** restores the built-in. Status-based defaults (Open, Pending, 3rd party) use `statusPattern` against the status cell. Idle 6d is last-modified only: any status, idle ≥6 days. Urgent / High use `priorityPattern` against the Priority cell, Unassigned uses `unassignedPattern` against Agent, Escalated uses `escalatedPattern` against SLA, and Overdue uses `duePattern` against the Due date cell (in addition to the due-date window). Structured ids/flags/dates stay on those rules so the API and parsed columns still match. Exact status tags still work for custom rules.

List columns are keyed by `data-name`, so Freshservice **column reorder** does not break scraping. Hidden columns that a filter needs (Priority, Due date, Agent, Updated, …) produce a warning when that filter is turned on, unless an API key can fill the same fields.

Enabled filters run **in list order** (importance). The first match paints the row in that filter’s color. The outlined cell is the one that explains the match (`passingCriteria` → `emphasisCell`): Updated for idle rules, Priority for Urgent/High, Status for status-only rules, the Start cell for start-date rules. Inverted rules and hidden columns get no outline.

Row tint is a `background-image` layer on the cells, so Freshservice's own `background-color` stays underneath: pinned (sticky) columns stay opaque, and hover/selected colors still show through. The 4px accent stripe is drawn on the first cell (the pinned checkbox column), so it stays visible while the table scrolls sideways. Defaults that identify a field ship with a **prefilled Unicode regex** in Manage; editing it forks a restorable copy. Ticket defaults put Urgent / Escalated / Overdue / High / 3rd party / Pending above Idle 6d (any status, stale), and Idle 6d above Open, so a more specific enabled rule wins. The main panel only toggles chips; create/edit/reorder and Settings live in **Manage**.

## Ticket ops (statistics)

**Statistics** is a side panel (same chrome as Manage filters). It tracks tickets this browser opens:

- Opens and first/last seen
- Time in each status (from the ticket activities log when an API key is saved, otherwise from visits)
- Time to first response / resolve (from the ticket `stats` embed when an API key is saved)
- Whether the ticket left this agent and came back (`returnedCount`)

Storage is `sth-ops-v1` on the **page** origin. Fields are ticket id, status labels, timestamps, and booleans. Requester names, agent names, and subjects are not written. On a ticket detail URL the panel shows that ticket; on a list it shows the aggregate.

The previous idle-bucket snapshot UI (`sth-history-v2`) is no longer written.

Editing a default and saving forks a custom copy (`sourceId`) in the same slot; **Restore default** puts the built-in back. `sth-settings-v2` still holds the live recipe fields for compatibility; `filters` is merged on load. The filter manager is a wider side panel next to the main UI.

## Matching

`itemMatches` in `src/lib/match.ts`:

- **OR / AND** still skip empty dimensions. **Exclude statuses** always cuts those statuses (it is not an Any dimension). **Invert** paints rows that miss the rule instead of those that match.
- Tickets: idle band, created age, include/exclude status, **status regex**, **priority** (id chips and **priority regex**), requester, subject phrase or **subject regex**, due / overdue (**due regex** plus due window), escalated (**escalated regex** plus flag), unassigned (**unassigned regex** plus empty-agent flag). Priority is its own editor group on ticket lists.
- Journeys: the same age/status/subject rules, plus kind (Internal/External), initiator, start dates, start already passed or within N days, and a child-progress band.
- **Date range** does not participate. It only fills the Range results overlay.

Journey start dates come from the subject (`Start` / `Starting` + day-first date) on the page, and from initiator custom fields when the API key works. Do not use Updated/Created cells for that column.

## List updates

A `MutationObserver` on `document.body` re-runs `markTickets` (debounced 300ms) when Freshservice replaces table rows. Writes to our Start date column and the panel host are ignored so they cannot retrigger paint. Highlight classes are synced in place — they are not cleared before the async API enrich returns. Re-injecting the script disconnects the previous observers, removes the old host, and uninstalls window listeners (`__sthTeardown`).

Freshservice **recycles `<tr>` elements** (the same row shows another ticket after paging) and Ember can **rewrite a row's `class`/`style` attribute** (selection, keyboard marker). So:

- Each mark remembers the row's ticket href (`rowKey`). Before the browser paints a mutation, marks on rows that now show another ticket are dropped and their Start cells are blanked. A paint that finishes after a row was recycled skips that row.
- A second, attribute-only observer (`class`, `style`, `href`) re-applies marks, sort offsets, and lifted header z-indexes that Ember wiped, and queues a repaint when a row's link changes without any node being added. Both observers live in `src/page/observers.ts`.

## Visible-page sort

Sorting never moves Freshservice's `<tr>` nodes. Glimmer tracks list items by DOM position, so moving rows can orphan or misplace them on the next re-render. Instead each row gets `position: relative; top: …` (`applyVisualOrder`), so the DOM order — and `RowItem.ord` — always stays Freshservice's order.

- Offsets are measured with `getBoundingClientRect` (sub-pixel) and re-measured with a `ResizeObserver` when row heights change. Adding or removing rows, or a row recycled for another ticket, snaps the table back to Freshservice's order at once, and the queued repaint sorts it again.
- Skipped when ember-table occlusion is active (non-zero `occluded-content` spacers), or when the tbody is not a plain stack of visible list rows (a hidden row, or another visible child such as an expansion row).
- If the list snaps back 4 times within 10 seconds, the sort is paused for that sort key and the panel says so. Picking another sort or Default resumes it.
- Shifted rows are positioned, so header cells with `z-index` auto or 0 are lifted to 1 (`data-sth-z` keeps the old inline value) while their table is sorted.
- Keyboard navigation still follows Freshservice's order. While the sort is active, a shift-click on a row checkbox (press and click events) is blocked and the panel shows a short notice, so a range selection cannot tick tickets outside what the user sees.

## Tests

Prefer unit tests next to the module (`src/lib/*.test.ts`) with jsdom fixtures for DOM scraping. Live Freshservice pages are a manual smoke only — see [regression-testing](../.cursor/rules/regression-testing.mdc).
