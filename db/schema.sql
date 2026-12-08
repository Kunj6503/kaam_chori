-- Cleaning Schedule app: database tables
-- Run with: npm run db:setup  (safe to run again, it skips what already exists)

-- The 4 housemates, in rotation order
CREATE TABLE IF NOT EXISTS members (
  id                 SERIAL PRIMARY KEY,
  name               TEXT    NOT NULL UNIQUE,
  position           INT     NOT NULL UNIQUE,          -- rotation order: 1, 2, 3, 4
  is_admin           BOOLEAN NOT NULL DEFAULT false,   -- only Kunj: can extend a deadline to Tuesday
  penalty_weeks_owed INT     NOT NULL DEFAULT 0        -- goes up by 2 when someone misses a week
);

-- One row per cleaning week
CREATE TABLE IF NOT EXISTS turns (
  id         SERIAL PRIMARY KEY,
  member_id  INT         NOT NULL REFERENCES members(id),
  week_start DATE        NOT NULL UNIQUE,              -- the Friday the window opens
  kind       TEXT        NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular', 'penalty')),
  status     TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'late', 'missed')),
  extended   BOOLEAN     NOT NULL DEFAULT false,       -- admin moved the deadline from Monday to Tuesday
  done_at    TIMESTAMPTZ
);

-- Each phone that turned on reminders (one person can have several devices)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         SERIAL PRIMARY KEY,
  member_id  INT         NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  endpoint   TEXT        NOT NULL UNIQUE,                -- the phone's push address (from Apple/Google)
  p256dh     TEXT        NOT NULL,                       -- encryption key from the phone
  auth       TEXT        NOT NULL,                       -- encryption secret from the phone
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Swaps (added later). Each turn remembers whose place in the rotation it is ("slot"),
-- separately from who actually cleans ("member_id"). They differ only after a swap.
ALTER TABLE turns ADD COLUMN IF NOT EXISTS slot_member_id INT REFERENCES members(id);
UPDATE turns SET slot_member_id = member_id WHERE slot_member_id IS NULL;
ALTER TABLE turns ADD COLUMN IF NOT EXISTS swapped BOOLEAN NOT NULL DEFAULT false;

-- "Can you take my week?" requests
CREATE TABLE IF NOT EXISTS swap_requests (
  id             SERIAL PRIMARY KEY,
  turn_id        INT         NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  from_member_id INT         NOT NULL REFERENCES members(id),
  to_member_id   INT         NOT NULL REFERENCES members(id),
  status         TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- After a swap: member_id cleans the next week that belongs to slot_member_id (keeps turns equal)
CREATE TABLE IF NOT EXISTS paybacks (
  id             SERIAL PRIMARY KEY,
  member_id      INT         NOT NULL REFERENCES members(id),
  slot_member_id INT         NOT NULL REFERENCES members(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_turn_id   INT         REFERENCES turns(id)
);

-- Anonymous board. There is deliberately NO author column: nobody can find out
-- who wrote a post or reply, not in the app and not in the database.
CREATE TABLE IF NOT EXISTS notes (
  id         SERIAL PRIMARY KEY,
  kind       TEXT        NOT NULL CHECK (kind IN ('request', 'feedback')),
  body       TEXT        NOT NULL,
  turn_id    INT         REFERENCES turns(id) ON DELETE SET NULL,  -- for feedback: which cleaning week
  resolved   BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS note_replies (
  id         SERIAL PRIMARY KEY,
  note_id    INT         NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  body       TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Housemates managed by the admin (added later): personal PINs, removing people, reordering
ALTER TABLE members ADD COLUMN IF NOT EXISTS active          BOOLEAN NOT NULL DEFAULT true;  -- false = moved out (history kept)
ALTER TABLE members ADD COLUMN IF NOT EXISTS pin_hash        TEXT;                           -- scrypt hash of the personal PIN, never the PIN itself
ALTER TABLE members ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 0;          -- +1 logs this person out on every phone
ALTER TABLE members ADD COLUMN IF NOT EXISTS failed_logins   INT NOT NULL DEFAULT 0;
ALTER TABLE members ADD COLUMN IF NOT EXISTS locked_until    TIMESTAMPTZ;                    -- after 5 wrong PINs: locked for 15 minutes
ALTER TABLE members DROP CONSTRAINT IF EXISTS members_position_key;                          -- lets the admin reorder freely

-- Admin picks the extended deadline day (Tue, Wed or Thu) instead of only "Tuesday"
ALTER TABLE turns ADD COLUMN IF NOT EXISTS extended_until DATE;
UPDATE turns SET extended_until = week_start + 4 WHERE extended AND extended_until IS NULL;

-- So the admin can view PINs: the PIN encrypted (AES-GCM) with a key only the server has.
-- Login still checks pin_hash.
ALTER TABLE members ADD COLUMN IF NOT EXISTS pin_encrypted TEXT;

-- Undo options (added later)
ALTER TABLE turns ADD COLUMN IF NOT EXISTS swap_payback_id INT REFERENCES paybacks(id) ON DELETE SET NULL; -- lets a swap be undone
ALTER TABLE turns ADD COLUMN IF NOT EXISTS excused BOOLEAN NOT NULL DEFAULT false;                       -- missed, but the admin forgave the penalty

-- Cleaning checklist ticked when marking a week done (task ids from lib/checklist.ts)
ALTER TABLE turns ADD COLUMN IF NOT EXISTS checklist TEXT[];

-- "Forgot PIN?": set when a housemate asks the admin for a new PIN, cleared when the admin sets one
ALTER TABLE members ADD COLUMN IF NOT EXISTS pin_reset_requested_at TIMESTAMPTZ;

-- House settings the admin can change in the app (e.g. the address on the home screen)
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('address', '3-865 Lasalle Blvd, Sudbury') ON CONFLICT (key) DO NOTHING;

-- In-app updates feed (the bell badge). member_id NULL = for everyone.
-- except_member_id = the person who did it (they don't need their own update). Never set for board posts.
CREATE TABLE IF NOT EXISTS activity (
  id               SERIAL PRIMARY KEY,
  member_id        INT         REFERENCES members(id) ON DELETE CASCADE,
  except_member_id INT         REFERENCES members(id) ON DELETE SET NULL,
  title            TEXT        NOT NULL,
  body             TEXT        NOT NULL DEFAULT '',
  anonymous        BOOLEAN     NOT NULL DEFAULT false,  -- board updates: show the day only, not the time
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE members ADD COLUMN IF NOT EXISTS last_seen_activity_id INT NOT NULL DEFAULT 0;

-- Email + password login (replaces PINs). Emails are stored lower-case.
ALTER TABLE members ADD COLUMN IF NOT EXISTS email         TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS password_hash TEXT;   -- scrypt hash, never the password itself
CREATE UNIQUE INDEX IF NOT EXISTS members_email_key ON members (email);

-- One-time links: invites (7 days) and password resets (1 hour). Only a hash of the link is stored,
-- so someone reading the database can't use them.
CREATE TABLE IF NOT EXISTS auth_tokens (
  id         SERIAL PRIMARY KEY,
  member_id  INT         NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  kind       TEXT        NOT NULL CHECK (kind IN ('invite', 'reset')),
  token_hash TEXT        NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Profile pictures: a small square image (WebP, 256×256, no hidden photo data like GPS), stored right here.
-- avatar_version goes up on every change, so phones fetch the new picture instead of a cached old one.
ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar         BYTEA;
ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar_version INT NOT NULL DEFAULT 0;

-- Updates about a board post point at it, so removing the post (admin) removes them from everyone's feed
ALTER TABLE activity ADD COLUMN IF NOT EXISTS note_id INT REFERENCES notes(id) ON DELETE CASCADE;

-- Every cleaning week starts on a Friday (Fri–Sun to clean, Monday the last day). The database refuses
-- any other start day, so a bug or a hand edit can't create a Tuesday week. (ISODOW: Mon = 1 … Fri = 5)
-- Dropped and added again so running setup twice is safe.
ALTER TABLE turns DROP CONSTRAINT IF EXISTS turns_week_start_friday;
ALTER TABLE turns ADD CONSTRAINT turns_week_start_friday CHECK (EXTRACT(ISODOW FROM week_start) = 5);
