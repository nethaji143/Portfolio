# Portfolio — Cross-Platform UI/UX Update Plan

Status: Proposed plan, written 28 December 2026. No UI code changes are included in this document.
Scope: iOS, Android (APK), macOS, Windows (EXE) and Web (PWA + Flutter web).
Baseline audited: `main` at `4d7602e`, web UI in `backend/src/main/resources/static/`, Flutter client in `flutter/lib/`, design direction in `docs/UI-Design.md`.

## 1. Goal

One recognisable Portfolio experience on every platform: same visual identity, same destinations, same core flows — with layout and interaction adapted to phone, tablet, desktop and browser. The update restructures navigation and hierarchy; it does not rebrand the product or change business rules, APIs or data.

Success looks like:

- A user moving between phone, Mac/Windows and web finds the same five destinations in the same order with the same names.
- Home answers three questions in one screen: How am I doing? What needs me today? What is due soon?
- Adding a task, money record or note takes at most two taps/clicks from anywhere.
- Every interactive element is at least 44px tall on touch devices; body text is at least 14px; secondary text meets WCAG AA contrast in light and dark themes.
- Light and dark themes exist and match on web and Flutter.

## 2. Current state (audit summary)

### Web / PWA (`index.html`, `life.css`, `life-*.js`, `portfolio-views.js`, `study-views.js`, `vault.js`)

Strengths to keep:

- Calm cream/paper identity, serif display headings, 22px rounded cards, pill navigation.
- Design tokens as CSS variables, with a dark theme (`:root.dark`).
- Responsive grids, visible focus rings, installable PWA shell, clean login screen.

Problems:

1. Pre-Phase-1 navigation overload: six primary groups (Overview, Plan, Wellbeing, Money, Notebook, Workspace), most with 5–6 sub-tabs, rendered as two horizontally scrolling pill rows. Finding a screen means remembering which group hides it.
2. Overview has no hierarchy: planner, wellbeing and money detail are combined, so nothing reads as "do this first".
3. No global quick-add and no global search; every create action lives inside its section.
4. Small targets and text: sub-nav 13px, tags 11px, calendar text 10px.
5. Crowded header: save state, language, dark mode, settings and sign out compete in one row.
6. Loading, empty, error and saved states are inconsistent between views.

### Flutter client (`flutter/lib/app`, `core`, `features/{auth,home,finance,planner,notes}`)

Strengths to keep:

- Feature-first structure with committed runners for Android, iOS, macOS, Windows and web.
- One codebase already serves all native platforms.

Problems:

1. Visual mismatch with web: default green Material seed (`#315949`, background `#f3f5f2`) versus the web cream/orange/serif identity. No dark theme.
2. Almost no shared components: only `core/widgets/form_fields.dart`. Screens repeat layout, spacing and dialog patterns.
3. Dense single-file screens with modal dialogs for editing — acceptable on desktop, cramped on phones, where bottom sheets and full-screen editors fit better.
4. Navigation does not adapt: no bottom bar on phones, no rail/sidebar on macOS/Windows, no keyboard shortcuts or window-resize behaviour designed in.
5. Money formatting, empty states and error presentation differ from web.

## 3. Design system (shared)

Create one token set, expressed twice: CSS variables for web, a Dart theme for Flutter. `docs/UI-Design.md` remains the source of truth and is updated in the same change as any token change.

### Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| bg | `#FDFBF7` | `#1C1A18` | Page background |
| card | `#FFFFFF` | `#262320` | Cards, inputs, dialogs |
| ink | `#2A2623` | `#F3EEE7` | Primary text, active nav |
| muted | `#6E645C` (darkened from `#7A716A` for AA on bg) | `#B3A89D` | Secondary text |
| line | `#EEE6DC` | `#3A3530` | Borders, dividers |
| soft | `#F6F1EA` | `#312D29` | Chips, hover, progress track |
| accent | `#D98E4A` | `#E2A05E` | Focus ring, quick-add, selected day |
| good | `#6F8A66` (darkened from `#8DA585` for text use) | `#A8BFA0` | Progress, completed, positive |
| bad | `#B44A3A` | `#D98A7A` | Danger, errors, negative |

Category accents (Work, Fitness, Self-care, Home, Personal) stay as documented in `docs/UI-Design.md`.

### Typography

- UI/body: Inter with system fallbacks; minimum body size 14px, meta 12.5–13px, nothing below 12px except chart axis labels.
- Display: Newsreader/Georgia serif for page titles, big numbers and brand, as today.
- Flutter: bundle or fall back to platform serif for display and platform sans for UI until fonts are bundled; sizes mirror the web scale (title 28–42, section 21, card 16, body 15).

### Shape, spacing, elevation

- Card radius 22px, input/button radius 14px, pills fully rounded.
- 4px spacing scale; 16px page padding on phone, 24px on desktop; content max width 1080px on web, equivalent constraint in Flutter desktop.
- Border-driven surfaces, minimal shadow, as today. One elevation level reserved for sheets, menus and the quick-add button.

### Components (build once per stack, same names and behaviour)

App shell, destination nav (bottom bar / rail / sidebar / top tabs), quick-add sheet, search field, card, section header with action, list row (check, title, meta, tag, trailing value), stat block, progress bar, tag/chip, primary/ghost/danger buttons, text/select/date/amount fields with inline validation, empty state, loading skeleton, error banner with retry, toast/snackbar, confirmation dialog, bottom sheet editor (mobile) / dialog editor (desktop).

## 4. Information architecture

Five destinations everywhere, same order and labels:

1. **Home** — greeting, net-worth snapshot, today list, due soon, goal progress.
2. **Plan** — Today, Calendar, Work, Goals, Vision Board, Assistant; Wellbeing (Fitness, Self-care, Groceries) becomes a section inside Plan.
3. **Money** — net worth first, then accounts, stocks, crypto/staking, mutual funds, loans, receivables/payables, other assets, import/export, API connections.
4. **Notes** — Notebook with search, pin, auto-save, planner links, password vault entry.
5. **More** — Workspace: family sharing, profile, language, theme, settings, Study & reports (legacy planner), sign out.

Rules:

- Existing routes/deep links keep working; old group URLs redirect to the new destination/section.
- Sub-navigation becomes a segmented control or section list inside the destination, not a second global pill row. On desktop, sections appear in the sidebar/rail expansion.
- Header keeps only brand/avatar, save state and search; language, theme, settings and sign out move to More/profile menu.

## 5. Adaptive layout per platform

Breakpoints: compact `< 700px`, medium `700–1024px`, expanded `> 1024px`.

| Platform | Shell | Editing | Platform specifics |
|---|---|---|---|
| iOS | Bottom tab bar (5 destinations), centre quick-add button, large title on Home | Bottom sheets, swipe actions on rows | Safe areas, Dynamic Type scaling, haptic on complete/quick-add, Face ID lock later (out of scope here) |
| Android (APK) | Bottom navigation bar, centre quick-add FAB | Bottom sheets, swipe actions | System back returns to previous destination then exits, predictive-back friendly, edge-to-edge insets |
| macOS | Sidebar (destinations + sections), toolbar with search and quick-add | Dialogs/popovers, multi-column Home/Money | Window minimum size, resizable panes, Cmd+K search, Cmd+N quick-add, menu bar items |
| Windows (EXE) | Sidebar like macOS, same shortcuts with Ctrl | Dialogs, multi-column | High-DPI scaling, snap layouts, Ctrl+K / Ctrl+N |
| Web (PWA) | Top tabs on desktop, bottom bar under 700px, install prompt retained | Dialogs on desktop, sheets on mobile widths | Hash routes preserved, offline shell, keyboard focus order and visible focus, reduced-motion support |
| Flutter web | Same shell rules as PWA | Same | Treated as a build target of the Flutter client; PWA remains the primary web experience |

## 6. Key screens

### Home (all platforms)

- Greeting with date and a one-line summary ("3 things need you today").
- Net-worth card: total, change this month, one goal progress bar. Tapping opens Money.
- Today card: up to 5 tasks/habits with round checkboxes; completing animates and updates the summary count.
- Due-soon card: next bills/reminders with dates; empty state says so plainly.
- Quick-add is always reachable; search opens from header/toolbar or Cmd/Ctrl+K.

### Money

- Hierarchy: net worth → change → allocation summary → module list. Each module row shows name, total and trend; detail screens hold tables/forms.
- Amounts use tabular numerals, currency-aware formatting, and colour only for signed change (with +/− signs, never colour alone).
- Import/export and API connections move to a clearly labelled "Manage" section at the end.

### Plan / Wellbeing

- Today is the default section; calendar keeps month view with larger day cells and 12px minimum event text, tapping a day opens its list.
- Fitness/self-care/groceries keep their cards but sit under Plan → Wellbeing.

### Notes / Vault

- Search-first list, pinned section, auto-save indicator ("Saved 21:04"), editor with title/body only.
- Vault entry stays visually separate, labelled experimental, disabled state explained in one line.

### Login / onboarding

- Keep the current web login look; bring Flutter login to match (same headline, card, fields).
- Server URL field (Flutter) moves under an "Advanced" disclosure with plain-language help.
- First-run empty states teach the three core actions: add a task, add a money record, write a note.

## 7. Interaction and feedback standards

- Every save shows state: Saving… → Saved HH:MM, or an error banner with Retry. No silent failures.
- Destructive actions confirm with the item name; deletes offer Undo where the API allows, otherwise confirm first.
- Forms validate inline on blur/submit, keep entered values on error, and label required fields.
- Loading uses skeletons for cards/lists, not spinners over blank pages.
- Motion: 150–250ms ease for sheets, tabs and completion; respect reduced-motion settings.
- Accessibility: AA contrast, 44px touch targets, focus order follows visual order, all icon buttons labelled, charts have text summaries.

## 8. Implementation phases

Each phase is a separate, reviewable change set. Web and Flutter move together per phase so platforms never drift far apart. CI (Portfolio CI + Advanced QA) must pass before a phase is called done; the known Flutter dropdown deprecation at the planner dialog is fixed in Phase 1 if still present.

### Phase 1 — Design system and app shell

- Web: token updates (muted/good contrast), header slimming, bottom nav under 700px, five-destination structure with redirects from old groups.
- Flutter: `core/theme` with light/dark themes from the shared tokens, shared widgets in `core/widgets` (card, row, buttons, fields, empty/loading/error states), adaptive shell (bottom bar / rail / sidebar) with the five destinations.
- Docs: update `docs/UI-Design.md` tokens and shell description.
- Verify: screenshots at phone/tablet/desktop widths, light and dark, web + Flutter; `flutter analyze` clean.

### Phase 2 — Home and quick-add

- New Home composition on web and Flutter using existing APIs only.
- Global quick-add sheet (task, money record, note, bill reminder) and global search entry point; Cmd/Ctrl+K on desktop/web.
- Verify: two-tap creation from every destination; save-state feedback on each flow.

### Phase 3 — Money hierarchy

- Money landing redesign, module rows with totals/trends, tabular numerals, Manage section for import/export and connections.
- Flutter finance workspace brought to the same structure.
- Verify: totals match existing calculations; currency separation preserved.

### Phase 4 — Plan, Wellbeing, Notes, More

- Section navigation inside destinations, calendar readability pass, wellbeing regrouping, notes search/pin polish, More/profile/settings consolidation, login parity.
- Verify: old routes redirect correctly; vault disabled/enabled states unchanged in behaviour.

### Phase 5 — Platform polish and release checks

- iOS safe areas/Dynamic Type, Android back behaviour and insets, macOS/Windows window behaviour and shortcuts, web install/offline/focus pass.
- Build checks per platform in CI where runners exist; manual checklist for store/signing items already documented as out of scope.
- Accessibility pass: contrast, target sizes, labels, reduced motion.
- Docs: `docs/UI-Design.md`, `docs/User-Guide.md` and README screenshots/descriptions updated.

## 9. Out of scope

- No API, schema, business-rule or security changes. No new features beyond navigation, quick-add and search entry points over existing APIs.
- No payment execution, trading, bank login, push notifications or background scheduling.
- App-store signing, metadata and submission remain separate release work.
- Password vault security model unchanged; it stays experimental and disabled by default.

## 10. Risks and mitigations

- Route/bookmark breakage: keep redirects for every old group/section URL and test them in Phase 1/4.
- Web/Flutter drift: phases land in both stacks together; tokens documented once in `docs/UI-Design.md`.
- Dense finance data on phones: summary-first rows, detail on tap, horizontal scroll only inside tables.
- Scope creep: anything needing a new API is logged as a follow-up, not folded into a UI phase.

## 11. Acceptance checklist (per phase)

- [ ] Screenshots: phone, tablet, desktop; light and dark; web and Flutter.
- [ ] Navigation: all five destinations reachable, old links redirect, back behaviour correct per platform.
- [ ] Targets ≥ 44px, body text ≥ 14px, AA contrast checked.
- [ ] Empty, loading, error and saved states shown for every changed screen.
- [ ] Portfolio CI and Advanced QA green on the phase commit.
- [ ] Docs updated in the same change (`UI-Design.md`, user guide where flows changed).

**Approved web Phase 1:** the web shell uses seven primary tabs, including standalone Assistant after Workspace, with two bottom rows on phones. The earlier proposed native information architecture above remains a planning proposal, not an implemented change.


## Web launch: native parity snapshot (31 December 2026, main 4e4bb561)

Source review of Flutter `features/home/home_screen.dart`, `features/planner/planner_screen.dart`, `features/finance/finance_workspace_screen.dart`, `features/notes/notes_screen.dart`, `features/home/access_screen.dart`, auth and app-shell files. Flutter web compilation is not a signed Android/iOS runtime test. Web production launch is independent of native store release.

| Area | Flutter already has | Gap compared with web / next action |
|---|---|---|
| Overview & navigation | Five destinations, legacy records overview and quick add | Seven-tab navigation, Today/Due soon/Money/Wellbeing/Goals/Learning/Notes widgets and Assistant; ensure legacy totals never combine currency amounts. |
| Plan | Today tasks, topic/goal/habit creation, task completion, habit check-ins and goal progress | Full Calendar, Work projects, Vision Board, richer task filters, schedule and editing parity; reconcile native REST planner data with web unified planner state. |
| Wellbeing | Habit check-ins | Dedicated Fitness, Self-care and Groceries workflows, gauge and routines. |
| Money | Module CRUD, currency-keyed dashboard summaries, charts and profile edit | Web budget/loan subtotals, reminders, search, quick expense, accessible/multilingual labels and previews; test each native module, avoid mixed-currency charts and sums. |
| Notebook | Note list/edit | Confirm search, pinning, sync and feedback parity; native screen does not provide the web Notebook navigation and full pinned/recent widget. |
| Workspace | Sharing grants/invitations and read-only shared content, admin summary, profile in Money | Dedicated Workspace layout, import/export and connections (web-only actions), Study features, consistent profile and privacy controls. |
| Assistant | No standalone Assistant destination found | Port the existing local command UX without introducing an external AI provider; share consistent behavior. |
| Auth & privacy | Local login, registration and Google sign-in code paths | Web password reset implemented; add native recovery, verify native Google configuration, revoke expired sessions, deletion and privacy controls. |
| Accessibility & languages | Shared shell/theme and basic empty/error components | Run keyboard/screen-reader, 320px, Hindi/Spanish and light/dark review on real Android/iOS; native text remains substantially English. |

Prioritize session/identity and currency correctness, then daily and finance parity, then Notebook/Workspace and Assistant, then signed Android and iOS release builds. Keep web-only capabilities explicitly labelled and do not advertise native parity until devices are tested.

## Account deletion and privacy parity

The web Profile deletion flow and public privacy page are introduced in the account-deletion PR. Flutter still needs native access to the same owner-only reauthentication/deletion APIs and the public policy, plus appropriate platform sign-in and device testing. Do not treat web UI verification as native release readiness.
