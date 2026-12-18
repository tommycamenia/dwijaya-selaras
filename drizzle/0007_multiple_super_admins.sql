CREATE TABLE super_admin_accounts (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL, authenticator TEXT NOT NULL, recovery_hashes TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 1, last_step INTEGER NOT NULL, last_session_hash TEXT
);
--> statement-breakpoint
INSERT INTO super_admin_accounts SELECT id,email,password_hash,authenticator,recovery_hashes,generation,last_step,last_session_hash FROM super_admin;
--> statement-breakpoint
DROP TABLE super_admin;
--> statement-breakpoint
ALTER TABLE super_admin_accounts RENAME TO super_admin;
--> statement-breakpoint
ALTER TABLE super_admin_sessions ADD COLUMN admin_id INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE INDEX super_admin_sessions_account ON super_admin_sessions(admin_id,generation);
--> statement-breakpoint
ALTER TABLE super_admin_audit ADD COLUMN actor TEXT;
--> statement-breakpoint
ALTER TABLE super_admin_audit ADD COLUMN admin_id INTEGER;
