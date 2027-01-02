# Portfolio — Unified Life-Style App UI Design

Version: 0.5.0 (unified UI refresh; schema release `0.6.0` supports server-saved planner state)
Status: Implemented direction — the web/PWA uses the Life Planner look with top pill tabs on one page.

## 1. Design principles

- Calm, warm, personal workspace (cream paper + editorial serif headings).
- Border-driven surfaces (`1px solid` lines, minimal shadows).
- Rounded cards (`22px`) and pill buttons/navigation.
- Fully responsive; works in light and dark mode.
- Finance and workspace views adopt the same visual language as the Life Planner.
- One page (`/`) with top pill tabs; no separate Life Planner page. Legacy planner screens are preserved as **Workspace → Study & reports**.

## 2. Color tokens

### Light theme (default)

| Token | Hex | Usage |
|---|---|---|
| `--bg` | `#FDFBF7` | Page background |
| `--card` | `#FFFFFF` | Cards, inputs, buttons, dialogs |
| `--ink` | `#2A2623` | Main text, active pills/buttons |
| `--muted` | `#6E645C` | Secondary text, meta, labels |
| `--line` | `#EEE6DC` | Borders, dividers |
| `--soft` | `#F6F1EA` | Hover, chips, tags, progress track |
| `--accent` | `#D98E4A` | Focus ring, selected day, sliders |
| `--good` | `#8DA585` | Progress fill, checkboxes, completed |
| `--bad` | `#C05A4A` | Delete/danger, errors |
| Water | `#8FB8CC` | Water drops tracker |

### Dark theme (`html.dark`)

| Token | Hex |
|---|---|
| `--bg` | `#1C1A18` |
| `--card` | `#262320` |
| `--ink` | `#F3EEE7` |
| `--muted` | `#B3A89D` |
| `--line` | `#3A3530` |
| `--soft` | `#312D29` |

### Fixed accents

| Element | Value |
|---|---|
| Avatar gradient | `#F0B893 → #D9A0A6`, text `#2A2623` |
| Work | `#D98E4A` |
| Fitness | `#8DA585` |
| Self-care | `#D9A0A6` |
| Home | `#E58872` |
| Personal | `#F0B893` |
| Vision card gradient | `#F6D8C2 → #ECD0D5`; alternate `#DBE6D5 → #CFDDE4` |
| Dialog backdrop | `#00000077` |
| Mist / water | `#8FB8CC` |

## 3. Typography

**Fonts**
- Body/UI: `Inter, system-ui, -apple-system, "Segoe UI", sans-serif`
- Headings/display: `Newsreader, "Iowan Old Style", Georgia, serif`

| Element | Size | Weight / line-height | Font |
|---|---|---|---|
| Body | 15px | 400 / 1.5 | Inter |
| Page `h1` | `clamp(28px, 5vw, 42px)` | 600 / 1.2 | Serif |
| Section `h2` | 21px | 600 / 1.2 | Serif |
| Card `h3` | 16px | 600 / 1.2 | Serif |
| `.big` score / number | 56px (44px ≤700px) | 600 / 1.1 | Serif |
| Focus timer | 64px | 600 / 1.1 | Serif |
| Stat value | 30px | 600 | Serif |
| Net worth | `clamp(40px, 6vw, 56px)` | 600 | Serif |
| Brand | 20px | 600 | Serif |
| Note editor title | 20px | 600 | Serif |
| Muted meta | 13px | 400 | Inter |
| Tag | 11px | 400 | Inter |
| Calendar event text | 10px | 400 | Inter |
| Chart labels | 11px | 400 | Inter |
| Buttons / inputs | 15px (inherit) | 400 | Inter |

## 4. Spacing, radii, borders

| Property | Value |
|---|---|
| Content max width | `1080px`, centered |
| Horizontal padding | `16px` |
| Grid gap | `16px` (cards/columns), `12px` (card internals), `8px` (chips/forms), `6px` (tabs) |
| Card padding | `20px` desktop / `15px` ≤700px |
| Row padding | `8px 0`, 1px top border `--line` |
| Border | `1px solid var(--line)` |
| Radius — cards | `22px` |
| Radius — dialogs | `22px` |
| Radius — buttons / inputs | `14px` / `12px` |
| Radius — pills / tags / nav | `999px` |
| Radius — month cells | `12px` |
| Focus ring | `2px solid var(--accent)`, offset `2px` |
| Shadows | None by default; dialog `0 12px 32px #0000001f` (light) |

## 5. App shell

```
┌──────────────────────────────────────────────────────────────┐
│ ◉ Avatar/Name        …  Saved ✓  EN▾  ◐  ⚙  Sign out        │  header (sticky)
├──────────────────────────────────────────────────────────────┤
│ ( Overview )  Plan  Wellbeing  Money  Notebook  Workspace  Assistant │  primary tabs (pills)
│ Today  Calendar  Work  Goals  Vision Board                     │  secondary tabs (pills)
├──────────────────────────────────────────────────────────────┤
│ Banner (errors / notices / sample-data hint)                 │
│ Content area — page title + cards                            │
└──────────────────────────────────────────────────────────────┘
```

- Header: 36px gradient avatar, user/planner name, save status (`Saved ✓`), language select (EN / हिं / ES), dark-mode toggle `◐`, settings `⚙`, Sign out. Sticky with page background.
- Phone (≤700px): the header shows the name and one `⚙` button. It opens a menu with Language, Dark mode, Settings and Sign out, which closes on a choice, an outside tap or Escape.
- Primary tabs: pill buttons; active = `--ink` background with `--bg` text. On phones (≤700px), all seven are visible in a two-row bottom bar with ≥44px targets, no horizontal scrolling.
- Secondary tabs: same pill style, shown for the active group. Horizontally scrollable on mobile.
- Login: centered cream card, brand mark, username/password, Sign in button.
- Hash routing selects the view; the home route is `#overview`, and the secondary pill bar is hidden for Overview, Notebook and Assistant. Stale async responses are ignored after newer navigation. `/life.html` redirects to `/#today` for old bookmarks and uses no inline script (CSP-compatible).

### Routes and tabs

These route IDs are the actual `#` hash routes implemented in `life-app.js` and rendered by `life-views.js`, `portfolio-views.js` and `study-views.js`.

| Primary | Secondary tabs (hash route IDs) |
|---|---|
| **Overview** | Overview (`overview`, default home with quick actions and summary widgets) |
| **Plan** | Today (`today`), Calendar (`calendar`), Work (`work`), Goals (`goals`), Vision Board (`vision`) |
| **Wellbeing** | Fitness (`fitness`), Self-care (`selfcare`), Groceries (`groceries`) |
| **Money** | Money (`money`, monthly budget), Bank accounts (`bank`), Stocks (`stocks`), Crypto (`crypto`), Crypto staking (`staking`), Mutual funds (`fund`), Loans (`loans`), Legacy investments (`legacy-investments`), Money to receive (`legacy-receivable`), Money to repay (`legacy-payable`), Other assets (`legacy-asset`) |
| **Notebook** | Notebook (`notebook`, merged Notes + links) + Password vault button (experimental) |
| **Workspace** | Family sharing (`family`), Profile (`profile`), Import / export (`workbooks`), API connections (`connections`), Study & reports (`study`) |
| **Assistant** | Assistant (`assistant`, shared session chat with Overview) |

Plan/Wellbeing views persist their unified planner document via `/api/planner/state` with optimistic version checks. Workspace → Study & reports uses the legacy `/api/planner/*` endpoints. Money and Workspace views use the corresponding `/api/finance/*`, `/api/entries`, `/api/notes`, `/api/sharing`, `/api/profile`, `/api/workbooks/*` and `/api/connections/*` APIs.

## 6. Components

### Buttons

| Variant | Style |
|---|---|
| Default | `--card` bg, 1px `--line`, radius 14px, padding `8px 14px` |
| Primary / `.on` | `--ink` bg, `--bg` text |
| Ghost | transparent, `--ink` text, padding `4px 9px` |
| Danger | border `--line`, text `--bad` |
| Hover | background `--soft` |
| Active tab | `--ink` bg, `--bg` text |
| Disabled | 0.7 opacity, not-allowed cursor |

Minimum interactive target: 44×44 CSS px. Visible text is at least 14px. Add and Save use the primary treatment; Edit and Cancel are secondary; Delete uses the danger treatment. Keep action names consistent and translate the labels with the existing locale dictionary.

### Cards
- `background: var(--card)`, border `--line`, radius 22, padding 20 (15 mobile).
- `.head`: flex space-between, wraps; left title + muted note, right controls/chips.
- Empty state: muted centered message.

### Inputs, forms, dialogs
- Inputs/selects/textareas: card background, `--line` border, radius 12, padding `9px 11px`.
- Labels: 14px / 600, gap 4px. Required marker `*` in `--bad` (`.requiredStar`).
- Checkbox target 44×44px, accent `--check`; range accent `--focus`; color minimum 44×44px.
- Dialog: width `min(460px, 100% - 24px)`, max-height 90vh, radius 22, padding 22, backdrop `#0007`. Wide forms allowed up to `min(760px, 100% - 24px)`.
- Forms stack fields; `.formError` / `#vaultError` in `--bad` 13px.

### Rows and lists
- `.row`: flex center, gap 10, padding `8px 0`, top border `--line`.
- Done rows: strikethrough title + muted.
- Ghost actions `✎`, `×` on the right.

### Tags, bars, metrics
- `.tag`: 11px pill, `--soft` bg, 4px left border in category color.
- `.bar`: 8px height, radius 9, `--soft` track, `--good` fill.
- `.calcGrid`: responsive grid `repeat(auto-fit, minmax(145px, 1fr))` gap 12.
- `.miniMetric`: `--soft`/card surface, radius 14, padding 14–16, small muted label (capitalized), strong value 20px serif; `.heroMetric` = ink background with cream text.
- Module record card (`.financeCard`): title 16–18px serif, meta muted 13px, details row, calculated metric grid, Edit ghost button for owner.

### Life views (carried over)
- **Today**: hero date/day label + big day score, week strip (7 equal cells), schedule checklist cards, water drops (`#8FB8CC`), supplements, 1–5 mood/energy scales, Work/Fitness/Self-care summary cards, Coming up, Tasks & reminders inline add, Habits weekly grid.
- **Work**: top-3 daily tasks with star toggle, focus timer (64px serif, 15/25/45/60 min chips, Start/Pause/Reset), project cards with progress bars and inline add.
- **Calendar**: month grid (7 cols, min-height 72px cells, today 2px accent border, event bars with category color, `.other` muted) / week grid (min 130px columns); Month/Week toggle; add event form; month event list.
- **Groceries**: category checklist (Produce/Dairy/Pantry/Other) + week meal-plan table inputs.
- **Self-care**: morning/evening routine cards with progress, supplements list, mood/energy weekly table.
- **Fitness**: 3 stat cards, weekly workout log with inline add, 8-week bar chart (130px tall, max bar 34px).
- **Money**: month navigation, Left/Income/Spent stat cards, budget bar, expenses list + category breakdown bars, bills checklist.
- **Goals**: goal cards with % big, range slider, milestones; deadline countdown.
- **Vision Board**: 4-column mosaic (rows 160px; `.tall` spans 2 rows, `.wide` spans 2 columns; mobile 2 cols), image cover + caption pill.
- **Assistant**: on-device command chat (bubbles bot `--soft` / me ink), suggestion chips, input.

### Notebook (merged Notes + Notebook)

```
┌───────────────────────────┬────────────────────────────────┐
│ Notebook      [Password vault]                             │
│ [New note]  [Search…]     │  [Title input — serif 20px]    │
│ ● Pinned note    2h ago   │  ┌──────────────────────────┐  │
│ ○ Another note   yest.    │  │ Textarea min-height 320  │  │
│                           │  └──────────────────────────┘  │
│                           │  [Pin] [Link task▾] [Link topic▾] │
│                           │  [Link goal▾] [Delete]          │
│                           │  Last edited …      Saved ✓     │
└───────────────────────────┴────────────────────────────────┘
```

- Two-panel grid: `280px minmax(0, 1fr)`, gap 16; stacks to one column ≤700px.
- Left: primary **New note**, search input, note buttons full width left aligned ellipsis; active note ink bg; pinned first, then `updated_at` DESC.
- Right: title input, body textarea, auto-save debounce (700 ms; `POST /api/notes` then `PUT /api/notes/{id}`), Pin toggle, optional links to old-planner Task/Topic/Goal via `PUT /api/notes/{id}/links`, Delete confirm, last edited + global save indicator.
- Shows **Password vault** button (experimental, off by default; client-side Web Crypto).
- Same `personal_notes` table as the previous Portfolio Notes dialog — no data migration.

### Finance & Workspace views (Life style)
- **Overview** uses the compact [widget layout](#overview-widgets) below. Plan → Today also contains a filterable list across dates and categories.
  - **Dashboard widgets**: a semi-circle **Wellbeing gauge** (overall balance plus selectable Mood, Energy, Water and daily Routines wedges), an **Assistant chat** panel reusing the on-device assistant and sharing the browser-session conversation with the standalone Assistant tab, a **Today** pulse (plan progress, wellbeing meters, next items), a **Budget** donut with month navigation and category legend, and **Recorded assets** donut with currency tabs when multiple currencies exist. Chat history is session-only (never persisted); assistant-created tasks/groceries still save through the planner.
  - **Safe local interactions**: quick toggles for tasks, schedule blocks, goal progress/milestones, routines, supplements, habits, workouts and groceries; task filter (All / Open / Done); details search; Expand all / Collapse all; Budget month navigation; chart segment and legend click to focus a slice; quick jump links. No inline add/edit forms and no schema changes. SVG charts expose `role="img"` with labels and the legend uses real buttons with `aria-pressed`.
- **Finance modules**: title + Add button, Family sharing link, record cards with edit for owner, add/edit dialog with module fields, Calculate preview, Save/Delete.
- **Legacy categories**: Legacy investments / Money to receive / Money to repay / Other assets — Family sharing link, list cards, add/edit record dialog.
- **Family sharing** uses the existing Workspace tab, theme variables and cards. Show recipient and section choices beside the invitation form on wide screens. Stack the forms on narrow screens. System overview replaces personal navigation for administrative sessions.
- **Profile**: inline card with name, email, phone, ISO country, currency; note on no FX conversion; Save profile.
- **Import / export**: export card (mode select, module checkboxes, optional fields input, Download XLSX) and import card (XLSX file input, Preview file, preview rows/errors, Confirm import valid rows).
- **API connections**: connection cards with status meta, Add/Edit/Delete, provider actions (Zerodha login link/authorize, CoinGecko fetch price, Test / fetch snapshot with Review and add), credentials masked.
- **Study & reports**: legacy planner tabs (Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports) using existing `/api/planner/*` endpoints, Life-styled.

## 7. States & feedback

| State | Visual |
|---|---|
| Saving | `…` muted |
| Saved | `Saved ✓` |
| Save failed | `Not saved` + banner note with Reload |
| Conflict (409) | Banner: changed on another device; Reload |
| Error | Banner `.note` / inline `.formError` in `--bad` |
| Empty | Muted centered text inside a card |
| Hover | background `--soft` |
| Focus-visible | 2px accent outline, offset 2px |

## 8. Responsive

| Breakpoint | Behavior |
|---|---|
| >1080px | 1080px centered content, multi-column grids, Notebook 2-pane |
| ≤700px | Card padding 15px; `h1`/`.big` shrink; Notebook stacks; Vision board 2 cols; month cells 52px with event text hidden to 6px color bar; top tabs scroll horizontally; header wraps |

## 9. Accessibility
- `lang` updates with language; icon buttons have `aria-label`.
- Dialogs use native `<dialog>` + `showModal()`.
- Text is always set as text (never HTML) via `h()`.
- Reminder/status messages use `role="status"` / `role="alert"`.
- Contrast: ink on bg passes in both themes; muted reserved for secondary text.

## 10. Files
- `backend/src/main/resources/static/index.html` — unified login + shell
- `life.css` — unified theme (absorbs needed old finance/dialog styles)
- `life-core.js`, `life-views.js`, `portfolio-views.js`, `study-views.js`, `vault.js`, `life-app.js`
- `life.html` — redirect to `/#today`
- `portfolio.webmanifest`, `portfolio-worker.js`, `install.js`, `icons/` — PWA assets
- Old `style.css`, `app.js`, `modules.js`, `planner.js` retired

## 11. Sample mockup
**Layout follows the mock:** quiet header controls; on Today, one card holds the day label, date, score and week strip, with schedule and trackers side by side on wide screens. A group with one view has no secondary pills. On phones, Calendar navigation is one row and Money shows Income and Spent side by side.

[`docs/mockups/life-ui-sample.html`](mockups/life-ui-sample.html) is a standalone visual preview (no backend) of the top tabs, Today view and Notebook view.

## 12. Related diagrams
- [Unified navigation](diagrams/navigation.mmd)
- [Integrated Life Planner](diagrams/portfolio-life-planner.mmd)
- [Application architecture](diagrams/portfolio-architecture.mmd)


## 13. Cross-platform UI update (28 December 2026)

Implemented in Phase 1–2 commits on `main`:

- Shared design tokens in Flutter (`flutter/lib/core/theme/portfolio_theme.dart`) mirroring the web CSS variables, with light and dark themes following the system setting.
- Typography: Newsreader display, Inter UI, Noto Serif/Sans Tamil fallbacks. The web app serves these fonts itself from `/fonts/` (the CSP blocks outside stylesheets); Flutter declares the families with platform fallbacks until font files are bundled.
- Adaptive shell (`flutter/lib/core/widgets/app_shell.dart`): bottom navigation bar under 700px, navigation rail at 700px and above. Five destinations in the same order everywhere: Home, Plan, Money, Notes, More.
- Web/PWA: primary navigation becomes a fixed bottom bar under 700px with 44px minimum targets.
- Home: greeting, dark net-worth hero card from recorded totals, module tiles, quick-add bottom sheet (Task, Money record, Note, Bill reminder).
- Shared empty-state and error-banner components with retry.

Full plan and remaining phases: `docs/UI-UX-Cross-Platform-Plan.md`.
Figma file: Portfolio — Cross-Platform UI/UX (Overview screens for iOS, Android, Desktop/Web, plus design tokens board).

- Phase 3–5 additions: Money bar/donut charts in Flutter, web chart/hero/module-tile styles, login headline parity, Notes empty/error states, calendar and state styles, stronger focus ring and reduced-motion support on web.
- Remaining verification: bundled Flutter font files, per-platform screenshots, and confirmed green CI/Advanced QA on the UI commits.

### Overview widgets

Use the existing card, typography, colour tokens and 16px grid gap. Place Quick add and search across the available width. Above 900px pair Today with Assistant, Due soon with Money, Budget with Wellbeing, and Goals with stacked Learning and Notes cards. At 900px and below use a single column with Assistant last. The Assistant shortcut scrolls to the conversation and focuses the input. Use at least 44px targets, including the labels around compact checkboxes. The chart legends provide button alternatives to tapping small segments.

Today uses four selectors with completed and total counts. The list shows unfinished items first. Long lists scroll inside the card. Search opens the matching destination and selects the relevant date when available. Search is limited to the requested record types and does not index notes, the vault or other members' workspaces. Empty cards distinguish missing data from failed requests.

#### Destinations after removing All details

| Former content or action | Where to find it |
| --- | --- |
| Today schedule and task checkboxes | Overview → Today, or Plan → Today |
| All tasks, dates, categories, priority, project, completion and status filters | Plan → Today → All tasks. All, Open and Done work independently of the selected day. |
| Project counts and work tasks | Plan → Work |
| Calendar events with date, time and category | Plan → Calendar, with upcoming events also in Due soon |
| Goals, deadlines, progress sliders and milestone checkboxes | Plan → Goals. Overview shows three active goals with progress bars. |
| Vision cards, text and images | Plan → Vision Board |
| Habit logging and weekly grid | Overview → Today → Habits and Plan → Today |
| Routine checkboxes, supplement doses, times and intake | Wellbeing → Self-care. Routine checkboxes also appear in Today. |
| Mood, energy and water by day | Wellbeing → Self-care weekly table. Edit water in Plan → Today. |
| Workout counts, minutes and completion | Wellbeing → Fitness with week navigation |
| Grocery status, quantities, categories and meal history | Wellbeing → Groceries with week navigation |
| Currency totals, module breakdown, missing values and overlap warning | Overview → Money. Select a currency and expand Recorded assets. |
| Loan payment, loan maturity and staking maturity reminders | Overview → Due soon, linked to Loans and Crypto staking |
| Expense history, income, budget, monthly cash remaining, subscriptions and paid months | Money → Money with month navigation. Overview → Budget shows the budget remaining. |
| Account values, calculations, details and owner edits | Money → Bank accounts, Stocks, Crypto, Crypto staking, Mutual funds or Loans |
| Legacy amounts, invested value, platform, owner, notes, due date, marker and owner edits | Money → Legacy investments, Money to receive, Money to repay or Other assets |
| Sharing | Family sharing opens the existing Workspace page. There is no scope switch. |
| Assistant messages, suggestions, clear and planner actions | Overview → Assistant and the standalone Assistant tab share the session. |
| Search, jump links and folding | Search tasks, events, goals and money records from Quick add. Widget links open full pages. Expand all and Collapse all retired with the detail panels. |

### Web easy-UI Phase 1

- Work project progress and lists include all linked tasks across dates and categories. Deleting a project unlinks its tasks rather than deleting them.
- Money shows recorded assets, liabilities, confirmed loan balances and net worth for each currency. Loans are a subset of liabilities; never subtract again. Missing confirmed amounts are not recorded, not zero.
- Due soon displays the exact date and calendar-day countdown (overdue, due today, remaining).
- All destructive delete and Clear checked actions require confirmation; reversible check-offs do not.
- Assistant remains available at `#assistant` and shares chat with Overview. At 320px all seven main navigation buttons fit in two rows.

### Easy UI Phase 2 — shared interactions (web)

- Preserve all existing route layouts and the seven primary tabs. At 320px wrap whole navigation buttons, never split label words; maintain 14px text and 44px targets. Other controls may wrap and calendar strips may scroll internally; no whole-page horizontal scrolling.
- At widths up to 480px, keep the Money and Budget donut centre at 14px with a single currency code or percentage. Show the complete label and selected segment’s exact amount below the chart; without a budget, show spending below the ring. In Overview Today, put time and category beneath the task title, and keep all three Quick add buttons on an unbroken line at 320px.
- On web startup, an existing session is validated before showing private data. A network or non-401 server error uses the existing login-card styling, a localized heading/status, Retry and Sign out, and the public privacy link. Retry is a fresh authenticated read; no duplicate sign-in or write. Keep the selected language as a non-secret tab-local preference to translate recovery before the planner loads.
- Translate screen labels, status and errors in Hindi and Spanish. Unchanged built-in task/event category labels are localized everywhere they appear; settings retain the stored editable category names, and custom names and IDs are preserved. Overview uses the compact “Search records” placeholder while retaining the full localized search scope as its accessible name. Search matches both stored and localized built-in labels. Localize the Bills legend, study minutes and the recorded-totals warning. User-authored records, identifiers, API enum values and unknown technical diagnostics stay unchanged. The Assistant examples send English commands; its guidance and built-in replies are translated without changing the command parser. Login copy uses the browser language before sign-in, or the last language selected in the session.
- Use visible 3px focus outlines, contrast-safe semantic control borders, native labeled dialogs, and keyboard-operable header navigation. Announce loading and save status using accessible status regions.
- Display Saved only after acknowledgement. While a write is outstanding, disable repeated submissions. A failed read or versioned planner save may offer Try again; an uncertain create is not replayed. Refresh and inspect the record list before submitting a new request.
- Validate English, Hindi and Spanish, both themes, keyboard behavior and every route at 320px in the authenticated browser tests. Sample-only screenshots are generated by QA. Hosted gates remain required.

### Password recovery (proposed)

Use the existing sign-in card style, labelled email/code/password fields, keyboard focus on entry/back, one primary reset button, generic status messages after server confirmation, and localized English/Hindi/Spanish strings. Never show whether a particular email is registered. Test at 320px and desktop.

## Account deletion and public privacy (unreleased)

Workspace → Profile includes a separate danger card with non-secret export, irreversible-action and backup warnings, typed DELETE confirmation and either password verification or a fresh Google authorization redirect. No ordinary sign-out request follows deletion. The public privacy page (`/privacy.html`) is linked from login, sign-up and Profile; its language selector supports English, Hindi and Spanish, and its theme control reuses the light/dark tokens. Keep all owner/provider/region/retention values as explicit placeholders until approved. Use 44px targets, readable text, visible focus and stacked/wrapping actions at 320px.
