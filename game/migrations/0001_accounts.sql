-- Per-user tables beside Better Auth's (user, session, account, verification), which come from
-- POST /api/admin/migrate. Times are epoch milliseconds.

-- The handle is the account's ship name in every world: a valid ship name, stored trimmed and
-- uppercased (sim/account.ts, normalizeName), unique regardless of case.
CREATE TABLE IF NOT EXISTS profile (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Settings as one JSON object; only the keys sim/account.ts lists are written.
CREATE TABLE IF NOT EXISTS settings (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  data TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
