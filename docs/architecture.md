# Architecture

Hodi is deliberately simple: **one Node.js server, one SQLite file, one Docker container**. The server answers a
JSON API and serves the React web app, which keeps working offline. Plugins run beside it, each in a sandbox of its
own.

This page is a map for anyone about to change the code. It says where each part lives and the few rules that hold
everywhere, so that you know which file to open first.

```mermaid
flowchart LR
  subgraph Browser
    app["React web app (PWA)"]
    sw["Service worker<br>offline lists and articles"]
  end
  subgraph Container["Docker container"]
    server["Node.js server<br>Express 5"]
    db[("SQLite<br>node:sqlite")]
    sandbox["Plugin sandboxes<br>QuickJS in WebAssembly"]
  end
  sites["News sites<br>feeds, pages, icons"]
  ai["AI provider"]

  app -- "/api" --> server
  app --- sw
  server --> db
  server --> sandbox
  server -- "HTTPS, guarded" --> sites
  server -. "only after a click" .-> ai
```

## Stack

- **Server**: Node.js 24, Express 5, TypeScript and the built-in `node:sqlite`
- **Web**: React 19, Vite, CSS Modules and [lucide-react](https://lucide.dev) icons
- **Languages**: [i18next](https://www.i18next.com), with every text in `shared/locales/`
- **Tests**: `node:test` for the server, Vitest for web utilities, Playwright end to end
- **Tooling**: ESLint, Prettier and strict TypeScript, all run by CI on every pull request

The web app has no router and no state library. The hash route lives in `lib/use-hash-route.ts`, and shared state in
small hooks under `lib/`.

## Server

- **`index.ts`** and **`start.ts`**: start-up, background jobs and the setup code
- **`app.ts`** and **`app/`**: the Express app, its headers and its route groups in order
- **`auth/`**: password hashing, session cookies and the login throttle
- **`db/`**: the database, its migrations, and one `*-store.ts` per kind of data
- **`http/`**: the API, one `*-routes.ts` per area, with the session guards
- **`news/`**: feeds, article extraction (on a worker thread of its own, `news/extract-pool.ts`), stories, videos,
  alerts and the AI
- **`mail/`**: e-mails, through the settings of _Server › E-mail_
- **`game/`**: the game, read from `gamification.yml`
- **`plugins/`**: installed plugins, and the sandbox their server part runs in
- **`test/`**: one `*.test.ts` per module

### Rules across the server

- **Migrations**: a schema change is a new entry at the end of `db/migrations.ts`
- **Outgoing requests**: through `news/fetch-text.ts`, and the SSRF guard for any URL a user gives
- **AI**: through `news/ai-providers.ts`, only from a click, counted in each account's usage
- **One server, no household**: every profile reads on the server as one. `db/server-row.ts` names the one row of
  server settings (time zone, language, AI, the game) that the first-run screens fill
- **Profiles on a device**: `db/reader-scope.ts` keeps the accounts signed in on the device that asks, and
  `ProfileStore.list()` and `get()` give only their profiles and their children's. Every API request starts as
  nobody, so a route that runs before the session check (setup, codes, sign-in) sees no profile at all. Outside a
  request (start-up, nightly jobs, a timer started at boot) there is no scope and they give every profile. Anything
  that reaches other accounts on purpose (sharing, Serveur, deletions, hooks) calls `everyone()` or `find()`, and says
  why. A listener attached during a request keeps that request's scope: it uses `find()` or `everyone()` too
- **Fixed settings**: every limit, duration, rate and size Serveur does not let an admin change is in
  [`config.yml`](../config.yml), read once at start by `fixed-config.ts` (`CONFIG`). Its keys and their kinds are in
  `shared/config-schema.ts`, checked by `shared/config-file.ts`: a missing, unknown or wrong value stops the server at
  start. The web app gets the groups it reads (`shared/config-web.ts`) at build time, through the `virtual:hodi-config`
  module (`web/config-plugin.ts`), and the plugin SDK carries the values it was built with. The file is for developers
  and forks, and a change means a rebuild. A new limit goes there, never as a number in the code

A feed is one row of `sources` for the whole server, fetched once whoever reads it. The server has one catalogue: a
feed's topics, order and adder are its row of `catalog_sources`. Which of them each person reads is their rows of
`my_sources` (`db/my-sources.ts`, through `/api/me/sources/:id`); the app still gets the others as the preferences'
`hiddenSources`. `server/test/account-isolation.test.ts` puts two families on one server and checks, screen by screen, that
neither ever sees what the other holds.

The catalogue offers every source of `sources.yml`, followed or not: one nobody follows yet is a **proposal**
(`/api/sources/proposals`), fetched for the whole server the first time someone adds it, and `news/source-icons.ts`
serves its icon before then (a per-card request never answers 404, which a proxy's ban rules count). Where a database
row shows among the file's topics is `db/source-places.ts`. With _Review sources_ on, a source an account adds waits
in `db/source-review-store.ts` until the admin's answer in _To do_, without the name of who added it. When each
source came into the catalogue, for _New_ and _What's new_, is `db/catalogue-arrivals.ts`: the admin's yes, else the
day it was added; Hodi's own list is never new. The server admin's topic change from a card goes through
`news/catalog-edits.ts`, for everyone who reads the source.

### Accounts and sign-in

Personal accounts live in `users`, and `profiles.user_id` says whose profile is whose. The codes of **I have a code**
are `sign_in_codes`, and a young profile's own device is a row of `profile_devices` with a cookie of its own. The
session cookie holds one token per account signed in on the device, and `http/account-session.ts` reads them all
(`sessionsOf`), finds the one whose profile is open (`sessionOf`) and drops one at sign-out (`cookieWithout`). A trusted
device is a flag on the account's own row in `user_devices` (`http/trusted-devices.ts`).

What opens a profile in _Who's in?_ is decided by `http/profile-guard.ts`: a private profile's password
(`users.private_profile`), the adult's own parental code (`users.parental_code_hash`, only on a device where a young
account is or was signed in, `user_devices.young_here`; the adult's password stands in for a forgotten one) or nothing.
`http/profile-current-routes.ts` checks it. `http/trusted-devices.ts` keeps the browsers that skip a private profile's
password: the `hodi_trusted` cookie, checked against `user_devices.trusted`.

A suspended account (`users.suspended_at`, set from _Server › Accounts_ or by the plugin that made it, never on a
server admin) signs in nowhere and its sessions end, its data kept. `users.last_seen_at` marks the accounts with no
visit for `accounts.inactive_after`.

Every sign-in of an existing account first asks `http/sign-in-check.ts`, which runs each plugin's `checkSignIn` hook.
The server admin's sign-in is never asked, so a broken plugin cannot lock them out.

Every account has its own profile. One without (made by a plugin, or whose profile was deleted) gets it on its first
request after signing in (`http/own-profile.ts`), with the name and colour it had, or the start of its e-mail.

### The Server space

The routes of `#/server` are in `http/server-routes.ts`, behind `requireServerAdmin`. Its totals come from
`db/server-stats-store.ts`, which keeps each finished day's totals for good in `server_days` and `server_day_reads`
(`db/server-day-counts.ts`). Its durations and backup settings come from `server_settings`, and e-mail from
`server_mail`. Everything the server tells its admins goes through `notices/server-notifier.ts`, which first records it
in `server_inbox` (`db/server-inbox-store.ts`, read by _Notifications_), then sends it by e-mail or push as _Alerts_
says. A notice marked `important` stays on top until handled and is not sent twice, such as a code asked for a
forgotten password (`notices/code-request.ts`).

A backup copies the database and the plugins' databases of the same moment. **Restore** sets a copy aside, and the
next start puts it in place, then replays every deletion made since (`db/forget-log.ts`) before anything reads it.

## Web

- **`main.tsx`** and **`App.tsx`**: the entry, then the session's screens in order
- **`api.ts`** and **`api/`**: every call to the server, typed, one module per area
- **`app/`**: the shell, with the sidebar, the bottom bar, the tour and the shortcuts
- **`pages/`** and **`views/`**: the screens and their parts
- **`ui/`**: shared components such as `Button`, `Dialog`, `TextField` and `Toggle`
- **`lib/`**: hooks and helpers for preferences, read state, offline and routes
- **`plugins/`**: loads the active plugins, and `sdk.ts` is what they import
- **`styles/`**: `tokens.css` for colours per theme, `base.css` for fonts and sizes

Colours are CSS variables of `styles/tokens.css`, which change with the theme (Light, Dark, Poudré).\
The layout has three sizes, set in `lib/use-media.ts`:

- **Phone**: up to 600 px, one column and a bottom bar
- **Tablet**: 601 to 1279 px, a single panel
- **Computer**: 1024 px and wider, a sidebar, a list and a reading pane

> [!IMPORTANT]
> Every screen must work at all three. Check one with screenshots at 1440 × 900, 820 × 1180 and 390 × 844.

## Plugins

`plugin-sdk/` builds a plugin folder into a `.hodi-plugin` file, and is also the npm package `@hodi-app/plugin-sdk`.
Its [README](../plugin-sdk/README.md) explains how to write a plugin, and `plugin-sdk/test/hello-world/` is a complete
one that a test builds and runs.

A plugin's server part never runs in Hodi's own engine. `plugins/sandbox/` gives each plugin a worker thread running
QuickJS in WebAssembly, with a memory ceiling, a time limit per call and its own SQLite file.

The main thread answers only what the plugin's `permissions` allow (`plugins/sandbox-requests.ts`), and `http/plugin-routes.ts`
writes its answers itself. Only a signed plugin has its web part served, since that part runs in Hodi's page.

`plugins/catalog.ts` reads the list of [Hodi's plugin registry](https://github.com/leclaudeur/hodi-plugin-registry)
for _Server › Plugins › Available_. A plugin installed from it is downloaded from its GitHub release and checked
against the registry's sha256, then installed like a file.

## Data flow

- **Profiles**: their state lives on the server and is copied in the browser, so the app works offline
- **Sync**: changes go in the background, and the state comes back when the app does, never by polling
- **Offline**: the service worker keeps the last lists and up to 200 opened articles, and drops older versions' files
- **Background**: jobs refresh feeds, shrink pictures, send alerts and make the nightly backup

[← Back to the README](../README.md)
