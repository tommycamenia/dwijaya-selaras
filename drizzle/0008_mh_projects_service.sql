CREATE TABLE mh_projects (
  id TEXT PRIMARY KEY REFERENCES mh_orders(id), reference TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
  lead TEXT NOT NULL, due_on TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
  note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE mh_service_jobs (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES mh_projects(id),
  reference TEXT NOT NULL UNIQUE, service_type TEXT NOT NULL, equipment TEXT NOT NULL,
  technician TEXT NOT NULL, scheduled_on TEXT NOT NULL, issue TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved')),
  note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX mh_service_project_idx ON mh_service_jobs(project_id,status);
--> statement-breakpoint
CREATE TABLE mh_project_actions (
  id TEXT PRIMARY KEY, actor TEXT NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)), created_at TEXT NOT NULL,
  CHECK(kind IN ('project_open','project_progress','service_open','service_update'))
);
--> statement-breakpoint
CREATE INDEX mh_project_actions_target ON mh_project_actions(target,created_at);
--> statement-breakpoint
CREATE TRIGGER mh_project_action_unique BEFORE INSERT ON mh_project_actions
WHEN EXISTS (SELECT 1 FROM mh_actions WHERE id=NEW.id)
BEGIN
  SELECT RAISE(ABORT,'mh_duplicate');
END;
--> statement-breakpoint
CREATE TRIGGER mh_order_action_unique BEFORE INSERT ON mh_actions
WHEN EXISTS (SELECT 1 FROM mh_project_actions WHERE id=NEW.id)
BEGIN
  SELECT RAISE(ABORT,'mh_duplicate');
END;
--> statement-breakpoint
CREATE TRIGGER mh_project_work AFTER INSERT ON mh_project_actions WHEN NEW.kind IN ('project_open','project_progress')
BEGIN
  SELECT CASE WHEN NEW.kind='project_open' AND NOT EXISTS (SELECT 1 FROM mh_orders WHERE id=NEW.target)
    THEN RAISE(ABORT,'mh_project_order_required') END;
  INSERT INTO mh_projects(id,reference,title,lead,due_on,created_at,updated_at)
    SELECT NEW.target,json_extract(NEW.payload,'$.reference'),json_extract(NEW.payload,'$.title'),
      json_extract(NEW.payload,'$.lead'),json_extract(NEW.payload,'$.date'),NEW.created_at,NEW.created_at
    WHERE NEW.kind='project_open';
  SELECT CASE WHEN NEW.kind='project_progress' AND NOT EXISTS (
    SELECT 1 FROM mh_projects WHERE id=NEW.target AND progress<100 AND progress<=json_extract(NEW.payload,'$.progress')
  ) THEN RAISE(ABORT,'mh_invalid_progress') END;
  SELECT CASE WHEN NEW.kind='project_progress' AND json_extract(NEW.payload,'$.progress')=100 AND (
    EXISTS (SELECT 1 FROM mh_orders WHERE id=NEW.target AND shipped<quantity)
    OR EXISTS (SELECT 1 FROM mh_service_jobs WHERE project_id=NEW.target
      AND service_type IN ('installation','commissioning') AND status<>'resolved')
  ) THEN RAISE(ABORT,'mh_project_work_pending') END;
  UPDATE mh_projects SET progress=json_extract(NEW.payload,'$.progress'),
    note=json_extract(NEW.payload,'$.note'),updated_at=NEW.created_at
  WHERE NEW.kind='project_progress' AND id=NEW.target;
END;
--> statement-breakpoint
CREATE TRIGGER mh_service_work AFTER INSERT ON mh_project_actions WHEN NEW.kind IN ('service_open','service_update')
BEGIN
  SELECT CASE WHEN NEW.kind='service_open' AND NOT EXISTS (SELECT 1 FROM mh_projects WHERE id=NEW.target)
    THEN RAISE(ABORT,'mh_project_missing') END;
  INSERT INTO mh_service_jobs(id,project_id,reference,service_type,equipment,technician,scheduled_on,issue,created_at,updated_at)
    SELECT NEW.id,NEW.target,json_extract(NEW.payload,'$.reference'),json_extract(NEW.payload,'$.type'),
      json_extract(NEW.payload,'$.equipment'),json_extract(NEW.payload,'$.technician'),
      json_extract(NEW.payload,'$.date'),json_extract(NEW.payload,'$.issue'),NEW.created_at,NEW.created_at
    WHERE NEW.kind='service_open';
  SELECT CASE WHEN NEW.kind='service_update' AND NOT EXISTS (
    SELECT 1 FROM mh_service_jobs WHERE id=NEW.target AND status<>'resolved'
  ) THEN RAISE(ABORT,'mh_service_closed') END;
  UPDATE mh_service_jobs SET status=json_extract(NEW.payload,'$.status'),
    note=json_extract(NEW.payload,'$.note'),updated_at=NEW.created_at
  WHERE NEW.kind='service_update' AND id=NEW.target;
END;
--> statement-breakpoint
CREATE TRIGGER mh_project_invoice_guard BEFORE INSERT ON mh_invoices
WHEN EXISTS (SELECT 1 FROM mh_projects WHERE id=NEW.id AND progress<100)
BEGIN
  SELECT RAISE(ABORT,'mh_project_incomplete');
END;
--> statement-breakpoint
CREATE TABLE staff_assignments_with_project_service (
  staff_id TEXT NOT NULL REFERENCES staff_users(id),
  role TEXT NOT NULL CHECK(role IN ('sales','warehouse','purchasing','finance','manager','division-admin','project-service')),
  division TEXT NOT NULL CHECK(division IN ('material-handling','water-technology','landscape')),
  PRIMARY KEY(staff_id,role,division)
);
--> statement-breakpoint
INSERT INTO staff_assignments_with_project_service SELECT staff_id,role,division FROM staff_assignments;
--> statement-breakpoint
DROP TABLE staff_assignments;
--> statement-breakpoint
ALTER TABLE staff_assignments_with_project_service RENAME TO staff_assignments;
