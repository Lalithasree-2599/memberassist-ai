// FAQ/policy search and benefits by category.

const { normalize } = require('./textUtils');

const MIN_ARTICLE_SCORE = 2;

function listBenefits(db, categoryCode) {
  return db.prepare('SELECT title, description, paused_in_grace FROM benefits WHERE category_code = ? ORDER BY id')
    .all(categoryCode);
}

function listArticles(db) {
  return db.prepare('SELECT id, kind, title, answer, keywords FROM knowledge_articles ORDER BY id').all();
}

// Scores each article by keyword overlap: a matched phrase scores its word
// count, a single word scores 1. Returns the best article above the threshold.
function bestArticle(articles, text) {
  const padded = ` ${normalize(text)} `;
  let best = null;
  for (const article of articles) {
    let score = 0;
    for (const raw of article.keywords.split(',')) {
      const keyword = normalize(raw);
      if (keyword && padded.includes(` ${keyword} `)) score += keyword.split(' ').length;
    }
    if (score >= MIN_ARTICLE_SCORE && (!best || score > best.score)) best = { article, score };
  }
  return best ? best.article : null;
}

function searchArticles(db, text) {
  return bestArticle(listArticles(db), text);
}

module.exports = { listBenefits, listArticles, bestArticle, searchArticles, MIN_ARTICLE_SCORE };
