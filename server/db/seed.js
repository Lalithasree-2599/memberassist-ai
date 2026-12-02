// Seeds the database: 5 categories, benefits, 25 FAQs/policies, 50 members
// and 5 demo logins. Safe to re-run: members are updated by member number
// (dates refresh to the new seed day), knowledge and benefits are replaced,
// and conversations and escalations are kept.
//
// Run: npm run seed

const path = require('node:path');
const bcrypt = require('bcryptjs');
const { openDb, transaction } = require('./connection');
const { addDays, localDate, isoTimestamp } = require('../lib/dates');
const { newId } = require('../lib/ids');
const data = require('./seedData');

// Default join date by category, used when a member row doesn't set one.
const DEFAULT_JOIN_YEAR = { student: 2024, early_career: 2021, professional: 2011, fellow: 1999, retired: 1988 };

function memberRow(row, index, today, nowIso) {
  const [memberNumber, first, last, category, plan, scenario, expOffset, opts = {}] = row;
  const email = opts.email || `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@example.org';
  const balance = opts.balance || 0;
  const month = String((index % 12) + 1).padStart(2, '0');
  const day = String((index % 27) + 1).padStart(2, '0');
  return {
    member_number: memberNumber,
    first_name: first,
    last_name: last,
    email,
    category_code: category,
    stored_status: scenario === 'suspended' ? 'suspended' : 'active',
    join_date: opts.join || `${DEFAULT_JOIN_YEAR[category] + (index % 4)}-${month}-${day}`,
    expiration_date: addDays(today, expOffset),
    payment_plan: plan,
    balance_due_cents: balance,
    balance_due_date: balance > 0 ? addDays(today, opts.dueOffset || 0) : null,
    auto_renew: opts.autoRenew || 0,
    student_verified_until: category === 'student' ? addDays(today, opts.verifiedOffset ?? 365) : null,
    now: nowIso,
  };
}

function seed({ dbPath, today = localDate(new Date()), log = console.log } = {}) {
  const db = openDb(dbPath);
  const nowIso = isoTimestamp(new Date());
  const passwordHash = bcrypt.hashSync(data.DEMO_PASSWORD, 10);

  transaction(db, () => {
    const upsertCategory = db.prepare(`
      INSERT INTO categories (code, name, annual_dues_cents, eligibility_note)
      VALUES (:code, :name, :annual_dues_cents, :eligibility_note)
      ON CONFLICT(code) DO UPDATE SET name = excluded.name,
        annual_dues_cents = excluded.annual_dues_cents, eligibility_note = excluded.eligibility_note`);
    data.categories.forEach((c) => upsertCategory.run(c));

    db.exec('DELETE FROM benefits; DELETE FROM knowledge_articles;');
    const addBenefit = db.prepare('INSERT INTO benefits (category_code, title, description, paused_in_grace) VALUES (?, ?, ?, ?)');
    data.benefits.forEach((b) => addBenefit.run(...b));
    const addArticle = db.prepare('INSERT INTO knowledge_articles (kind, title, answer, keywords) VALUES (?, ?, ?, ?)');
    data.knowledge.forEach((k) => addArticle.run(...k));

    const upsertMember = db.prepare(`
      INSERT INTO members (id, member_number, first_name, last_name, email, category_code, stored_status,
        join_date, expiration_date, payment_plan, balance_due_cents, balance_due_date, auto_renew,
        student_verified_until, created_at, updated_at)
      VALUES (:id, :member_number, :first_name, :last_name, :email, :category_code, :stored_status,
        :join_date, :expiration_date, :payment_plan, :balance_due_cents, :balance_due_date, :auto_renew,
        :student_verified_until, :now, :now)
      ON CONFLICT(member_number) DO UPDATE SET first_name = excluded.first_name, last_name = excluded.last_name,
        email = excluded.email, category_code = excluded.category_code, stored_status = excluded.stored_status,
        join_date = excluded.join_date, expiration_date = excluded.expiration_date,
        payment_plan = excluded.payment_plan, balance_due_cents = excluded.balance_due_cents,
        balance_due_date = excluded.balance_due_date, auto_renew = excluded.auto_renew,
        student_verified_until = excluded.student_verified_until, updated_at = excluded.updated_at`);
    data.members.forEach((row, i) => upsertMember.run({ id: newId(), ...memberRow(row, i, today, nowIso) }));

    // Exactly five login accounts: remove any others, then upsert P1-P5.
    const placeholders = data.loginMemberNumbers.map(() => '?').join(',');
    db.prepare(`DELETE FROM users WHERE member_id NOT IN
      (SELECT id FROM members WHERE member_number IN (${placeholders}))`).run(...data.loginMemberNumbers);
    const upsertUser = db.prepare(`
      INSERT INTO users (id, member_id, email, password_hash, created_at)
      SELECT ?, id, email, ?, ? FROM members WHERE member_number = ?
      ON CONFLICT(member_id) DO UPDATE SET email = excluded.email, password_hash = excluded.password_hash`);
    data.loginMemberNumbers.forEach((num) => upsertUser.run(newId(), passwordHash, nowIso, num));
  });

  const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  const summary = {
    members: count('members'),
    users: count('users'),
    categories: count('categories'),
    benefits: count('benefits'),
    knowledge_articles: count('knowledge_articles'),
    conversations: count('conversations'),
  };
  const logins = db.prepare(`SELECT m.first_name, m.last_name, u.email FROM users u
    JOIN members m ON m.id = u.member_id ORDER BY m.member_number`).all();
  db.close();

  log(`Seeded ${dbPath} for seed date ${today}:`);
  log(`  ${summary.members} members, ${summary.users} demo logins, ${summary.categories} categories, ` +
    `${summary.benefits} benefits, ${summary.knowledge_articles} FAQs and policies ` +
    `(${summary.conversations} existing conversations kept).`);
  log('Demo logins (local synthetic-data demonstrations only):');
  logins.forEach((u) => log(`  ${u.first_name} ${u.last_name}  ${u.email}`));
  log(`Demo password for all five: ${data.DEMO_PASSWORD}`);
  return summary;
}

if (require.main === module) {
  require('dotenv').config({ path: process.env.DOTENV_PATH || path.join(__dirname, '..', '.env'), quiet: true });
  const { resolveDbPath } = require('../config');
  seed({ dbPath: resolveDbPath(process.env.DB_PATH) });
}

module.exports = { seed };
