# User guide
Use the top pill tabs to switch groups: **Plan** (Today, Calendar, Work, Goals, Vision Board, Assistant), **Wellbeing** (Fitness, Self-care, Groceries), **Money** (Overview, monthly Money, finance modules, legacy records), **Notebook** (auto-saving notes plus the Password vault button) and **Workspace** (Family & admin, Profile, Import / export, API connections, Study & reports). Secondary pills scroll horizontally on a phone.

1. Sign in and complete (or dismiss) the welcome dialog. Open Profile under Workspace and set ISO country/currency; saved records retain their currency.
2. Admin opens Family & admin, creates members, grants/revokes family visibility and optionally blocks a member login. Members choose My portfolio / Family portfolio; only own rows editable.
3. Under Money, select Bank accounts, Stocks, Crypto, Crypto staking, Mutual funds or Loans. Enter starred minimum data; use Calculate preview then Save. Optional market prices/loan outstanding left blank remain unknown.
4. Overview groups recorded value by currency, lists reminders and warns for missing values. Keep legacy records separate; never double count.
5. Export Excel template; fill one or many rows using sheet headers. Save XLSX, preview, correct errors or confirm valid rows. Custom export selects modules and fields.
6. API connections: generate protected backend key, add supported provider connection; read docs before authenticating. Fetch and review snapshot; add only new rows or manually update existing. CoinGecko price lookup serves as reference.
7. Notebook replaces the old Notes dialog with auto-save, pin, search, task/topic/goal links and delete. The encrypted password vault opens from its **Password vault** button and is experimental/disabled by default. See Password-Vault.md.
8. Plan and Wellbeing views keep the private planner document on the server; **Study & reports** retains the original Today/Calendar/Tasks/Topics/Goals/Habits/Learning/Reports screens. `/life.html` redirects to `/#today` for old bookmarks.
9. Install via browser menu / iPhone Safari Add to Home Screen, or build Flutter using Build-README.md. Flutter has manual finance workspace; open browser for advanced features.


## Related diagrams

[Portfolio navigation](diagrams/navigation.mmd). The web/PWA uses top pill tabs; legacy planner tools remain under Study & reports.
