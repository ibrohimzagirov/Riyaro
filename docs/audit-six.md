# Audit 6 — implementation and verification, 2026-11-16

Source: user-supplied `6.zip`, Audit_for_developer.txt (DOCX checked against the text), A01–A17. Source archive and old audit logs were not replaced. Application remains in apps/autoparts; no framework, database schema or dependency change.

Product decision: the user explicitly retained **My stock → Messages → Other stores**, with **Orders** next. Partners and Settings follow; mobile exposes the last two through More. The audit's proposed Summary-first menu was not adopted.

## Changes and evidence

| Item | Implemented / preserved | Verification and boundary |
| --- | --- | --- |
| A01 | Quiet stock-summary refresh keeps the import wizard mounted, preserving preview and step. | Browser: invalid negative-price sample stays on step 2; Back preserves the draft; corrected preview advances and applies once. Reapplying a newly validated source updates the same closed inventory row rather than duplicating it. Apply action disappears after success. Only a local closed training row changed. Screenshot import-applied.png. |
| A02 | Route serialization accepts both UUID and strictly shaped seeded vehicle IDs, without putting raw VIN in the URL. | Unit round trips; browser selected car and Riyadh survive reload and Back/Forward. Explicit general search still works; switching to another account does not restore the buyer's car. |
| A03 | Team grouped by person, with separate activity, role, branches and edit target per membership. | Browser read-through and grouping test. No membership merged or access changed. |
| A04 | Compact single-row mobile header; installation and language remain available in account menu. | Buyer header with cart at 320/375/390/430 px × RU/EN/AR × light/dark: 24 checks, header 64 px, document overflow 0. Desktop installation remains. |
| A05 | Field errors, aria-invalid/describedby, first-error focus; keep entered values. | Browser: empty service work rejected, focus moves to the visible work field, materials draft remains. Cancelled without creating a record. Unit tests cover required values, dates, Arabic digits and bounds. |
| A06 | SAR with bidi isolation in service purchase/partner totals; VAT and commission basis text; CSV currency/basis rows. | Typecheck, build and tests; browser monetary screens inspected. Actual CSV download and real settlement are not verified. |
| A07 | oils translated in all 3 UI languages; unknown keys use a translated fallback. | Unit test and RU public branch browser check. User-entered demo notes are not automatically translated. |
| A08 | Distinct seed order/selection references; UUID encoded losslessly in base36. Full original ID and copy action in order detail. | Uniqueness unit test, browser order queue. IDs and API URLs unchanged. UUID-derived references are longer than sequential order numbers, by design to avoid a database migration/collision. |
| A09 | Comparable offers grouped once; original/analog remain separate. Five offers then More; store suggestions capped at six. Long terms/address/pack facts expandable. | Browser: one group, five initial rows; mandatory quantity, VAT, availability retained. At 375 px observed offer 509 px versus audit's 709 px; no horizontal overflow. Sorting/grouping tests pass. |
| A10 | Organization and branch share one context panel; repeated headings removed; search title collapses after query. | Store screenshots at 375/1440 px. Final first stock card at y≈580 on 375×812. |
| A11 | Desktop stock table, compact mobile cards with details; only existing price, stock and source facts shown. | Browser at 1440/375 px. No invented reserve, transfer or accounting functionality. Existing branch filtering retained. |
| A12 | Bottom space follows measured navigation height and safe area; scroll padding/margins for focused controls. | Browser keyboard field focus and More; reachable visible controls. Physical iOS keyboard, 200% zoom and full WCAG/contrast audit remain unverified. |
| A13 | Independent Orders route after Other stores; Messages stays a conversation entry. | Browser Orders shows the actual 11-item demo queue. More exposes partners/settings; one primary navigation. Existing operational filters retained. |
| A14 | One shared service navigation, repair queue based on actual open visits; extra sections through More. | Browser repair queue and RU/AR views; single app-navigation element. Existing vehicle/purchase context preserved. |
| A15 | General search remains available, save/choose vehicle distinction preserved. | Stable browser: owner personal VIN training lookup succeeds; owner cart opens; buyer existing cart 2→3→2 recalculates 84→126→84 SAR. No final order submitted. |
| A16 | Selected offer comes first, not duplicated; clear contact heading; hours/phone separate from map confirmation. | Browser preserves branch+offer IDs and equal map coordinates; localized oils. No real trip launched. |
| A17 | Three-role wording and explicit current account/role/organization. | Existing registration cards preserved, account menu inspected. New real registration, SMS and recovery not exercised. |

Unexpected server failures now return a random request ID in JSON and X-Request-Id. The log includes only event, request ID and allowlisted HTTP method; no exception object, SQL, VIN, contacts or token. Privacy test passes. This is correlation, not a claim that every possible server failure is fixed.

## Checks actually run

- `apps/autoparts: npm test` — **281 passed, 0 failed, 0 skipped**. Existing integration tests plus new navigation/audit regression cases.
- `apps/autoparts: npm run typecheck` — passed on final code.
- `apps/autoparts: npm run build` — passed on final code with the dev server stopped; restarted on 127.0.0.1:3001 afterward.
- `bash scripts/test.sh` at repository root — passed (template checks/builds).
- `git diff --check` — passed.
- Manual browser scenarios above were performed through the local UI; they are not an automated browser regression suite. Screenshots are in artifacts/screens/audit-six/; EN/AR screenshots intentionally contain synthetic user-entered data in its original language.

## Scope and remaining verification

This applies the audit's local fixes and interface changes, not production certification. No real CRM connector, authoritative VIN catalog, full inventory movements/reservations, payments or delivery was introduced. Actual phone/PWA install/push, real account recovery, full permission matrix, full procurement/returns/settlement cycle, CSV download, 200% zoom, measured contrast and complete WCAG verification need a separate stable-device pass. Unit tests do not substitute for those checks. No real messages, payments, permissions, orders or deployment were submitted.

Design references consulted: https://developer.apple.com/design/human-interface-guidelines/navigation-and-search and https://developer.apple.com/design/human-interface-guidelines/materials . Glass remains in navigation; work data stays on calm surfaces.

## Handoff

Branch: task-audit-six. External publication must go through scripts/project-policy.mjs with the exact committed SHA; do not bypass passport/CRM policy, push main, or force-push. The final policy result and commit SHA are recorded in the local handoff after committing.
