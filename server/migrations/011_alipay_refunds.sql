CREATE TABLE IF NOT EXISTS alipay_refunds (
  request_no VARCHAR(64) PRIMARY KEY,
  order_no VARCHAR(32) NOT NULL REFERENCES payment_orders(order_no),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_alipay_refunds_order ON alipay_refunds(order_no);
