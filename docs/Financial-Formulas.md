# Financial formulas and assumptions

All Java calculations use `BigDecimal` / `MathContext.DECIMAL128` and currency output is rounded half-up to two decimal places (`FinanceMath`). Zero investment basis returns an undefined percentage (`null`), not division by zero. Date calculations use the UTC calendar date in API calculations (`LocalDate.now(ZoneOffset.UTC)`). Estimates exclude taxes, transaction fees unless included in user-supplied basis, and actual lender rounding. Missing optional inputs remain unknown (`null`) rather than zero. See [Business Rules](Business-Rules.md) and [Database](Database.md) for field definitions.

| Module | Formula / logic |
|---|---|
| Bank | Current asset = manually confirmed current balance. |
| Stock | Cost (`invested`) = quantity × average buy price; current value = quantity × current unit price when price is provided. |
| Crypto | Current value = quantity × unit price when price provided; cost = `invested` (optional). |
| Mutual funds | Current value = units × NAV when both provided; cost = `invested`. |
| P&L | Current value − invested (rounded money); P&L % = 100 × P&L / invested (rounded 2 decimals) only when invested > 0, else undefined. |
| Staking | Confirmed reward quantity = `earned` − `withdrawn` (validation rejects withdrawn > earned). Days = start to maturity; if not `WITHDRAWN` and price is provided, current value = (quantity + confirmed reward) × price. Estimated simple reward when not withdrawn and rate provided = quantity × rate% × days / 36500 (12-decimal intermediate, rounded money at value); projected maturity value = (quantity + estimated reward) × price. `includedInAssets` is true only when status is not `WITHDRAWN` and `separate=true`; projections never enter net worth. |
| Loan | Monthly decimal rate = annual percent / 1200, or monthly percent / 100. Reducing-balance EMI = P × r × (1+r)^n / ((1+r)^n − 1), rounding money; if r = 0 use P/n. Estimated total interest = rounded EMI × n − P (not below 0); total repayment = P + interest. Simple interest = P × r × n (rounded money); estimated monthly payment = (P + interest) / n. Tenure validation is 1–600 months when supplied. |
| Loan liabilities | Confirmed `outstanding` supplied by user for active loans; closed = 0 (validation requires zero/null outstanding). Total paid is NOT blindly deducted from principal because payments may contain interest/fees. |
| Dashboard | Sum known current values plus legacy assets/receivables; liabilities = legacy payables + confirmed active loan outstanding. `STAKING` rows not explicitly `separate` are skipped in dashboard totals; projections are never included. Net worth = assets − liabilities. Group by recorded currency; `unvaluedItems` counts known-but-missing values. |
| Reminders | Loan due/maturity in ≤ 30 days and active staking maturity in ≤ 30 days generate reminder entries; negative day counts mean overdue. These are in-app indicators, not OS push notifications. |

Never count the same assets both in generic legacy records and detailed records; reconcile manually before relying on totals. Provider prices may be estimates or stale; use provider snapshot timestamp and last update. Automatic FX conversion and local regulatory tax rules are not implemented; never silently combine currencies.
