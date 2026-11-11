-- Plan 64, workstream B.

-- agent_token (0002) held the agent keys plan 53 retired for OAuth (0003); no code reads it.
DROP INDEX IF EXISTS agent_token_user;
DROP TABLE IF EXISTS agent_token;

-- Limits on the routes that send mail, register a client or run an agent's call (server/account.ts,
-- limit): one row per limited key, a count inside a fixed window. Kept here so every isolate shares
-- the count. Rows whose window has closed are deleted on the schedule. Times are epoch ms.
CREATE TABLE IF NOT EXISTS rate_limit (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limit_reset ON rate_limit (reset_at);
