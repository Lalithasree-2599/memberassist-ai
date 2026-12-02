// Basic typo tolerance for rule-based matching. No libraries, no LLM.
//
// A word in the member's message is corrected only when ALL of these hold:
//   1. it has at least MIN_WORD_LENGTH letters and isn't a known word
//      (a matcher keyword, a word from the FAQ text, or a common English word)
//   2. a keyword is within 1 edit (2 edits for words of 8+ letters), counting
//      an insertion, deletion, substitution or swap of two neighbouring letters
//   3. the keyword starts with the same letter
//   4. the closest keywords don't point at different topics (an ambiguous
//      correction is skipped, so a typo never turns into a wrong answer)
// Only matching uses the corrected text; the stored message is unchanged.

const MIN_WORD_LENGTH = 4;

// Common words that sit one edit away from a keyword and must never be changed.
const COMMON_WORDS = new Set([
  'does', 'done', 'dues', 'what', 'when', 'where', 'which', 'your', 'have', 'this', 'that', 'with', 'will',
  'about', 'much', 'many', 'would', 'could', 'should', 'need', 'want', 'know', 'tell', 'there', 'they',
  'then', 'than', 'from', 'still', 'fine', 'please', 'make', 'made', 'send', 'sent', 'said', 'paid',
  'feel', 'feet', 'free', 'here', 'hear', 'help', 'hold', 'just', 'like', 'more', 'most', 'next', 'only',
  'over', 'some', 'soon', 'sure', 'take', 'time', 'very', 'were', 'also', 'been', 'being', 'into',
  'year', 'years', 'month', 'months', 'week', 'today', 'date', 'dates', 'days', 'person', 'people',
  'member', 'members', 'number', 'name', 'email', 'account', 'staff', 'office', 'team', 'card',
  'cancel', 'change', 'update', 'address', 'login', 'password', 'event', 'events', 'state', 'states',
  // contractions after normalizing ("what's" -> "whats")
  'whats', 'dont', 'cant', 'wont', 'didnt', 'doesnt', 'isnt', 'thats', 'theres', 'youre', 'havent',
]);

// Edit distance with adjacent swaps (optimal string alignment), stopping early
// once it is certain to exceed `max`.
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [];
  for (let i = 0; i <= a.length; i++) rows.push([i]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, rows[i - 2][j - 2] + 1);
      rows[i][j] = d;
      rowMin = Math.min(rowMin, d);
    }
    if (rowMin > max) return max + 1;
  }
  return rows[a.length][b.length];
}

// Letters a candidate shares with the word at its start plus its end.
// "chargd" shares 6 with "charged" but only 5 with "charge".
function sharedEnds(word, keyword) {
  let start = 0;
  while (start < word.length && word[start] === keyword[start]) start++;
  let end = 0;
  while (end < word.length - start && word[word.length - 1 - end] === keyword[keyword.length - 1 - end]) end++;
  return start + end;
}

function allowedEdits(word) {
  return word.length >= 8 ? 2 : 1;
}

// keywords: Map of keyword -> { group, standalone }. group is a topic name,
// 'human', 'billing' or 'faq'; standalone is true when the word scores on its
// own (e.g. "dues"), not only inside a phrase (e.g. "due" in "amount due").
// known: Set of words that are never corrected.
// Returns the best keyword, or null when there's no single safe correction.
function correctWord(word, keywords, known) {
  if (word.length < MIN_WORD_LENGTH || /\d/.test(word)) return null;
  if (keywords.has(word) || known.has(word) || COMMON_WORDS.has(word)) return null;
  const max = allowedEdits(word);
  let best = [];
  let bestDistance = max + 1;
  for (const [keyword, { group, standalone }] of keywords) {
    if (keyword[0] !== word[0] || keyword.length < MIN_WORD_LENGTH - 1) continue;
    const d = editDistance(word, keyword, max);
    if (d < bestDistance) { bestDistance = d; best = [{ keyword, group, standalone }]; }
    else if (d === bestDistance && d <= max) best.push({ keyword, group, standalone });
  }
  if (best.length === 0) return null;
  if (new Set(best.map((b) => b.group)).size > 1) return null; // ambiguous across topics
  // Same topic: prefer a word that scores on its own ("duse" -> "dues", not "due"),
  // then the most letters shared at both ends ("chargd" -> "charged",
  // "helo" -> "hello"), then the closest in length.
  best.sort((x, y) => (Number(y.standalone) - Number(x.standalone))
    || (sharedEnds(word, y.keyword) - sharedEnds(word, x.keyword))
    || (Math.abs(x.keyword.length - word.length) - Math.abs(y.keyword.length - word.length)));
  return best[0].keyword;
}

// Corrects each word of an already-normalized message. Returns the new text
// and the list of corrections made, e.g. [{ from: 'benfits', to: 'benefits' }].
function correctText(normalizedText, keywords, known) {
  const corrections = [];
  const words = normalizedText.split(' ').filter(Boolean).map((word) => {
    const fixed = correctWord(word, keywords, known);
    if (!fixed) return word;
    corrections.push({ from: word, to: fixed });
    return fixed;
  });
  return { text: words.join(' '), corrections };
}

module.exports = { correctText, correctWord, editDistance, COMMON_WORDS, MIN_WORD_LENGTH };
