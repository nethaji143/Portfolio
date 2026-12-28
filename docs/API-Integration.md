# External API integrations dashboard

**Status: implemented read-only adapters; live provider testing is manual/pending.** Third-party APIs require provider accounts, acceptance of provider terms and actual connection tests. No purchases, subscriptions, trading or withdrawals are authorized. See [Business Rules](Business-Rules.md), [Swagger](Swagger.md) and [Security](Security.md).

## Supported providers and fixed endpoints

Only these fixed providers/endpoints are implemented in `IntegrationApi`; arbitrary URLs are rejected.

| Provider | Endpoint / flow | Data and limitations |
|---|---|---|
| **Zerodha Kite Personal** | <https://kite.trade/docs/connect/v3/user/>, <https://kite.trade/docs/connect/v3/portfolio/> — create your own app/registered redirect, enter API key/secret, obtain login URL, authorize on official site, copy `request_token` from redirect and submit. Then `GET https://api.kite.trade/portfolio/holdings`. | Free portfolio management, not a realtime/historical market-data feed; charges/reference: <https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/what-are-the-charges-for-kite-apis>. Estimated access-token expiry next 06:00 IST; provider may revoke earlier. Requires profile currency INR. Skips discrepancy rows and non-positive quantities; snapshot only, prices not guaranteed realtime. Do not share broker-controlled data without permission. |
| **Binance HMAC spot account** | <https://developers.binance.com/en/docs/products/spot/rest-api> — use a read-only HMAC key with IP restrictions where possible; disable trading and withdrawal. `GET https://api.binance.com/api/v3/account`. | Includes free + locked spot balances only; cost/price unknown; excludes Earn/futures/transfers. Availability depends on region. |
| **CoinGecko Demo** | <https://docs.coingecko.com/demo/reference/authentication> — obtain a free demo key and use coin ID (e.g. `bitcoin`) plus fiat currency. `GET https://api.coingecko.com/api/v3/simple/price` (sync also pings `/api/v3/ping`). | Returns quote and timestamp; manually apply to a holding. Quota/provider limitations apply. |
| **Mutual funds (manual)** | AMFI publishes latest NAV text reports: <https://www.amfiindia.com/net-asset-value/nav-download>. | Direct AMFI NAV adapter and broker fund holdings are **not implemented**; enter NAV manually. Giottus/Latoken/Capovex/Beldex and other platforms are manual only pending reliable official free endpoints. Historical transactions are not imported from providers. |

## Configuration and endpoints

Generate a server integration key with `openssl rand -base64 32`; set `PORTFOLIO_INTEGRATION_KEY` in protected `.env` or the process environment. Startup allows a blank key (connections disabled until configured); a nonblank key must decode to exactly 32 bytes. Preserve the key separately for backups — losing it makes stored credentials unusable. Never use a real key in untested staging.

The authenticated connection dashboard uses:

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/api/connections` | List masked connections / create a connection (`ZERODHA`, `BINANCE`, `COINGECKO`) |
| PUT/DELETE | `/api/connections/{id}` | Edit label/enabled/re-enter credentials (provider cannot change) / delete |
| GET | `/api/connections/{id}/login-url` | Zerodha browser login URL |
| POST | `/api/connections/{id}/authorize` | Exchange Zerodha `request_token` server-side |
| POST | `/api/connections/{id}/sync` | Fetch read-only provider snapshot (Binance/Zerodha holdings or CoinGecko ping) |
| POST | `/api/connections/{id}/price` | CoinGecko price lookup for an instrument/fiat pair |

Connections can be added, edited/disabled/deleted; key and secret are never returned. The snapshot response returns rows plus `currency` and a notice; the user reviews and chooses individual additions (or adds manually). Sync **does not** automatically save or replace records, reconcile deletions, or create duplicate provider records. Avoid duplicate manual records. No background polling, bulk provider import or trading actions exist. Provider requests have 8s connect/15s timeout, 4 MB response limit, no redirects and a rate limit of one request per connection per 5 seconds. Test status, last successful fetch, errors and reconnect. New providers require code adapters and documentation, not arbitrary URLs.
