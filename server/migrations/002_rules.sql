-- Rules that hold no matter which part of the server writes to the database.
-- Ported from the Supabase migrations; the comments say where they differ.

-- ------------------------------------------------------- product name and photo
-- Every product name starts with its brand exactly once.
CREATE FUNCTION enforce_product_brand_prefix() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  chosen_brand text;
  old_brand text;
  base_name text := btrim(NEW.name);
BEGIN
  SELECT name INTO chosen_brand FROM brands WHERE id = NEW.brand_id;
  IF chosen_brand IS NULL THEN
    RAISE EXCEPTION 'A valid brand is required for every product' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.brand_id IS DISTINCT FROM NEW.brand_id THEN
    SELECT name INTO old_brand FROM brands WHERE id = OLD.brand_id;
    IF old_brand IS NOT NULL AND lower(left(base_name, length(old_brand) + 1)) = lower(old_brand || ' ') THEN
      base_name := btrim(substr(base_name, length(old_brand) + 1));
    END IF;
  END IF;
  WHILE lower(left(base_name, length(chosen_brand) + 1)) = lower(chosen_brand || ' ') LOOP
    base_name := btrim(substr(base_name, length(chosen_brand) + 1));
  END LOOP;
  IF base_name = '' OR lower(base_name) = lower(chosen_brand) THEN
    RAISE EXCEPTION 'Product name cannot contain only the brand' USING ERRCODE = '23514';
  END IF;
  NEW.name := chosen_brand || ' ' || base_name;
  RETURN NEW;
END $$;
CREATE TRIGGER products_enforce_brand_prefix BEFORE INSERT OR UPDATE OF name, brand_id ON products
  FOR EACH ROW EXECUTE FUNCTION enforce_product_brand_prefix();

CREATE FUNCTION sync_product_names_after_brand_rename() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.name IS DISTINCT FROM NEW.name THEN
    UPDATE products
    SET name = CASE
      WHEN lower(left(name, length(OLD.name) + 1)) = lower(OLD.name || ' ') THEN btrim(substr(name, length(OLD.name) + 1))
      ELSE name
    END
    WHERE brand_id = NEW.id; -- the trigger above puts the new brand name in front
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER brands_sync_product_names AFTER UPDATE OF name ON brands
  FOR EACH ROW EXECUTE FUNCTION sync_product_names_after_brand_rename();

CREATE FUNCTION sync_product_primary_image() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.images IS DISTINCT FROM OLD.images THEN
    NEW.image_url := NEW.images[1];
  ELSIF cardinality(NEW.images) > 0 THEN
    NEW.image_url := NEW.images[1];
  ELSIF btrim(coalesce(NEW.image_url, '')) <> '' THEN
    NEW.images := ARRAY[NEW.image_url];
  ELSE
    NEW.image_url := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER products_sync_primary_image BEFORE INSERT OR UPDATE OF images, image_url ON products
  FOR EACH ROW EXECUTE FUNCTION sync_product_primary_image();

-- --------------------------------------------------------------- order history
CREATE FUNCTION snapshot_order_item_product() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.product_id IS NOT NULL AND NEW.product_name_snapshot IS NULL THEN
    SELECT name, coalesce(images[1], image_url) INTO NEW.product_name_snapshot, NEW.product_image_snapshot
    FROM products WHERE id = NEW.product_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER order_items_snapshot_product BEFORE INSERT ON order_items
  FOR EACH ROW EXECUTE FUNCTION snapshot_order_item_product();

-- ------------------------------------------------------------ order status rules
-- Differs from Supabase: a Razorpay order can never be cancelled by a plain
-- status change, whoever makes it, because money may need refunding first.
CREATE FUNCTION guard_order_fulfilment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  paid_online boolean := OLD.payment_provider IS NOT DISTINCT FROM 'razorpay'
    OR OLD.payment_method IS NOT DISTINCT FROM 'razorpay';
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF OLD.payment_id IS NOT NULL AND NEW.status = 'pending' THEN
    RAISE EXCEPTION 'A paid order cannot return to pending.' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'A cancelled order cannot be reopened.' USING ERRCODE = '23514';
  END IF;
  IF paid_online AND NEW.status = 'cancelled' THEN
    RAISE EXCEPTION 'Razorpay orders need a payment or refund check before cancellation.' USING ERRCODE = '23514';
  END IF;
  IF paid_online AND NEW.status IN ('confirmed', 'processing', 'shipped', 'delivered')
    AND NEW.payment_status IS DISTINCT FROM 'captured' THEN
    RAISE EXCEPTION 'A Razorpay order cannot be fulfilled before the payment is captured.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_guard_fulfilment BEFORE UPDATE OF status ON orders
  FOR EACH ROW EXECUTE FUNCTION guard_order_fulfilment();

-- Cancelling a UPI on Delivery order puts its stock back exactly once. Triggers
-- run in name order, so a rejected change (guard above) never reaches this one.
CREATE FUNCTION release_reserved_order_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE released record;
BEGIN
  -- Products are locked in the same order everywhere, so orders never deadlock.
  FOR released IN
    SELECT product_id, sum(quantity)::integer AS quantity FROM order_items
    WHERE order_id = NEW.id AND product_id IS NOT NULL GROUP BY product_id ORDER BY product_id
  LOOP
    UPDATE products SET stock = stock + released.quantity WHERE id = released.product_id;
  END LOOP;
  NEW.stock_reserved := false;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_release_reserved_stock BEFORE UPDATE OF status ON orders
  FOR EACH ROW WHEN (NEW.status = 'cancelled' AND OLD.status <> 'cancelled' AND OLD.stock_reserved)
  EXECUTE FUNCTION release_reserved_order_stock();

-- ------------------------------------------------------- UPI on Delivery placement
-- One step: check and lock stock, save the order, take the stock. PT409 means the
-- customer has to change something (sold out, hidden, or too many open orders).
CREATE FUNCTION place_upi_on_delivery_order(
  p_user_id uuid, p_address text, p_contact_phone text, p_items jsonb,
  p_subtotal_amount numeric, p_discount_percent numeric, p_discount_amount numeric,
  p_shipping_amount numeric, p_total_amount numeric,
  p_delivery_latitude double precision, p_delivery_longitude double precision, p_delivery_location_label text
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  new_order_id uuid;
  needed record;
  available integer;
  product_active boolean;
  items_subtotal numeric;
BEGIN
  -- New here: locking the customer makes the limit below hold even when two
  -- orders arrive at the same instant.
  PERFORM 1 FROM users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND OR btrim(coalesce(p_address, '')) = '' THEN
    RAISE EXCEPTION 'Order is missing the customer or address.' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM orders WHERE user_id = p_user_id AND stock_reserved AND status = 'pending') >= 3 THEN
    RAISE EXCEPTION 'You already have 3 UPI on Delivery orders waiting for confirmation. Please wait for them to be confirmed, or contact us.'
      USING ERRCODE = 'PT409';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order has no items.' USING ERRCODE = '22023';
  END IF;

  SELECT sum((item->>'price')::numeric * (item->>'quantity')::integer) INTO items_subtotal
  FROM jsonb_array_elements(p_items) AS item;
  IF items_subtotal IS DISTINCT FROM p_subtotal_amount
    OR p_total_amount IS DISTINCT FROM p_subtotal_amount - p_discount_amount + p_shipping_amount
    OR p_total_amount <= 0 THEN
    RAISE EXCEPTION 'Order totals do not add up.' USING ERRCODE = '22023';
  END IF;

  FOR needed IN
    SELECT (item->>'product_id')::uuid AS product_id, sum((item->>'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(p_items) AS item GROUP BY 1 ORDER BY 1
  LOOP
    SELECT stock, is_active INTO available, product_active FROM products
    WHERE id = needed.product_id FOR NO KEY UPDATE;
    IF NOT FOUND OR product_active IS NOT TRUE THEN
      RAISE EXCEPTION 'Unavailable product: %', needed.product_id USING ERRCODE = 'PT409';
    END IF;
    IF available < needed.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for %', needed.product_id USING ERRCODE = 'PT409';
    END IF;
    UPDATE products SET stock = stock - needed.quantity WHERE id = needed.product_id;
  END LOOP;

  INSERT INTO orders (
    user_id, total_amount, subtotal_amount, discount_percent, discount_amount, shipping_amount,
    address, contact_phone, payment_provider, payment_method, payment_status,
    delivery_latitude, delivery_longitude, delivery_location_label, stock_reserved
  ) VALUES (
    p_user_id, p_total_amount, p_subtotal_amount, p_discount_percent, p_discount_amount, p_shipping_amount,
    btrim(p_address), p_contact_phone, 'upi_on_delivery', 'upi_on_delivery', 'pending',
    p_delivery_latitude, p_delivery_longitude, nullif(btrim(p_delivery_location_label), ''), true
  ) RETURNING id INTO new_order_id;

  INSERT INTO order_items (order_id, product_id, quantity, price, variant_label)
  SELECT new_order_id, (item->>'product_id')::uuid, (item->>'quantity')::integer, (item->>'price')::numeric, item->>'variant_label'
  FROM jsonb_array_elements(p_items) AS item;
  RETURN new_order_id;
END $$;

-- ------------------------------------------------------------ Razorpay confirmation
-- The payment and its stock change are one step. The money is already taken, so a
-- shortage flags the order for staff instead of refusing it. Returns that flag.
CREATE FUNCTION confirm_razorpay_payment(p_order_id uuid, p_provider_order_id text, p_payment_id text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  target orders%ROWTYPE;
  needed record;
  available integer;
  shortfall boolean := false;
BEGIN
  SELECT * INTO target FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.' USING ERRCODE = 'P0002'; END IF;
  IF target.payment_provider IS DISTINCT FROM 'razorpay'
    OR target.payment_provider_order_id IS DISTINCT FROM p_provider_order_id THEN
    RAISE EXCEPTION 'Payment order mismatch.' USING ERRCODE = '23514';
  END IF;
  IF target.payment_id IS NOT NULL THEN
    IF target.payment_id <> p_payment_id THEN
      RAISE EXCEPTION 'Order already has another payment.' USING ERRCODE = '23505';
    END IF;
    RETURN target.inventory_issue; -- already confirmed: nothing more to do
  END IF;
  IF target.status <> 'pending' THEN
    RAISE EXCEPTION 'Order is not payable.' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = p_order_id) THEN
    RAISE EXCEPTION 'Order has no items.' USING ERRCODE = '23514';
  END IF;

  FOR needed IN
    SELECT product_id, sum(quantity)::integer AS quantity FROM order_items
    WHERE order_id = p_order_id GROUP BY product_id ORDER BY product_id NULLS LAST
  LOOP
    SELECT stock INTO available FROM products WHERE id = needed.product_id FOR NO KEY UPDATE;
    IF NOT FOUND OR available < needed.quantity THEN shortfall := true; END IF;
  END LOOP;
  IF NOT shortfall THEN
    UPDATE products SET stock = stock - required.quantity
    FROM (SELECT product_id, sum(quantity)::integer AS quantity FROM order_items WHERE order_id = p_order_id GROUP BY product_id) AS required
    WHERE products.id = required.product_id;
  END IF;

  UPDATE orders SET status = 'confirmed', payment_id = p_payment_id, payment_status = 'captured',
    payment_verified_at = now(), inventory_issue = shortfall
  WHERE id = p_order_id;
  RETURN shortfall;
END $$;

-- ---------------------------------------------------------------- random discount
-- Each customer has their own curve (guests share one). It rises with every piece
-- in the cart, from just above min_percent towards max_percent. The arithmetic is
-- identical to Supabase, so with the same secret every percent stays the same.
CREATE FUNCTION get_cart_discount_percent(p_pieces integer, p_user_id uuid)
RETURNS numeric LANGUAGE plpgsql STABLE AS $$
DECLARE
  settings discount_settings%ROWTYPE;
  v_secret text;
  v_customer text := coalesce(p_user_id::text, 'guest');
  v_half_pieces numeric;
  v_steps numeric := 0;
BEGIN
  SELECT * INTO settings FROM discount_settings WHERE id = 1;
  IF NOT FOUND OR NOT settings.enabled OR coalesce(p_pieces, 0) < 1 THEN RETURN 0; END IF;
  SELECT secret INTO v_secret FROM discount_secret WHERE id = 1;
  IF v_secret IS NULL THEN RETURN 0; END IF;

  -- Halfway to the maximum after 3 to 10 pieces, depending on the customer.
  v_half_pieces := 3 + ('x' || substr(md5(v_secret || '|curve|' || v_customer), 1, 8))::bit(32)::bigint / 4294967296.0 * 7;
  FOR i IN 1 .. least(p_pieces, 300) LOOP
    v_steps := v_steps + 0.5 + ('x' || substr(md5(v_secret || '|' || v_customer || '|' || i), 1, 8))::bit(32)::bigint / 4294967296.0;
  END LOOP;
  RETURN round(settings.min_percent + (settings.max_percent - settings.min_percent) * (1 - power(2::numeric, -v_steps / v_half_pieces)), 2);
END $$;

-- -------------------------------------------------------------------- brand removal
-- Removes the brand, its products and the categories only it used. Shared
-- categories, parents and past orders stay.
CREATE FUNCTION delete_brand_catalog(target_brand_id uuid, OUT deleted_products integer, OUT deleted_categories integer)
LANGUAGE plpgsql AS $$
DECLARE used uuid[];
BEGIN
  PERFORM 1 FROM brands WHERE id = target_brand_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Brand not found.' USING ERRCODE = 'P0002'; END IF;
  SELECT coalesce(array_agg(DISTINCT category_id), '{}') INTO used FROM products
  WHERE brand_id = target_brand_id AND category_id IS NOT NULL;

  DELETE FROM products WHERE brand_id = target_brand_id;
  GET DIAGNOSTICS deleted_products = ROW_COUNT;
  DELETE FROM categories AS category
  WHERE category.id = ANY (used)
    AND NOT EXISTS (SELECT 1 FROM categories AS child WHERE child.parent_id = category.id)
    AND NOT EXISTS (SELECT 1 FROM products WHERE category_id = category.id);
  GET DIAGNOSTICS deleted_categories = ROW_COUNT;
  DELETE FROM brands WHERE id = target_brand_id;
END $$;

-- ------------------------------------------------------------- counts for the shop
-- Categories that hold live products (their own or below them), with one photo.
CREATE VIEW category_cards AS
WITH RECURSIVE tree AS (
  SELECT id, id AS root_id, name AS root_name FROM categories WHERE parent_id IS NULL
  UNION ALL
  SELECT c.id, t.root_id, t.root_name FROM categories c JOIN tree t ON c.parent_id = t.id
), below AS (
  SELECT id AS ancestor_id, id AS category_id FROM categories
  UNION ALL
  SELECT b.ancestor_id, c.id FROM below b JOIN categories c ON c.parent_id = b.category_id
)
SELECT c.id, c.name, c.slug, c.parent_id, c.image_url, c.display_order, t.root_id, t.root_name,
  count(DISTINCT p.id)::integer AS product_count,
  coalesce(c.image_url, min(p.image_url)) AS thumbnail_url
FROM categories c
JOIN tree t ON t.id = c.id
JOIN below b ON b.ancestor_id = c.id
JOIN products p ON p.category_id = b.category_id AND p.is_active
GROUP BY c.id, t.root_id, t.root_name;

CREATE VIEW brand_cards AS
SELECT b.id, b.name, b.slug, b.logo_url, b.display_order, count(p.id)::integer AS product_count
FROM brands b JOIN products p ON p.brand_id = b.id AND p.is_active
WHERE b.is_active GROUP BY b.id;
