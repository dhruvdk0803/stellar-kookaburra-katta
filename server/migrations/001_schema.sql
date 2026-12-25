-- Katta database. Catalogue and order tables match the ones used on Supabase, so
-- a backup loads straight in; accounts replace Supabase's own login tables.

-- ---------------------------------------------------------------- accounts
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  -- bcrypt. NULL for customers who only ever signed in with Google.
  password_hash text,
  email_verified_at timestamptz,
  name text,
  phone text,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  CONSTRAINT users_email_clean CHECK (email = lower(btrim(email)) AND position('@' IN email) > 1)
);
CREATE UNIQUE INDEX users_email_key ON users (email);

-- Only a hash of the cookie is stored, so a leaked table can't be used to sign in.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE google_accounts (
  google_sub text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX google_accounts_user_id_idx ON google_accounts (user_id);

CREATE TABLE email_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('confirm', 'reset')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_tokens_user_id_idx ON email_tokens (user_id, kind);

-- --------------------------------------------------------------- catalogue
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  slug text NOT NULL UNIQUE CHECK (slug <> ''),
  parent_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  image_url text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS DISTINCT FROM id)
);
CREATE INDEX categories_parent_id_idx ON categories (parent_id);

CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (btrim(name) <> ''),
  slug text NOT NULL UNIQUE CHECK (slug <> ''),
  logo_url text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  price numeric NOT NULL CONSTRAINT products_price_positive CHECK (price > 0),
  -- images[1] is the main photo; image_url is kept equal to it.
  image_url text,
  images text[] NOT NULL DEFAULT '{}',
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  brand_id uuid NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
  stock integer NOT NULL DEFAULT 0 CONSTRAINT products_stock_nonnegative CHECK (stock >= 0),
  is_active boolean NOT NULL DEFAULT true,
  variants jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(variants) = 'array'),
  specs jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(specs) = 'object'),
  return_policy text CHECK (char_length(return_policy) <= 4000),
  replacement_policy text CHECK (char_length(replacement_policy) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_id_idx ON products (category_id);
CREATE INDEX products_brand_id_idx ON products (brand_id);
CREATE INDEX products_live_newest_idx ON products (created_at DESC) WHERE is_active;

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (btrim(comment) <> '' AND char_length(comment) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_product_id_idx ON reviews (product_id, created_at DESC);

-- ------------------------------------------------------------------ orders
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- An account with orders can't be deleted: the orders are business records.
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  subtotal_amount numeric(12, 2) CHECK (subtotal_amount >= 0),
  discount_percent numeric(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 50),
  discount_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  shipping_amount numeric(12, 2) CHECK (shipping_amount >= 0),
  total_amount numeric NOT NULL CHECK (total_amount > 0),
  address text NOT NULL,
  contact_phone text CHECK (contact_phone ~ '^[0-9]{10}$'),
  delivery_latitude double precision CHECK (delivery_latitude BETWEEN -90 AND 90),
  delivery_longitude double precision CHECK (delivery_longitude BETWEEN -180 AND 180),
  delivery_location_label text CHECK (char_length(delivery_location_label) <= 500),
  payment_method text CHECK (payment_method IN ('razorpay', 'upi_on_delivery')),
  payment_provider text,
  payment_provider_order_id text,
  payment_id text,
  payment_status text,
  payment_verified_at timestamptz,
  -- True while the order holds stock taken when it was placed (UPI on Delivery).
  stock_reserved boolean NOT NULL DEFAULT false,
  -- Paid, but something sold out in between: staff must check before packing.
  inventory_issue boolean NOT NULL DEFAULT false,
  owner_notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((delivery_latitude IS NULL) = (delivery_longitude IS NULL))
);
CREATE INDEX orders_user_id_idx ON orders (user_id, created_at DESC);
CREATE INDEX orders_newest_idx ON orders (created_at DESC, id DESC);
CREATE UNIQUE INDEX orders_payment_provider_order_id_key
  ON orders (payment_provider, payment_provider_order_id) WHERE payment_provider_order_id IS NOT NULL;
CREATE UNIQUE INDEX orders_payment_id_key ON orders (payment_id) WHERE payment_id IS NOT NULL;

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  price numeric NOT NULL CHECK (price >= 0),
  variant_label text,
  -- Copied at the time of the order, so history survives product changes.
  product_name_snapshot text,
  product_image_snapshot text
);
CREATE INDEX order_items_order_id_idx ON order_items (order_id);
CREATE INDEX order_items_product_id_idx ON order_items (product_id);

-- ---------------------------------------------------------------- discount
CREATE TABLE discount_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  min_percent numeric(4, 2) NOT NULL DEFAULT 0.50,
  max_percent numeric(4, 2) NOT NULL DEFAULT 5.00,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (min_percent >= 0 AND min_percent <= max_percent AND max_percent <= 5)
);
INSERT INTO discount_settings DEFAULT VALUES;

-- Changing this re-rolls every customer's discount. Copy it from Supabase.
CREATE TABLE discount_secret (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  secret text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
INSERT INTO discount_secret DEFAULT VALUES;

-- -------------------------------------------------------------- operations
CREATE TABLE media (
  path text PRIMARY KEY,
  source_url text UNIQUE,
  width integer NOT NULL,
  height integer NOT NULL,
  bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_log_newest_idx ON admin_log (created_at DESC);
