-- Agent keys (plan 53): a player's bearer tokens for the /mcp endpoint. Only the SHA-256 hash of
-- a key is stored; the key itself is shown once when it is made. Revoking deletes the row.
-- prefix is the key's first characters, so the Settings list can tell keys apart. Times are epoch ms.
CREATE TABLE IF NOT EXISTS agent_token (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX IF NOT EXISTS agent_token_user ON agent_token (user_id);
