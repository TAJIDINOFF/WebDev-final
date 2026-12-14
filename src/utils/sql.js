// Escape LIKE wildcards so a search for "100%" matches the literal text.
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

module.exports = { escapeLike };
