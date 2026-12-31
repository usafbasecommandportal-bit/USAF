-- Personnel portal: authentication, sessions, audit, and personnel records live in PostgreSQL.

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'officer', 'personnel')),
  personnel_id TEXT,
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  ip INET,
  user_agent TEXT
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limits_reset_at_idx ON rate_limits (reset_at);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS audit_actor_id_idx ON audit_log (actor_id);
CREATE INDEX IF NOT EXISTS audit_created_at_idx ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_entity_idx ON audit_log (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS personnel (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rank TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'U.S. Air Force',
  component TEXT NOT NULL,
  specialty TEXT NOT NULL,
  unit TEXT NOT NULL,
  base TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  start_date DATE NOT NULL,
  clearance TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  skills TEXT[] NOT NULL DEFAULT '{}',
  assignments JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS personnel_status_idx ON personnel (status);
CREATE INDEX IF NOT EXISTS personnel_component_idx ON personnel (component);

-- A personnel account is linked to exactly one PostgreSQL record.
CREATE UNIQUE INDEX IF NOT EXISTS users_personnel_id_idx
  ON users (personnel_id)
  WHERE personnel_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS leave_requests (
  id BIGSERIAL PRIMARY KEY,
  personnel_id TEXT NOT NULL REFERENCES personnel(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual', 'emergency', 'parental', 'terminal', 'convalescent', 'ptdy')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days_requested NUMERIC(5,1) NOT NULL CHECK (days_requested > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'cancelled')),
  reason TEXT NOT NULL DEFAULT '',
  reviewer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  review_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leave_requests_personnel_idx ON leave_requests (personnel_id, created_at DESC);
CREATE INDEX IF NOT EXISTS leave_requests_status_idx ON leave_requests (status, start_date);

CREATE TABLE IF NOT EXISTS retirement_records (
  personnel_id TEXT PRIMARY KEY REFERENCES personnel(id) ON DELETE CASCADE,
  system TEXT NOT NULL DEFAULT 'BRS' CHECK (system IN ('BRS', 'High-36', 'Reserve')),
  service_years NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (service_years >= 0 AND service_years <= 50),
  base_pay_monthly NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (base_pay_monthly >= 0),
  tsp_percent NUMERIC(4,1) NOT NULL DEFAULT 5 CHECK (tsp_percent >= 0 AND tsp_percent <= 100),
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'planning', 'submitted', 'approved', 'retired')),
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
