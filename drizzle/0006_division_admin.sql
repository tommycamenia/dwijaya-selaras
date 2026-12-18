CREATE TABLE staff_assignments_with_admin (
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  role TEXT NOT NULL CHECK (role IN ('sales','warehouse','purchasing','finance','manager','division-admin')),
  division TEXT NOT NULL CHECK (division IN ('material-handling','water-technology','landscape')),
  PRIMARY KEY (staff_id,role,division)
);
--> statement-breakpoint
INSERT INTO staff_assignments_with_admin SELECT staff_id,role,division FROM staff_assignments;
--> statement-breakpoint
DROP TABLE staff_assignments;
--> statement-breakpoint
ALTER TABLE staff_assignments_with_admin RENAME TO staff_assignments;
