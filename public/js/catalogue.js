// Catalogue page: search / filter / pagination WITHOUT reloading the page.
const searchInput = document.getElementById('search');
const categorySelect = document.getElementById('category');
const availableOnly = document.getElementById('availableOnly');
const results = document.getElementById('results');
const pagination = document.getElementById('pagination');
const resultInfo = document.getElementById('resultInfo');
const PAGE_SIZE = 12;

let currentPage = 1;
let requestCounter = 0;   // lets us ignore slow responses that arrive out of order

function bookCard(book) {
  const available = book.available_copies > 0;

  const actions = [el('a', { class: 'btn btn-outline-primary btn-sm', href: `/books/${book.id}`, text: 'Details' })];
  if (available && isLoggedIn()) {
    const btn = el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: 'Borrow' });
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        showAlert(await borrowBook(book.id), 'success');
        loadBooks(currentPage);
      } catch (err) {
        showAlert(err.message);
        btn.disabled = false;
      }
    });
    actions.push(btn);
  } else if (available) {
    actions.push(el('a', { class: 'btn btn-primary btn-sm', href: '/login?next=/', text: 'Log in to borrow' }));
  }

  return el('div', { class: 'col' }, [
    el('div', { class: 'card h-100 shadow-sm' }, [
      coverImage(book, 'card-img-top'),
      el('div', { class: 'card-body' }, [
        el('h2', { class: 'card-title line-clamp-2', text: book.title }),
        el('p', { class: 'card-text text-muted small mb-1', text: book.author }),
        book.category ? el('span', { class: 'badge text-bg-light border me-1', text: book.category }) : null,
        el('span', {
          class: `badge ${available ? 'text-bg-success' : 'text-bg-secondary'}`,
          text: available ? `${book.available_copies} available` : 'Unavailable',
        }),
      ]),
      el('div', { class: 'card-footer bg-transparent d-flex gap-2 flex-wrap' }, actions),
    ]),
  ]);
}

function renderPagination(page, total) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  pagination.replaceChildren();
  if (pages <= 1) return;
  const item = (label, target, disabled, active) => {
    const link = el('a', { class: 'page-link', href: '#', text: label });
    link.addEventListener('click', (e) => { e.preventDefault(); if (!disabled && !active) loadBooks(target); });
    return el('li', { class: `page-item${disabled ? ' disabled' : ''}${active ? ' active' : ''}` }, [link]);
  };
  pagination.append(item('Previous', page - 1, page === 1, false));
  for (let p = 1; p <= pages; p += 1) pagination.append(item(String(p), p, false, p === page));
  pagination.append(item('Next', page + 1, page === pages, false));
}

async function loadBooks(page = 1) {
  currentPage = page;
  const myRequest = ++requestCounter;

  const params = new URLSearchParams({ page, limit: PAGE_SIZE });
  if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
  if (categorySelect.value) params.set('category_id', categorySelect.value);
  if (availableOnly.checked) params.set('available', 'true');

  try {
    const data = await api(`/books?${params}`);
    if (myRequest !== requestCounter) return;           // a newer search already started
    results.replaceChildren(...data.books.map(bookCard));
    resultInfo.textContent = data.total
      ? `Showing ${data.books.length} of ${data.total} book${data.total === 1 ? '' : 's'}`
      : 'No books match your search.';
    renderPagination(data.page, data.total);
  } catch (err) {
    showAlert(err.message);
  }
}

async function loadCategories() {
  try {
    const data = await api('/categories');
    data.categories.forEach((c) => categorySelect.append(el('option', { value: c.id, text: c.name })));
  } catch (err) { /* the filter simply stays on "All categories" */ }
}

// Debounce: wait until the user stops typing for 300 ms before searching.
let timer;
searchInput.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => loadBooks(1), 300); });
categorySelect.addEventListener('change', () => loadBooks(1));
availableOnly.addEventListener('change', () => loadBooks(1));

loadCategories();
loadBooks(1);
