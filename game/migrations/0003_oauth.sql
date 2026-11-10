-- OAuth 2.1 for the MCP endpoint (plan 53, Who it acts for): an agent signs in with its own
-- browser round trip (authorization code with PKCE) instead of a key pasted from Settings.
-- Codes and tokens are stored by the SHA-256 of the secret, never the secret. Times are epoch ms.
-- agent_token (0002) is no longer read; its rows stay until a later migration drops the table.

-- A client is a Client ID Metadata Document URL (the id is the https URL) or an RFC 7591 registration (dyn_...).
CREATE TABLE IF NOT EXISTS oauth_client (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT,
  redirect_uris TEXT NOT NULL, -- JSON array
  metadata TEXT,               -- JSON, as fetched or registered
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_code (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_client(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  scopes TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE IF NOT EXISTS oauth_token (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES oauth_client(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  scopes TEXT NOT NULL, -- space-separated: play console
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  last_used_at INTEGER
);
CREATE INDEX IF NOT EXISTS oauth_token_user ON oauth_token (user_id, client_id);

CREATE TABLE IF NOT EXISTS oauth_refresh_token (
  id TEXT PRIMARY KEY,
  access_token_id TEXT NOT NULL,
  client_id TEXT NOT NULL REFERENCES oauth_client(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  scopes TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS oauth_refresh_user ON oauth_refresh_token (user_id, client_id);
