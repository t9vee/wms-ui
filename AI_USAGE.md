# AI usage

## Tools

- **Claude (Anthropic), via claude.ai with code-execution tools**: used for planning, implementing the Django API, the React UI,
  the API unit tests, the Playwright suite, and drafting `README.md`, `DESIGN.md` and this file.
- No other AI tools are claimed here.

## What the AI did

| Area | AI contribution |
| --- | --- |
| Interpretation | Read the brief and produced the design decisions recorded in `DESIGN.md` (data model, roles, validation, history definition) |
| API | Models, partial unique/check constraints, services, DRF views/permissions, token auth, `seed_demo`, migrations |
| UI | Pages, components, polling hook, auth/toast contexts, responsive layout |
| Tests | 44 Django tests (API repo) and 14 Playwright end-to-end tests |
| Docs | First drafts of all three documents |

## How the output was checked

Everything below was actually run, not just generated:

- `python manage.py check` and `python manage.py test`: **44 tests passed**, covering role gates, validation, conflicts, unload rules,
  history maths, token expiry/revocation, user-admin protections and seed idempotency.
- A smoke test of the real server: fresh SQLite -> `migrate` -> `seed_demo` (run twice) -> `runserver` -> login, list, load, unload,
  dashboard and a 403 via `curl`.
- `tsc -b` (type-check), `oxlint`, and `vite build` for the UI.
- `npm test` against the running UI + API: **14 Playwright tests passed** (35.5 s). The first runs did **not** pass; see corrections.
- The Playwright run used an installed Google Chrome (`PLAYWRIGHT_CHROMIUM_EXECUTABLE`) because the development sandbox could not
  download Playwright's Chromium. It has not been run on bundled Chromium by the AI.

## Concrete corrections made during verification

1. **Test-id collision (found by Playwright):** the details panel used `data-testid="cell-panel"`, which also matched the `cell-*`
   selector for grid cells (26 matches instead of 25). Renamed the panel to `location-panel`.
2. **UI copy bug:** the role-change toast read "is now a auditor". Reworded to "Role for X changed to auditor".
3. **Test flakiness by design:** assertions on `toast-success` failed under Playwright strict mode when two toasts were on screen.
   Added a `successToast(page, text)` helper that matches by text.
4. **Test logic bug:** one test navigated to `/users` and then asserted on a map cell. Added a navigation back to `/` first.
5. **Lint findings:** React `set-state-in-effect` warnings were resolved by remounting dialogs with `key` and reusing the polling hook
   for the user list instead of resetting state in effects. The dashboard route was lazy-loaded to avoid a 700 kB main bundle.
6. **Environment finding:** Playwright's browser download was blocked by the sandbox network policy. The workaround (an optional env
   var pointing at a local Chrome) was added to the config; it is not required elsewhere.

7. **Mobile layout bug (reported by the candidate from a phone screenshot):** on a phone the dashboard was wider than the screen (a wide table inside a CSS grid stretched the whole page, and the chart's date labels overlapped). The earlier mobile test only covered the map page, so it missed this. Fixed by letting the grid column shrink (`minmax(0,1fr)` and `min-w-0`), showing pallets as cards below the `sm` breakpoint, and shortening the chart labels. Added a Playwright test that checks the dashboard has no sideways scroll at 375 px; it fails on the old code (at its pallet-card assertion) and passes on the new code. A phone-sized screenshot was also inspected by eye.

## Remaining uncertainty

- Not verified on the hosted deployment (done by the candidate after deploying), on Firefox/WebKit, on Windows, or on a managed PostgreSQL instance.
  The PostgreSQL code path (`DATABASE_URL`, row locks) is standard Django but was not executed by the AI.
- Behaviour under heavy concurrent writes was reasoned about (row locks plus unique indexes) and tested sequentially, not load-tested.
- Assumptions that the brief leaves open (pallet barcode uniqueness among in-stock pallets, admin accounts being read-only in the app,
  Asia/Kolkata day boundaries) are documented in `DESIGN.md` and are judgement calls.

## Candidate's own review

I used Claude extensively to assist with planning, developing, testing and documenting this Warehouse Management System.
My primary contributions included setting up the GitHub repositories, configuring the Neon database, deploying the Django backend on Render and the React frontend on Vercel, and configuring the environment variables.
I personally explored the deployed application, tested its functionality and identified a mobile responsiveness issue in the auditor dashboard. I shared the issue and verified the subsequent fix.
Through this project, I gained practical exposure to full-stack application development, REST APIs, database integration, role-based access control, deployment and testing.
I understand that AI-generated code needs to be reviewed and verified. I am continuing to study the implementation and design decisions so that I can confidently explain the application and its functionality during the technical interview.
