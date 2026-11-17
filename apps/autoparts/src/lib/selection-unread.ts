// f = fitment request, receipt = this participant's read position.
// Legacy request/reply text appears in the same conversation as ordinary messages.
export const selectionUnreadSql = `(
 (SELECT count(*) FROM selection_messages m WHERE m.request_id=f.id
  AND m.sender_context<>$2 AND m.sender_id<>$1 AND m.id>COALESCE(receipt.read_up_to,0)) +
 (SELECT count(*) FROM fitment_request_events e WHERE e.request_id=f.id
  AND e.message IS NOT NULL AND btrim(e.message)<>'' AND e.actor_id<>$1
  AND (CASE WHEN e.decision IN ('submitted','customer_reply') THEN 'buyer' ELSE 'seller' END)<>$2
  AND e.version>COALESCE(receipt.read_version,0))
)::integer`;
