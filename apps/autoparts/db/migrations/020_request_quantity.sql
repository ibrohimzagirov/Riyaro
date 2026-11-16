ALTER TABLE fitment_requests ADD COLUMN requested_quantity integer CHECK (requested_quantity BETWEEN 1 AND 999);
