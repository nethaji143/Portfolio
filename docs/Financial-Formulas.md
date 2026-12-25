# Financial formulas and assumptions
All Java calculations use BigDecimal / DECIMAL128 and currency output rounded half-up to two decimal places. Zero investment basis => undefined percentage, not divide by zero. Date calculations use UTC calendar date; estimates exclude taxes, transaction fees unless included in user-supplied basis, and actual lender rounding.

| Module | Formula / logic |
|---|---|
| Bank | current asset = manually confirmed current balance |
| Stock | cost = quantity × average buy price; value = quantity × current unit price |
| Crypto | value = quantity × unit price; cost = invested (optional) |
| Mutual funds | value = units × NAV; cost = invested |
| P&L | current value − cost; P&L % = 100 × P&L / cost (if cost > 0) |
| Staking | confirmed reward = earned − withdrawn; estimated simple reward = quantity × APR% × tenure days / 36500; projected maturity = (quantity + estimated reward) × price. Only confirmed principal and unwithdrawn reward counted if explicitly separate from spot, not withdrawn. |
| Loan | monthly decimal rate = annual percent / 1200 or monthly percent / 100. Reducing balance EMI = P × r × (1+r)^n / ((1+r)^n−1); if r=0 use P/n. Estimated interest = rounded EMI × n−P. Simple interest = P × r × n; monthly estimate = (P+interest)/n. |
| Loan liabilities | confirmed outstanding supplied by user; closed = 0; total paid is NOT blindly deducted from principal because payments may contain interest/fees. |
| Dashboard | sum known values + legacy assets and receivables; liabilities = legacy payables + confirmed loan outstanding. Net = assets − liabilities. Group by recorded currency. Missing value count shown. No projected returns or FX. |

Loan due/maturity days = due date − today; negative means overdue. In-app upcoming/overdue indicators within 30 days, not OS push notifications. Never count same assets both in generic legacy records and new detailed records; reconcile manually. Prices may be estimates or stale; use provider snapshot timestamp and last update.
