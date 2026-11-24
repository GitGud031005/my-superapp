ALTER TABLE ledger.payment
	ADD COLUMN direction text NOT NULL DEFAULT 'RECEIVED' CHECK (direction IN ('RECEIVED', 'SENT'));
