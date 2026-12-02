// Lower-cases a message and strips punctuation so keywords match reliably.
// Apostrophes are removed ("what's" -> "whats"); other punctuation becomes a space.
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// True when the normalized text contains the phrase as whole words.
function hasPhrase(normalizedText, phrase) {
  return ` ${normalizedText} `.includes(` ${phrase} `);
}

module.exports = { normalize, hasPhrase };
