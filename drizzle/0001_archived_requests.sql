CREATE TABLE archived_requests (
  request_id TEXT PRIMARY KEY REFERENCES sales_requests(id),
  archived_at TEXT NOT NULL
);
