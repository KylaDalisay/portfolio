-- Messages from the public contact form.
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  read_at TEXT
);
CREATE INDEX idx_messages_inbox ON messages (archived, created_at DESC);
CREATE INDEX idx_messages_unread ON messages (archived, is_read);

-- Contact link clicks, counted per day. No visitor information is stored.
CREATE TABLE contact_clicks (
  day TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('email', 'email_button', 'linkedin', 'github', 'other')),
  page TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  last_at TEXT NOT NULL,
  PRIMARY KEY (day, type, page)
);

-- Short-lived counters for rate limiting (salted hash of the connection, deleted after a day).
CREATE TABLE rate_limits (
  bucket TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, window_start)
);