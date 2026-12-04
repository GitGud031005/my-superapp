CREATE SCHEMA invites;

CREATE TABLE invites.schedule (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled boolean NOT NULL,
    play_day smallint NOT NULL CHECK (play_day BETWEEN 1 AND 7),
    start_time time NOT NULL,
    end_time time NOT NULL,
    venue text NOT NULL,
    map_url text NOT NULL,
    send_day smallint NOT NULL CHECK (send_day BETWEEN 1 AND 7)
);

CREATE TABLE invites.recipient (
    member_id uuid PRIMARY KEY REFERENCES ledger.member (id) ON DELETE CASCADE
);

CREATE TABLE invites.invitation (
    member_id uuid NOT NULL REFERENCES ledger.member (id) ON DELETE CASCADE,
    play_date date NOT NULL,
    last_sent_on date,
    going boolean,
    answered_at timestamptz,
    PRIMARY KEY (member_id, play_date)
);
