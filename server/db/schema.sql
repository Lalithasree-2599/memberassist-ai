-- MemberAssist AI schema. Applied on every server start and seed run.
-- Money is whole cents, calendar dates are YYYY-MM-DD, timestamps ISO-8601 UTC.

CREATE TABLE IF NOT EXISTS categories (
  code TEXT PRIMARY KEY CHECK (code IN ('student', 'early_career', 'professional', 'fellow', 'retired')),
  name TEXT NOT NULL,
  annual_dues_cents INTEGER NOT NULL CHECK (annual_dues_cents >= 0),
  eligibility_note TEXT
);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  member_number TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND email LIKE '%@example.org'),
  category_code TEXT NOT NULL REFERENCES categories(code),
  stored_status TEXT NOT NULL CHECK (stored_status IN ('active', 'suspended')),
  join_date TEXT NOT NULL,
  expiration_date TEXT NOT NULL,
  payment_plan TEXT NOT NULL CHECK (payment_plan IN ('annual', 'quarterly', 'monthly')),
  balance_due_cents INTEGER NOT NULL DEFAULT 0 CHECK (balance_due_cents >= 0),
  balance_due_date TEXT,
  auto_renew INTEGER NOT NULL CHECK (auto_renew IN (0, 1)),
  student_verified_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL UNIQUE REFERENCES members(id),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL CHECK (password_hash LIKE '$2%'),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS benefits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_code TEXT NOT NULL REFERENCES categories(code),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  paused_in_grace INTEGER NOT NULL CHECK (paused_in_grace IN (0, 1))
);

CREATE TABLE IF NOT EXISTS knowledge_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('faq', 'policy')),
  title TEXT NOT NULL,
  answer TEXT NOT NULL,
  keywords TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  title TEXT,
  channel TEXT NOT NULL DEFAULT 'web',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_conversations_member ON conversations (member_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  role TEXT NOT NULL CHECK (role IN ('member', 'assistant')),
  body TEXT NOT NULL,
  intent TEXT,
  resolved INTEGER CHECK (resolved IN (0, 1)),
  escalation_offer_state TEXT CHECK (escalation_offer_state IN ('open', 'declined', 'accepted', 'expired')),
  escalation_reason TEXT CHECK (escalation_reason IN ('no_match', 'human_requested', 'billing_dispute',
    'suspended', 'student_verification_expired', 'lapsed_over_12_months')),
  created_at TEXT NOT NULL,
  CHECK (role <> 'member' OR length(body) BETWEEN 1 AND 1000)
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id, id);

CREATE TABLE IF NOT EXISTS escalations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL UNIQUE REFERENCES conversations(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  state TEXT NOT NULL CHECK (state IN ('in_progress', 'created', 'failed', 'uncertain')),
  reason TEXT NOT NULL CHECK (reason IN ('no_match', 'human_requested', 'billing_dispute',
    'suspended', 'student_verification_expired', 'lapsed_over_12_months')),
  trigger_message_id INTEGER NOT NULL REFERENCES messages(id),
  jira_issue_key TEXT UNIQUE,
  attempt_started_at TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 0),
  last_error_code TEXT,
  last_error_detail TEXT,
  last_reconciled_at TEXT,
  resolved_by TEXT CHECK (resolved_by IN ('system', 'operator')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (state <> 'created' OR jira_issue_key IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS escalation_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  escalation_id INTEGER NOT NULL REFERENCES escalations(id),
  event TEXT NOT NULL CHECK (event IN ('claimed', 'created', 'failed', 'uncertain', 'not_configured',
    'search_found', 'search_empty', 'search_error', 'late_success',
    'operator_ticket_recorded', 'operator_confirmed_not_created', 'operator_refused')),
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_escalation_events ON escalation_events (escalation_id, id);
