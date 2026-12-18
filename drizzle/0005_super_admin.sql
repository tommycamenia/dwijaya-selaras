CREATE TABLE super_admin (
  id INTEGER PRIMARY KEY CHECK (id = 1), email TEXT NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL, authenticator TEXT NOT NULL, recovery_hashes TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 1, last_step INTEGER NOT NULL, last_session_hash TEXT
);
--> statement-breakpoint
CREATE TABLE super_admin_sessions (
  token_hash TEXT PRIMARY KEY, generation INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE super_admin_audit (
  id TEXT PRIMARY KEY, event TEXT NOT NULL, created_at INTEGER NOT NULL
);
