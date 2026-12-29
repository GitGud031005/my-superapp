-- Only an expense confirmed from the session review carries this key.
-- Reversing or editing it must not make an old email charge the players again.
ALTER TABLE ledger.expense ADD COLUMN badminton_date date UNIQUE;
