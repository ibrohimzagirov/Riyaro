# Private buyer review data

Run the existing `npm run db:demo` inside this app in an explicitly enabled local/closed demo. The setup transaction adds the `private-buyers-v1` dataset once; it does not reset old marketplace/workshop records, manual actions, credentials, read positions or saved stores on later runs.

The new review set comprises 45 private orders plus the existing 5 workshop cabinet orders (90/10). This proportion is for the review set, not the entire legacy database. The old 800 marketplace orders and old selection requests remain available. New private orders are dated at installation so they appear before the old fixtures.

- Nine private buyers; the existing one-click buyer has five new orders covering submitted, confirmed, rejected, cancelled and completed outcomes.
- Eight additional synthetic accounts, 3 owned VIN vehicles per buyer (existing matching vehicles reused), 3 seller organizations, both main/north branches, varying quantities and packaging.
- 45 linked conversations, including unread and already-read examples; 3 saved branches per private buyer, one saved branch for the workshop account.
- A changed-price example and completed-order history support testing current-price repeat purchase. Repeat purchase still requires the application's current VIN/fitment and stock checks; seed history grants no compatibility evidence.
- Confirmed trade orders are demonstrations of agreed terms, not stock reservations or paid orders. Existing reservation behavior is unchanged.
- New canned messages and synthetic buyer names display in RU/AR/EN. Message translation metadata is exposed only for exact seed identifiers and unchanged seed text. User-written text stays verbatim. Old historical Russian fixtures remain verbatim.

## Review

Select the one-click store account and open Orders. Pending orders are highlighted until confirmation/cancellation, independently of reading their chat. The selected branch limits the list: main has new incoming private orders; north includes confirmed/rejected/cancelled private examples. The one-click private buyer can view its history and saved stores; other private buyers' orders are inaccessible.

Open Messages. An unread row has a bright green count; opening and successfully reading the conversation removes that count without changing the order status. Sending another message restores the count for the recipient through the normal refresh mechanism.

No real car/customer data, external messages, payments or deployment are created by these fixtures.
