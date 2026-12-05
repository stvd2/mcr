CREATE TABLE IF NOT EXISTS local_credentials (
 user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS local_sessions (
 token_hash text PRIMARY KEY,
 user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS local_sessions_user_idx ON local_sessions(user_id);
CREATE INDEX IF NOT EXISTS local_sessions_expiry_idx ON local_sessions(expires_at);
