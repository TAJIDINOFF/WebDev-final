// Shared helpers used by every page.

// fetch wrapper for our REST API: sends the httpOnly cookie, parses JSON, throws readable errors.
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  if (res.status !== 204) {
    try { data = await res.json(); } catch (e) { /* no JSON body */ }
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'Something went wrong. Please try again.');
    err.status = res.status;
    err.details = data && data.details;
    throw err;
  }
  return data;
}

// Tiny DOM builder. Text always goes in through textContent (never innerHTML),
// so book titles, names etc. cannot inject HTML/JS (XSS protection).
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : value);
  });
  [].concat(children).forEach((child) => {
    if (child) node.append(child);
  });
  return node;
}

// Bootstrap alert inside #alerts (replaces any previous one).
function showAlert(message, type = 'danger', details, targetId = 'alerts') {
  const box = document.getElementById(targetId);
  if (!box) return;
  const alert = el('div', { class: `alert alert-${type} alert-dismissible fade show`, role: 'alert' }, [
    el('span', { text: message }),
  ]);
  if (details && details.length) {
    alert.append(el('ul', { class: 'mb-0 mt-2' }, details.map((d) => el('li', { text: d.message }))));
  }
  alert.append(el('button', { type: 'button', class: 'btn-close', 'data-bs-dismiss': 'alert', 'aria-label': 'Close' }));
  box.replaceChildren(alert);
  if (targetId === 'alerts') window.scrollTo({ top: 0, behavior: 'smooth' });
}

const money = (v) => `£${Number(v).toFixed(2)}`;

// Bootstrap pagination into the <ul> `list`; calls onPage(n) when a page is chosen.
function renderPagination(list, page, total, pageSize, onPage) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  list.replaceChildren();
  if (pages <= 1) return;
  const item = (label, target, disabled, active) => {
    const link = el('a', { class: 'page-link', href: '#', text: label });
    link.addEventListener('click', (e) => { e.preventDefault(); if (!disabled && !active) onPage(target); });
    return el('li', { class: `page-item${disabled ? ' disabled' : ''}${active ? ' active' : ''}` }, [link]);
  };
  list.append(item('Previous', page - 1, page === 1, false));
  for (let p = 1; p <= pages; p += 1) list.append(item(String(p), p, false, p === page));
  list.append(item('Next', page + 1, page === pages, false));
}

const isLoggedIn = () => document.body.dataset.loggedIn === 'true';

// Cover image with a placeholder if the URL is missing or fails to load.
function coverImage(book, extraClass = '') {
  const img = el('img', {
    class: `book-cover ${extraClass}`.trim(),
    src: book.cover_url || '/images/no-cover.svg',
    alt: `Cover of ${book.title}`,
    loading: 'lazy',
  });
  img.addEventListener('error', () => { img.src = '/images/no-cover.svg'; }, { once: true });
  return img;
}

// Borrow a book; resolves with a message for the caller to display.
async function borrowBook(bookId) {
  const { loan } = await api('/loans', { method: 'POST', body: { book_id: bookId } });
  return `Borrowed! Please return it by ${loan.due_date}.`;
}

// Logout button (in the navbar on every page).
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    try { await api('/auth/logout', { method: 'POST' }); } finally { window.location.href = '/'; }
  });
}
