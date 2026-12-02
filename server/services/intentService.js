// Rule-based intent matching. Transparent on purpose: anyone can read why a
// question matched. All keyword tables and thresholds live in this one file.
//
// Order: 0) basic typo correction (spelling.js), e.g. "benfits" -> "benefits"
//        1) overrides (asking for a human, billing disputes)
//        2) weighted topic keywords: the top topic must reach MIN_TOPIC_SCORE
//           and beat the runner-up by at least TOPIC_MARGIN
//        3) FAQ/policy keyword overlap (knowledgeService)
//        4) otherwise unresolved ("unknown")

const { normalize, hasPhrase } = require('./textUtils');
const knowledgeService = require('./knowledgeService');
const spelling = require('./spelling');

const MIN_TOPIC_SCORE = 3;
const TOPIC_MARGIN = 1;

const HUMAN_PHRASES = [
  'talk to someone', 'talk to somebody', 'talk to a person', 'talk to a human', 'talk to a real',
  'speak to someone', 'speak to somebody', 'speak to a person', 'speak to a human', 'speak with someone',
  'speak with a person', 'speak with a human', 'talk with someone', 'real person', 'a human', 'human agent',
  'live agent', 'live person', 'contact support', 'customer support', 'customer service', 'support team',
  'talk to support', 'speak to support', 'speak to staff', 'talk to staff', 'call me',
];

const BILLING_DISPUTE_PHRASES = [
  'charged twice', 'double charged', 'charged me twice', 'overcharged', 'over charged', 'wrong charge',
  'charged me', 'unauthorized charge', 'unauthorised charge', 'dispute', 'disputed', 'chargeback',
  'want a refund', 'get a refund', 'need a refund', 'request a refund', 'refund me', 'my refund',
  'refund my', 'i want my money back',
];

// [phrase, weight]
const TOPICS = {
  status: [
    ['membership status', 4], ['my status', 4], ['status', 3], ['still a member', 4], ['am i a member', 4],
    ['good standing', 4], ['am i active', 4], ['is my membership active', 4], ['active', 1], ['lapsed', 2],
    ['suspended', 2], ['current', 1],
  ],
  expiration: [
    ['expire', 4], ['expires', 4], ['expired', 3], ['expiration', 4], ['expiry', 4], ['end date', 4],
    ['run out', 3], ['runs out', 3], ['valid until', 4], ['good until', 4], ['how long do i have', 3],
    ['when does my membership end', 4], ['membership end', 3],
  ],
  renewal: [
    ['renew', 5], ['renewal', 5], ['renewing', 5], ['eligible', 2], ['eligibility', 2], ['reinstate', 2],
  ],
  dues: [
    ['dues', 5], ['owe', 5], ['balance', 4], ['how much', 2], ['pay', 2], ['payment', 2], ['installment', 3],
    ['each month', 2], ['per month', 2], ['every month', 2], ['each quarter', 2], ['per quarter', 2],
    ['cost', 2], ['price', 2], ['fee', 1], ['fees', 1], ['bill', 2], ['outstanding', 3], ['overdue', 3],
    ['payment plan', 3], ['amount due', 4],
  ],
  benefits: [
    ['benefit', 5], ['benefits', 5], ['perk', 4], ['perks', 4], ['what do i get', 4], ['what does my membership include', 5],
    ['included', 2], ['include', 2], ['includes', 2], ['what do i have access to', 4],
  ],
  greeting: [
    ['hello', 3], ['hi', 3], ['hey', 3], ['good morning', 3], ['good afternoon', 3], ['good evening', 3],
    ['what can you do', 4], ['what can you help with', 4], ['help', 1], ['thanks', 3], ['thank you', 3],
  ],
};

function anyPhrase(text, phrases) {
  return phrases.some((p) => hasPhrase(text, p));
}

// Phrases that belong to an FAQ, removed before topic scoring so their words
// don't trigger a topic ("auto renew" is not a renewal question).
const TOPIC_EXCLUSIONS = ['auto renew', 'autorenew', 'automatic renewal', 'miss an installment', 'missed installment',
  'missed payment', 'late payment', 'payment plans', 'payment options'];

function scoreTopics(normalizedText) {
  const text = TOPIC_EXCLUSIONS.reduce((t, phrase) => ` ${t} `.split(` ${phrase} `).join(' ').trim(), normalizedText);
  const scores = {};
  for (const [topic, phrases] of Object.entries(TOPICS)) {
    scores[topic] = phrases.reduce((sum, [phrase, weight]) => sum + (hasPhrase(text, phrase) ? weight : 0), 0);
  }
  return scores;
}

// Every single word the matcher knows, mapped to { group, standalone }.
// Topics come first, so a word shared with an FAQ keeps its topic.
function buildKeywords(articles) {
  const keywords = new Map();
  const add = (phrase, group) => {
    const words = normalize(phrase).split(' ').filter(Boolean);
    for (const word of words) {
      const standalone = words.length === 1;
      const existing = keywords.get(word);
      if (!existing) keywords.set(word, { group, standalone });
      else if (standalone && existing.group === group) existing.standalone = true;
    }
  };
  for (const [topic, phrases] of Object.entries(TOPICS)) for (const [phrase] of phrases) add(phrase, topic);
  for (const phrase of HUMAN_PHRASES) add(phrase, 'human');
  for (const phrase of BILLING_DISPUTE_PHRASES) add(phrase, 'billing');
  for (const phrase of TOPIC_EXCLUSIONS) add(phrase, 'faq');
  for (const article of articles) for (const phrase of article.keywords.split(',')) add(phrase, 'faq');
  return keywords;
}

// Words from the FAQ titles and answers are real words: never "correct" them.
function buildKnownWords(articles) {
  const known = new Set();
  for (const article of articles) {
    for (const word of normalize(`${article.title} ${article.answer}`).split(' ')) if (word) known.add(word);
  }
  return known;
}

const vocabularyCache = new WeakMap();
function vocabulary(articles) {
  if (!vocabularyCache.has(articles)) {
    vocabularyCache.set(articles, { keywords: buildKeywords(articles), known: buildKnownWords(articles) });
  }
  return vocabularyCache.get(articles);
}

// Returns { intent, reason?, article?, corrections }. `articles` is the knowledge table.
// `corrections` lists any typo fixes, e.g. [{ from: 'benfits', to: 'benefits' }].
function classify(message, articles) {
  const { keywords, known } = vocabulary(articles);
  const { text, corrections } = spelling.correctText(normalize(message), keywords, known);
  return { ...match(text, articles), corrections };
}

// Matches an already-normalized, typo-corrected message.
function match(text, articles) {
  if (anyPhrase(text, HUMAN_PHRASES)) return { intent: 'human_request', reason: 'human_requested' };
  if (anyPhrase(text, BILLING_DISPUTE_PHRASES)) return { intent: 'dues', reason: 'billing_dispute' };

  const ranked = Object.entries(scoreTopics(text)).sort((a, b) => b[1] - a[1]);
  const [[topTopic, topScore], [, secondScore]] = ranked;
  if (topScore >= MIN_TOPIC_SCORE && topScore - secondScore >= TOPIC_MARGIN) {
    // A greeting only wins when nothing else was mentioned.
    if (topTopic !== 'greeting' || secondScore === 0) return { intent: topTopic === 'renewal' ? 'renewal_eligibility' : topTopic };
  }

  const article = knowledgeService.bestArticle(articles, text);
  if (article) return { intent: 'knowledge', article };
  return { intent: 'unknown', reason: 'no_match' };
}

module.exports = { classify, scoreTopics, MIN_TOPIC_SCORE, TOPIC_MARGIN };
