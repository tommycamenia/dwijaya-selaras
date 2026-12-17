CREATE TABLE mh_items (
  sku TEXT PRIMARY KEY, name TEXT NOT NULL, minimum INTEGER NOT NULL,
  on_hand INTEGER NOT NULL DEFAULT 0, reserved INTEGER NOT NULL DEFAULT 0,
  CHECK (minimum >= 0 AND on_hand >= reserved AND reserved >= 0)
);
--> statement-breakpoint
CREATE TABLE mh_suppliers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, contact TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE mh_orders (
  id TEXT PRIMARY KEY REFERENCES sales_requests(id), sku TEXT NOT NULL REFERENCES mh_items(sku),
  customer TEXT NOT NULL, quote_number TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0), reserved INTEGER NOT NULL DEFAULT 0,
  shipped INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
  CHECK (shipped >= 0 AND reserved >= 0 AND shipped + reserved <= quantity)
);
--> statement-breakpoint
CREATE TABLE mh_purchases (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES mh_orders(id), supplier_id TEXT NOT NULL REFERENCES mh_suppliers(id),
  reference TEXT NOT NULL UNIQUE, quantity INTEGER NOT NULL CHECK (quantity > 0),
  received INTEGER NOT NULL DEFAULT 0, unit_cost INTEGER NOT NULL CHECK (unit_cost > 0),
  expected_on TEXT NOT NULL, created_at TEXT NOT NULL, CHECK (received BETWEEN 0 AND quantity)
);
--> statement-breakpoint
CREATE INDEX mh_purchases_order_idx ON mh_purchases(order_id);
--> statement-breakpoint
CREATE TABLE mh_invoices (
  id TEXT PRIMARY KEY REFERENCES mh_orders(id), reference TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL CHECK (amount > 0), paid INTEGER NOT NULL DEFAULT 0,
  due_on TEXT NOT NULL, created_at TEXT NOT NULL, CHECK (paid BETWEEN 0 AND amount)
);
--> statement-breakpoint
CREATE TABLE mh_actions (
  id TEXT PRIMARY KEY, actor TEXT NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)), created_at TEXT NOT NULL,
  CHECK (kind IN ('item','supplier','stock_in','order','reserve','release','purchase','receive','ship','invoice','payment'))
);
--> statement-breakpoint
CREATE INDEX mh_actions_kind_date_idx ON mh_actions(kind, created_at);
--> statement-breakpoint
CREATE UNIQUE INDEX mh_document_ref_idx ON mh_actions(kind,target,json_extract(payload,'$.reference'))
  WHERE kind IN ('stock_in','receive','ship','payment');
--> statement-breakpoint
CREATE TRIGGER mh_catalog AFTER INSERT ON mh_actions WHEN NEW.kind IN ('item','supplier','stock_in')
BEGIN
  INSERT INTO mh_items(sku,name,minimum)
    SELECT NEW.target, json_extract(NEW.payload,'$.name'), json_extract(NEW.payload,'$.minimum') WHERE NEW.kind='item';
  INSERT INTO mh_suppliers(id,name,contact)
    SELECT NEW.id, json_extract(NEW.payload,'$.name'), json_extract(NEW.payload,'$.contact') WHERE NEW.kind='supplier';
  SELECT CASE WHEN NEW.kind='stock_in' AND NOT EXISTS (SELECT 1 FROM mh_items WHERE sku=NEW.target)
    THEN RAISE(ABORT,'mh_item_missing') END;
  UPDATE mh_items SET on_hand=on_hand+json_extract(NEW.payload,'$.quantity')
    WHERE NEW.kind='stock_in' AND sku=NEW.target;
END;
--> statement-breakpoint
CREATE TRIGGER mh_convert AFTER INSERT ON mh_actions WHEN NEW.kind='order'
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM sales_requests WHERE id=NEW.target AND topic='material-handling'
      AND kind='parts' AND quote_state='sent' AND outcome='won' AND quote_amount>0
      AND quantity>0 AND NOT EXISTS (SELECT 1 FROM archived_requests WHERE request_id=NEW.target)
  ) THEN RAISE(ABORT,'mh_quote_required') END;
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM mh_items WHERE sku=json_extract(NEW.payload,'$.sku'))
    THEN RAISE(ABORT,'mh_item_missing') END;
  INSERT INTO mh_orders(id,sku,customer,quote_number,amount,quantity,created_at)
    SELECT id,json_extract(NEW.payload,'$.sku'),coalesce(nullif(company,''),name),quote_number,quote_amount,quantity,NEW.created_at
    FROM sales_requests WHERE id=NEW.target;
END;
--> statement-breakpoint
CREATE TRIGGER mh_fulfill AFTER INSERT ON mh_actions WHEN NEW.kind IN ('reserve','release','ship')
BEGIN
  SELECT CASE WHEN NEW.kind='reserve' AND NOT EXISTS (
    SELECT 1 FROM mh_orders o JOIN mh_items i ON i.sku=o.sku WHERE o.id=NEW.target
      AND json_extract(NEW.payload,'$.quantity') <= min(o.quantity-o.shipped-o.reserved,i.on_hand-i.reserved)
  ) THEN RAISE(ABORT,'mh_cannot_reserve') END;
  SELECT CASE WHEN NEW.kind='ship' AND NOT EXISTS (
    SELECT 1 FROM mh_orders WHERE id=NEW.target AND json_extract(NEW.payload,'$.quantity')<=reserved
  ) THEN RAISE(ABORT,'mh_cannot_ship') END;
  SELECT CASE WHEN NEW.kind='release' AND NOT EXISTS (
    SELECT 1 FROM mh_orders WHERE id=NEW.target AND json_extract(NEW.payload,'$.quantity')<=reserved
  ) THEN RAISE(ABORT,'mh_cannot_release') END;
  UPDATE mh_items SET
    on_hand=on_hand-CASE WHEN NEW.kind='ship' THEN json_extract(NEW.payload,'$.quantity') ELSE 0 END,
    reserved=reserved+CASE WHEN NEW.kind='reserve' THEN json_extract(NEW.payload,'$.quantity') ELSE -json_extract(NEW.payload,'$.quantity') END
    WHERE sku=(SELECT sku FROM mh_orders WHERE id=NEW.target);
  UPDATE mh_orders SET
    shipped=shipped+CASE WHEN NEW.kind='ship' THEN json_extract(NEW.payload,'$.quantity') ELSE 0 END,
    reserved=reserved+CASE WHEN NEW.kind='reserve' THEN json_extract(NEW.payload,'$.quantity') ELSE -json_extract(NEW.payload,'$.quantity') END
    WHERE id=NEW.target;
END;
--> statement-breakpoint
CREATE TRIGGER mh_procure AFTER INSERT ON mh_actions WHEN NEW.kind IN ('purchase','receive')
BEGIN
  SELECT CASE WHEN NEW.kind='purchase' AND NOT EXISTS (
    SELECT 1 FROM mh_orders o WHERE o.id=NEW.target AND json_extract(NEW.payload,'$.quantity')
      <= o.quantity-o.shipped-o.reserved-coalesce(
        (SELECT sum(quantity-received) FROM mh_purchases WHERE order_id=o.id),0)
  ) THEN RAISE(ABORT,'mh_cannot_purchase') END;
  SELECT CASE WHEN NEW.kind='purchase' AND NOT EXISTS (SELECT 1 FROM mh_suppliers WHERE id=json_extract(NEW.payload,'$.supplier'))
    THEN RAISE(ABORT,'mh_supplier_missing') END;
  INSERT INTO mh_purchases(id,order_id,supplier_id,reference,quantity,unit_cost,expected_on,created_at)
    SELECT NEW.id,NEW.target,json_extract(NEW.payload,'$.supplier'),json_extract(NEW.payload,'$.reference'),
      json_extract(NEW.payload,'$.quantity'),json_extract(NEW.payload,'$.unit_cost'),json_extract(NEW.payload,'$.date'),NEW.created_at
    WHERE NEW.kind='purchase';
  SELECT CASE WHEN NEW.kind='receive' AND NOT EXISTS (
    SELECT 1 FROM mh_purchases WHERE id=NEW.target AND json_extract(NEW.payload,'$.quantity')<=quantity-received
  ) THEN RAISE(ABORT,'mh_cannot_receive') END;
  UPDATE mh_items SET on_hand=on_hand+json_extract(NEW.payload,'$.quantity')
    WHERE NEW.kind='receive' AND sku=(SELECT o.sku FROM mh_orders o JOIN mh_purchases p ON p.order_id=o.id WHERE p.id=NEW.target);
  UPDATE mh_purchases SET received=received+json_extract(NEW.payload,'$.quantity') WHERE NEW.kind='receive' AND id=NEW.target;
END;
--> statement-breakpoint
CREATE TRIGGER mh_bill AFTER INSERT ON mh_actions WHEN NEW.kind IN ('invoice','payment')
BEGIN
  SELECT CASE WHEN NEW.kind='invoice' AND NOT EXISTS (SELECT 1 FROM mh_orders WHERE id=NEW.target AND shipped=quantity)
    THEN RAISE(ABORT,'mh_shipment_required') END;
  INSERT INTO mh_invoices(id,reference,amount,due_on,created_at)
    SELECT id,json_extract(NEW.payload,'$.reference'),amount,json_extract(NEW.payload,'$.date'),NEW.created_at
    FROM mh_orders WHERE NEW.kind='invoice' AND id=NEW.target;
  SELECT CASE WHEN NEW.kind='payment' AND NOT EXISTS (
    SELECT 1 FROM mh_invoices WHERE id=NEW.target AND json_extract(NEW.payload,'$.amount')<=amount-paid
  ) THEN RAISE(ABORT,'mh_cannot_pay') END;
  UPDATE mh_invoices SET paid=paid+json_extract(NEW.payload,'$.amount') WHERE NEW.kind='payment' AND id=NEW.target;
END;
