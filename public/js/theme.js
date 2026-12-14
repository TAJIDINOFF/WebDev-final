// Light / dark theme. Loaded synchronously in <head> so the saved theme is applied BEFORE the page paints
// (no white flash). It is an external file because the Content-Security-Policy forbids inline scripts.
// Choice order: the user's saved choice (localStorage), otherwise the operating-system preference.
(function () {
  var KEY = 'theme';
  var root = document.documentElement;

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }   // storage can be blocked
  }
  function preferred() {
    var s = saved();
    if (s === 'light' || s === 'dark') return s;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function apply(theme) {
    root.setAttribute('data-bs-theme', theme);   // Bootstrap 5.3 colour modes read this attribute
    var btn = document.getElementById('themeToggle');
    if (btn) {
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    }
  }

  apply(preferred());

  document.addEventListener('DOMContentLoaded', function () {
    apply(root.getAttribute('data-bs-theme') || preferred());
    var btn = document.getElementById('themeToggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, next); } catch (e) { /* ignore */ }
      apply(next);
    });
  });
})();
