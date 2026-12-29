ALTER TABLE invites.schedule ADD COLUMN court_number varchar(12) NOT NULL DEFAULT '';

-- The existing weekly booking is on court 5. New schedules can leave it blank.
UPDATE invites.schedule SET court_number = '5' WHERE id = 1;
