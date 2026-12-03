CREATE TABLE IF NOT EXISTS deice_banner (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  message_id INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  published_at INTEGER NOT NULL,
  text TEXT
) STRICT;
