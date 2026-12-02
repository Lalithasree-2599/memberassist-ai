// Synthetic seed content. Every person and email is fictional (@example.org).
// Dates are offsets in days from the seed day, so scenarios never go stale.

const categories = [
  { code: 'student', name: 'Student', annual_dues_cents: 7500, eligibility_note: 'Requires student verification valid through the renewal date.' },
  { code: 'early_career', name: 'Early Career', annual_dues_cents: 15000, eligibility_note: 'Up to 5 years after graduation.' },
  { code: 'professional', name: 'Professional', annual_dues_cents: 29500, eligibility_note: 'The standard category.' },
  { code: 'fellow', name: 'Fellow', annual_dues_cents: 39500, eligibility_note: 'Awarded, not self-selected.' },
  { code: 'retired', name: 'Retired', annual_dues_cents: 9500, eligibility_note: 'Must have been a member for 10 or more years.' },
];

// [category, title, description, paused_in_grace]
const benefits = [
  ['student', 'Student conference rate', 'Attend the Annual Practice Summit at the student member rate.', 1],
  ['student', 'Career center access', 'Browse internships and entry-level roles on the member job board.', 0],
  ['student', 'Student journal subscription', 'Digital access to the Journal of Professional Practice.', 0],
  ['early_career', 'Member event rates', 'Save 30% on conferences, workshops and regional events.', 1],
  ['early_career', 'Voting rights', 'Vote in board elections and bylaw changes.', 1],
  ['early_career', 'Mentoring program', 'Get matched with an experienced mentor for 12 months.', 0],
  ['early_career', 'Continuing education starter pack', 'Ten free on-demand CE courses each year.', 0],
  ['professional', 'Annual conference member rate', 'Save 40% on registration for the Annual Practice Summit.', 1],
  ['professional', 'Voting rights', 'Vote in board elections and bylaw changes.', 1],
  ['professional', 'Continuing education library', 'Unlimited access to 300+ on-demand CE courses.', 0],
  ['fellow', 'Annual conference member rate', 'Save 40% on registration for the Annual Practice Summit.', 1],
  ['fellow', 'Voting rights', 'Vote in board elections and bylaw changes.', 1],
  ['fellow', 'Continuing education library', 'Unlimited access to 300+ on-demand CE courses.', 0],
  ['fellow', 'Fellows network dinner', 'An invitation to the annual Fellows dinner and roundtable.', 0],
  ['retired', 'Member event rates', 'Save 30% on conferences, workshops and regional events.', 1],
  ['retired', 'Voting rights', 'Vote in board elections and bylaw changes.', 1],
  ['retired', 'Digital journal', 'Digital access to the Journal of Professional Practice.', 0],
  ['retired', 'Retired members network', 'Quarterly meetups and volunteer opportunities.', 0],
];

// [kind, title, answer, keywords]
const knowledge = [
  ['faq', 'How long is the grace period?', 'The grace period lasts 30 days after your expiration date. During the grace period you keep most benefits, but voting rights and member event rates are paused until you renew. You can renew during the grace period with no reinstatement fee.', 'grace period,how long is the grace,grace'],
  ['policy', 'Changing your membership category', 'To change your membership category, email the membership office with the category you want and any proof of eligibility (for example, graduation date for Early Career or years of membership for Retired). Category changes take effect at your next renewal. Fellow status is awarded and cannot be self-selected.', 'change my membership category,change category,change my category,switch category,category change,membership category,upgrade my membership,move to another category'],
  ['policy', 'Refund policy', 'Annual dues are refundable within 30 days of payment if you have not used member-only benefits. After 30 days, dues are non-refundable. Installment fees are never refunded. Refund requests are handled by the membership team.', 'refund policy,are dues refundable,refundable,money back'],
  ['policy', 'Renewal window', 'The renewal window opens 90 days before your expiration date and stays open through the 30-day grace period and up to 12 months after expiration. Renewing after the grace period counts as reinstatement and carries a $25.00 reinstatement fee.', 'renewal window,when can i renew,how early,renew early'],
  ['policy', 'Reinstatement fee', 'If you renew more than 30 days after your expiration date (and within 12 months), your renewal is a reinstatement and a one-time $25.00 reinstatement fee applies. After 12 months you need to rejoin as a new member.', 'reinstatement fee,reinstatement,late fee,reinstate'],
  ['policy', 'Student verification', 'Student members must keep their student verification current. Verification must be valid through the start of the new membership term. Upload a current enrollment letter through the membership office to re-verify.', 'student verification,verify my student status,student status,enrollment letter,re verify'],
  ['policy', 'Retired category eligibility', 'The Retired category is open to members who have been members for 10 or more years and have retired from full-time practice. Contact the membership office to switch to Retired at your next renewal.', 'retired category,retired eligibility,retire,retirement'],
  ['policy', 'Becoming a Fellow', 'Fellow status is awarded by the Fellows Committee each spring. Members need at least 10 years of membership and two nominations from current Fellows. Nominations open every January.', 'become a fellow,fellow status,fellowship,nomination,nominated'],
  ['policy', 'Early Career eligibility', 'Early Career membership is available for up to 5 years after graduation. After 5 years, members move to the Professional category at their next renewal.', 'early career eligibility,early career,after graduation,recent graduate'],
  ['faq', 'What payment plans are available?', 'You can pay annually, quarterly or monthly. Quarterly installments are your annual dues divided by 4 plus a 3% installment fee. Monthly installments are your annual dues divided by 12 plus a 5% installment fee.', 'payment plans,payment options,pay quarterly,pay monthly,installment plan,change my payment plan'],
  ['faq', 'What happens if I miss an installment?', 'An installment that is unpaid after its due date is overdue. If an installment is overdue by more than 60 days, the membership is suspended until the balance is cleared.', 'miss an installment,missed payment,late payment,overdue,missed installment'],
  ['faq', 'How does auto-renew work?', 'With auto-renew on, your membership renews automatically on your expiration date using your saved payment method. You can turn auto-renew on or off by contacting the membership office.', 'auto renew,autorenew,automatic renewal,turn off auto renew,renew automatically'],
  ['faq', 'How do I update my contact details?', 'To update your mailing address, phone number or email, contact the membership office. Profile editing is not available in this assistant.', 'update my address,change my address,contact details,update my email,change my email,phone number,mailing address'],
  ['faq', 'Where is my membership card?', 'Digital membership cards are emailed within 2 business days of joining or renewing. If you need a replacement card, ask the membership office.', 'membership card,member card,replacement card,id card'],
  ['faq', 'How do continuing education credits work?', 'Completed CE courses appear on your transcript within 5 business days. You can download a certificate for each course from the CE library.', 'continuing education,ce credits,ce credit,transcript,certificate,cpd'],
  ['faq', 'Do members get a discount on the annual conference?', 'Yes. Active members save on registration for the Annual Practice Summit. Members in the grace period pay the non-member rate until they renew.', 'conference discount,conference rate,summit registration,practice summit'],
  ['policy', 'Voting eligibility', 'Members in good standing in the Early Career, Professional, Fellow and Retired categories may vote in board elections and bylaw changes. Voting rights are paused during the grace period.', 'voting,vote,election,elections,bylaw'],
  ['policy', 'Transferring a membership', 'Memberships are personal and cannot be transferred to another person or organization.', 'transfer my membership,transfer membership,give my membership'],
  ['policy', 'Cancelling your membership', 'You can cancel at any time by contacting the membership office. Cancelling stops auto-renew; your benefits continue until your expiration date. See the refund policy for refunds.', 'cancel my membership,cancel membership,cancellation,quit membership,end my membership'],
  ['policy', 'Rejoining after 12 months', 'If your membership expired more than 12 months ago it cannot be renewed. You can rejoin as a new member at the current dues for your category.', 'rejoin,join again,new member,lapsed over 12 months'],
  ['faq', 'How do I get a receipt or invoice?', 'Receipts are emailed after each payment. For a copy of a past receipt or an invoice for your employer, contact the membership office.', 'receipt,invoice,proof of payment,tax receipt'],
  ['faq', 'Can my employer pay my dues?', 'Yes. Employers can pay dues directly. Ask the membership office for an invoice in your employer\'s name.', 'employer pay,company pay,employer paying,my employer'],
  ['faq', 'How do I access the journal?', 'Members can read the Journal of Professional Practice online from the member library. Your access follows your membership status.', 'journal,publication,member library,articles'],
  ['faq', 'How does the mentoring program work?', 'The mentoring program matches early-career members with experienced mentors for 12 months. Applications open each March and September.', 'mentoring,mentor,mentorship'],
  ['faq', 'How do I contact the membership office?', 'You can reach the membership office by email at membership@example.org, Monday to Friday, 9am to 5pm. I can also pass your question to the membership support team.', 'membership office,office hours,email address,phone the office,reach the office'],
];

// [member_number, first, last, category, plan, scenario, expiration offset, options]
// Scenario keys are described in SCENARIOS in seed.js.
const members = [
  // The five demo personas (P1-P5), then Helen Brooks (data only, no login).
  ['M-10432', 'Priya', 'Raman', 'professional', 'annual', 'active_eligible', 75, { join: '2014-03-11', autoRenew: 1 }],
  ['M-11873', 'Daniel', 'Kim', 'early_career', 'monthly', 'expiring_soon', 20, { join: '2022-06-02' }],
  ['M-10219', 'Sofia', 'Alvarez', 'fellow', 'quarterly', 'grace', -10, { join: '2003-09-15' }],
  ['M-12650', 'James', "O'Connor", 'professional', 'monthly', 'lapsed_balance', -75, { join: '2016-01-20', balance: 2581, dueOffset: -40, email: 'james.oconnor@example.org' }],
  ['M-20871', 'Marcus', 'Okafor', 'student', 'annual', 'student_expired', 30, { join: '2023-09-01', verifiedOffset: -10 }],
  ['M-30114', 'Helen', 'Brooks', 'retired', 'annual', 'active_not_yet', 210, { join: '1989-05-04', autoRenew: 1 }],
  ['M-10517', 'Aisha', 'Bello', 'professional', 'quarterly', 'active_eligible', 82],
  ['M-10688', 'Tomasz', 'Nowak', 'fellow', 'annual', 'active_eligible', 68, { autoRenew: 1 }],
  ['M-10790', 'Grace', 'Liu', 'early_career', 'annual', 'active_not_yet', 240],
  ['M-10845', 'Rafael', 'Mendes', 'professional', 'monthly', 'active_not_yet', 160],
  ['M-10912', 'Hannah', 'Schultz', 'retired', 'annual', 'active_not_yet', 300, { autoRenew: 1 }],
  ['M-11034', 'Kwame', 'Mensah', 'fellow', 'quarterly', 'active_not_yet', 130],
  ['M-11156', 'Leila', 'Haddad', 'professional', 'annual', 'expiring_soon', 45],
  ['M-11290', 'Owen', 'Gallagher', 'retired', 'quarterly', 'expiring_soon', 12],
  ['M-11342', 'Mei', 'Tanaka', 'student', 'annual', 'expiring_soon', 50, { verifiedOffset: 400 }],
  ['M-11478', 'Diego', 'Herrera', 'early_career', 'quarterly', 'grace', -5],
  ['M-11520', 'Fatima', 'Rahman', 'professional', 'annual', 'grace', -22],
  ['M-11667', 'Lars', 'Johansson', 'retired', 'annual', 'grace', -28],
  ['M-11703', 'Chloe', 'Martin', 'student', 'monthly', 'grace', -15, { verifiedOffset: 300 }],
  ['M-11849', 'Ibrahim', 'Yusuf', 'professional', 'annual', 'lapsed_reinstate', -45],
  ['M-11951', 'Natalie', 'Fournier', 'early_career', 'monthly', 'lapsed_reinstate', -120],
  ['M-12036', 'Samuel', 'Adeyemi', 'fellow', 'annual', 'lapsed_reinstate', -300],
  ['M-12188', 'Elena', 'Petrova', 'retired', 'annual', 'lapsed_reinstate', -200],
  ['M-12274', 'Victor', 'Castillo', 'professional', 'quarterly', 'lapsed_balance', -62, { balance: 7596, dueOffset: -30 }],
  ['M-12391', 'Priyanka', 'Shah', 'early_career', 'monthly', 'lapsed_balance', -80, { balance: 1313, dueOffset: -50 }],
  ['M-12445', 'George', 'Whitaker', 'professional', 'monthly', 'upcoming_balance', 35, { balance: 2581, dueOffset: 5 }],
  ['M-12563', 'Amara', 'Nwosu', 'fellow', 'quarterly', 'upcoming_balance', 25, { balance: 10171, dueOffset: 10 }],
  ['M-12704', 'Benjamin', 'Carter', 'professional', 'annual', 'lapsed_over_12', -420],
  ['M-12817', 'Yuki', 'Sato', 'early_career', 'annual', 'lapsed_over_12', -500],
  ['M-12960', 'Rosa', 'Delgado', 'retired', 'annual', 'lapsed_over_12', -610],
  ['M-13052', 'Patrick', 'Doyle', 'professional', 'monthly', 'suspended', 40, { balance: 5162, dueOffset: -75 }],
  ['M-13179', 'Ngozi', 'Eze', 'early_career', 'monthly', 'suspended', -15, { balance: 2626, dueOffset: -70 }],
  ['M-13281', 'Andrei', 'Popescu', 'fellow', 'quarterly', 'suspended', 200],
  ['M-20915', 'Lucas', 'Ferreira', 'student', 'annual', 'student_expired', 15, { verifiedOffset: -30 }],
  ['M-21037', 'Zara', 'Ahmed', 'student', 'quarterly', 'student_expired', 60, { verifiedOffset: -5 }],
  ['M-21142', 'Ethan', 'Walsh', 'student', 'annual', 'active_eligible', 70, { verifiedOffset: 430 }],
  ['M-21268', 'Isabella', 'Romano', 'student', 'monthly', 'active_not_yet', 180, { verifiedOffset: 500 }],
  ['M-13398', 'Michael', 'Chen', 'professional', 'annual', 'active_not_yet', 330, { autoRenew: 1 }],
  ['M-13405', 'Sarah', 'Goldberg', 'fellow', 'annual', 'active_eligible', 88],
  ['M-13512', 'David', 'Okonkwo', 'professional', 'quarterly', 'expiring_soon', 58],
  ['M-13627', 'Julia', 'Novak', 'early_career', 'annual', 'active_eligible', 77],
  ['M-13744', 'Ahmed', 'Karimi', 'retired', 'annual', 'active_eligible', 85, { autoRenew: 1 }],
  ['M-13859', 'Laura', 'Bianchi', 'professional', 'monthly', 'grace', -1],
  ['M-13963', 'Kenji', 'Watanabe', 'fellow', 'annual', 'expiring_soon', 0],
  ['M-14071', 'Olivia', 'Bennett', 'professional', 'annual', 'lapsed_reinstate', -31],
  ['M-14186', 'Carlos', 'Ruiz', 'early_career', 'quarterly', 'active_not_yet', 95],
  ['M-14293', 'Anika', 'Patel', 'professional', 'annual', 'active_eligible', 90],
  ['M-14308', 'Thomas', 'Reid', 'retired', 'quarterly', 'lapsed_over_12', -400],
  ['M-14415', 'Emily', 'Dubois', 'fellow', 'monthly', 'lapsed_balance', -95, { balance: 3456, dueOffset: -45 }],
  ['M-14522', 'Noah', 'Fischer', 'early_career', 'annual', 'expiring_soon', 33],
];

// The five members with login accounts (P1-P5).
const loginMemberNumbers = ['M-10432', 'M-11873', 'M-10219', 'M-12650', 'M-20871'];

const DEMO_PASSWORD = 'MemberAssist-Demo-2026';

module.exports = { categories, benefits, knowledge, members, loginMemberNumbers, DEMO_PASSWORD };
