# Design

## 1. Interpreting the brief

A 5x5 grid (columns A-E, rows 1-5). **A1 is the transfer point** and never stores anything; the other **24 cells are
storage**, one pallet each. Operations are instantaneous (no shuttle simulation). A **pallet is "in stock" until it is
unloaded**; unloading returns it to A1 and removes it from stock.

Three roles: **Admin** (everything), **Auditor** (read-only: map, pallet details, shuttle, dashboard), **Technician**
(map, shuttle, load/unload). All roles see the map, pallet details and shuttle page.

## 2. Architecture

```
React SPA (Vite)  --JSON/HTTPS, Bearer token-->  Django + DRF  -->  SQLite (local) / PostgreSQL (hosted)
```

**API (`wms` app):** `User` (custom, with `role`), `AuthToken`, `Location` (25 rows), `Pallet`, `Shuttle`.
Business rules live in `services.py` (load, unload, dashboard maths); views only authenticate, authorise, validate and delegate.

**Data model.** `Location(code PK, column, row, is_transfer_point)`. `Pallet(pallet_number, barcode, item_name, quantity,
location FK, loaded_at/by, unloaded_at/by)`. A pallet is *stored* while `unloaded_at IS NULL`.
Unloading **stamps** `unloaded_at` instead of deleting, so history is real and auditable. Usernames are copied onto
the pallet (`loaded_by_name`) so deleting a user never erases who did what.

**UI:** pages (`Map`, `Shuttle`, `Dashboard`, `Users`, `Login`) over a small API client (`lib/api.ts`), an `AuthContext`,
a toast context and a `usePolling` hook. Components are hand-written with Tailwind; the modal uses the native `<dialog>`
element (focus trap, Esc, inert backdrop for free).

## 3. Permissions

Enforced **on the backend** by DRF permission classes that read the role from the database on every request, so changing
or removing someone's access is immediate. The UI mirrors the rules (hidden buttons/links, "no access" page) but is never the
only guard; the Playwright suite checks both layers.

| Endpoint group | Admin | Auditor | Technician |
| --- | :-: | :-: | :-: |
| Map, pallet details, shuttle | yes | yes | yes |
| Load / unload | yes | no (403) | yes |
| Dashboard | yes | yes | no (403) |
| User administration | yes | no | no |

Unauthenticated requests get 401.

## 4. Authentication

Login returns an opaque random token. The database stores only its **SHA-256 hash**; each login makes a separate session
row, so logging out one device does not end another. Tokens expire (default 7 days), and are revoked on logout, password
reset and deactivation. Deactivated users are rejected even with a valid token. Login is rate-limited per IP.

*Trade-off:* the token sits in `localStorage` so a reload keeps you signed in. That is readable by any injected script
(XSS). The alternative (HttpOnly cookie sessions) needs CSRF handling and same-site hosting; for a small internal tool with
no user-generated HTML rendering I chose the simpler option, and React escapes output by default.

## 5. Validation and failure handling

| Case | Behaviour |
| --- | --- |
| Pallet number | 1-32 chars, letters/digits/`-`/`_`, stored upper-case; **unique among pallets in stock** |
| Barcode | 1-64 chars, letters/digits/`.`/`-`/`_`; **unique among pallets in stock** (assumed to label one pallet) |
| Item name | 1-120 chars, no control characters |
| Quantity | whole number 1-100,000 |
| Destination | must exist, must not be A1, must be free |
| Same pallet number / barcode after unload | allowed again (the old row is history) |
| Unload an empty cell, or twice | 409 `location_empty`, UI refreshes |
| Two users target the same cell | one wins; the other gets 409 and the map refreshes to the truth |

Defence in depth against races: the service locks the location row (`SELECT ... FOR UPDATE` on PostgreSQL; SQLite uses
`BEGIN IMMEDIATE`, serialising writers) **and** partial unique indexes make a double-booked cell, pallet number or barcode
impossible at the database level. Check constraints also forbid quantity <= 0, a pallet at A1, and unloaded-before-loaded.
Operations are atomic. Every error is shaped `{detail, code, fields?}` so the UI can show field-level messages.

The UI validates the same rules before submitting (fast feedback) but treats the server as the authority and shows its
messages. The load dialog disables occupied cells; the unload action needs an explicit confirmation naming the pallet.

## 6. Live updates

The map polls `GET /api/locations/` every **3 s** (requirement: within 5 s) while the tab is visible, and again on focus
or visibility change. Requests never overlap. After the user's own operation the response carries the new warehouse
snapshot, so their screen updates instantly. Snapshots carry `server_time`; an older response never overwrites a newer one
(e.g. a slow poll finishing after an operation). If polling fails, the last good map stays visible with a warning.

*Trade-off:* polling is simple, stateless and cheap at this scale; WebSockets/SSE would cut latency but add infrastructure
the free hosting tier handles poorly.

## 7. The historical chart

**Definition:** for each of the past seven calendar days (Asia/Kolkata), *occupied* = number of pallets in stock at
**23:59:59 that day**, computed from each pallet's `loaded_at` / `unloaded_at`: in stock at time *t* means
`loaded_at <= t` and (`unloaded_at` is null or `unloaded_at > t`). *Free* = 24 - occupied. **Today's point is the live count
right now**, so the last bar always equals the map.

**Relation to current state:** there is no separate snapshot table that could drift. History and the present come from the same
rows, so real operations automatically extend the history. `seed_demo` creates 14 synthetic pallets with backdated timestamps
(10 still in stock, 4 unloaded), giving the reproducible series `3, 5, 7, 8, 9, 10, 10` (oldest to today). The chart's data is
also available as a table for accessibility and testing. *Limitation:* if the seed runs once and the app is used days later, older bars
shift out of the window as time passes (they are not re-synthesised).

## 8. Seed and reproducibility

`migrate` creates the 25 locations and the shuttle (structural data). `seed_demo` creates/updates the three demo accounts from
`EVAL_*` variables and creates the sample pallets once. It is idempotent: no duplicate accounts, no re-creation of an
unloaded sample pallet, no changes to non-demo data. There is intentionally no destructive reset.

## 9. Mobile and accessibility

Layout is mobile-first: the grid is fluid with >= 56 px tap targets, panels stack under 1024 px, tables scroll horizontally
inside their card, and the details panel scrolls into view after selecting a cell. State is never colour-only: cells carry
text (`FREE` / `OCCUPIED` / `TRANSFER`) and glyphs, A1 is hatched with a dashed border, and each cell has a descriptive
`aria-label`. Form errors are announced (`role="alert"`), dialogs are real `<dialog>`s, and motion respects reduced-motion.

## 10. Assumptions

- One shuttle; its status and battery are display-only.
- Pallet records are kept forever for audit; only "in stock" pallets appear on the map.
- Admins manage auditor/technician accounts; **admin accounts are protected** (not creatable, editable or deletable via the API), which
  also guarantees the system can never lose its last admin. Admins are created by the seed or `createsuperuser`.
- "Remove user access" is offered two ways: deactivate (reversible, keeps the account) and remove (deletes it; audit names stay on pallets).
- Day boundaries use the warehouse time zone (`TIME_ZONE`, default Asia/Kolkata), not each viewer's.

## 11. Trade-offs and deferred work

- No WebSocket push, no pagination on the pallet table (24 rows max), no CSV export.
- No self-service password change, MFA or account lockout beyond the login rate limit.
- Shuttle faults do not block operations (status is not editable in the app, so a blocking rule could not be recovered from in the UI).
- No audit-log screen beyond "recent activity" (derived from pallet rows) on the dashboard.
- Playwright covers Chromium only and one shared warehouse sequentially; no load or soak testing.
- Hosted free tiers sleep after idle; cold start up to ~1 minute.
