-- A buyer reply reopens the work queue without editing the original context.
ALTER TABLE fitment_request_events DROP CONSTRAINT fitment_request_events_decision_check;
ALTER TABLE fitment_request_events ADD CONSTRAINT fitment_request_events_decision_check CHECK(decision IN ('submitted','confirmed','need_info','unavailable','customer_reply'));
