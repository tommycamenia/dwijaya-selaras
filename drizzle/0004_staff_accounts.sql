CREATE TABLE staff_users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL, must_change INTEGER NOT NULL DEFAULT 1 CHECK (must_change IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)), password_version INTEGER NOT NULL DEFAULT 1,
  temporary_until INTEGER NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE staff_assignments (
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  role TEXT NOT NULL CHECK (role IN ('sales','warehouse','purchasing','finance','manager')),
  division TEXT NOT NULL CHECK (division IN ('material-handling','water-technology','landscape')),
  PRIMARY KEY (staff_id,role,division)
);
--> statement-breakpoint
CREATE TABLE staff_sessions (
  token_hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff_users(id),
  password_version INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX staff_session_expiry ON staff_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE staff_login_limits (
  bucket TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX staff_login_limit_expiry ON staff_login_limits(expires_at);
--> statement-breakpoint
CREATE TABLE staff_audit (
  id TEXT PRIMARY KEY, actor TEXT NOT NULL, staff_id TEXT NOT NULL REFERENCES staff_users(id),
  event TEXT NOT NULL, created_at INTEGER NOT NULL
);
