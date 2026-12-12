CREATE TABLE sales_requests (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'processing', 'quoted', 'closed')),
  assignee TEXT NOT NULL DEFAULT '',
  follow_up TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE INDEX sales_requests_created_at_idx ON sales_requests(created_at DESC);
--> statement-breakpoint
CREATE INDEX sales_requests_status_idx ON sales_requests(status, created_at DESC);
