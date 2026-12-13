ALTER TABLE sales_requests ADD COLUMN kind TEXT NOT NULL DEFAULT 'contact';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN company TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN equipment TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN capacity TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN serial TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN part TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN quantity INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN quote_number TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN quote_amount INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN quote_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN quote_state TEXT NOT NULL DEFAULT 'none';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN follow_up_date TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN follow_up_result TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sales_requests ADD COLUMN outcome TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE sales_events (id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES sales_requests(id), created_at TEXT NOT NULL, description TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX sales_events_request_idx ON sales_events(request_id, created_at DESC);
