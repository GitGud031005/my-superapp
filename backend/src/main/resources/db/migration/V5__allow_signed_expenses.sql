ALTER TABLE ledger.expense
	DROP CONSTRAINT expense_share_amount_check,
	ADD CONSTRAINT expense_share_amount_check CHECK (share_amount <> 0);
