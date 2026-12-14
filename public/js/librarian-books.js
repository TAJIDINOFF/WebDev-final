// Librarian: add / edit / delete books (table + Bootstrap modal form).
const rows = document.getElementById('bookRows');
const paginationList = document.getElementById('pagination');
const searchBox = document.getElementById('search');
const bookForm = document.getElementById('bookForm');
const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById('bookModal'));
const PER_PAGE = 10;

let currentPage = 1;
let editingId = null;     // null = adding a new book

function rowFor(book) {
  const edit = el('button', { type: 'button', class: 'btn btn-outline-primary btn-sm me-1', text: 'Edit' });
  edit.addEventListener('click', () => openForm(book));
  const del = el('button', { type: 'button', class: 'btn btn-outline-danger btn-sm', text: 'Delete' });
  del.addEventListener('click', () => removeBook(book));
  return el('tr', {}, [
    el('td', {}, [book.title, el('div', { class: 'small text-muted', text: book.author })]),
    el('td', { class: 'd-none d-md-table-cell', text: book.category || '—' }),
    el('td', { text: `${book.available_copies} / ${book.total_copies}` }),
    el('td', { class: 'text-nowrap' }, [edit, del]),
  ]);
}

async function load(page = 1) {
  currentPage = page;
  const params = new URLSearchParams({ page, limit: PER_PAGE });
  if (searchBox.value.trim()) params.set('search', searchBox.value.trim());
  try {
    const data = await api(`/books?${params}`);
    rows.replaceChildren(...(data.books.length
      ? data.books.map(rowFor)
      : [el('tr', {}, [el('td', { colspan: 4, class: 'text-muted', text: 'No books found.' })])]));
    renderPagination(paginationList, data.page, data.total, PER_PAGE, load);
  } catch (err) {
    showAlert(err.message);
  }
}

function openForm(book) {
  editingId = book ? book.id : null;
  bookForm.classList.remove('was-validated');
  document.getElementById('modalAlerts').replaceChildren();
  document.getElementById('bookModalTitle').textContent = book ? 'Edit book' : 'Add book';
  bookForm.title.value = book ? book.title : '';
  bookForm.author.value = book ? book.author : '';
  bookForm.isbn.value = (book && book.isbn) || '';
  bookForm.total_copies.value = book ? book.total_copies : 1;
  bookForm.category_id.value = (book && book.category_id) || '';
  bookForm.cover_url.value = (book && book.cover_url) || '';
  modal.show();
}

bookForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  bookForm.classList.add('was-validated');
  if (!bookForm.checkValidity()) return;

  // PUT replaces the whole record, so every field is always sent.
  const body = {
    title: bookForm.title.value.trim(),
    author: bookForm.author.value.trim(),
    isbn: bookForm.isbn.value.trim() || null,
    category_id: bookForm.category_id.value ? Number(bookForm.category_id.value) : null,
    total_copies: Number(bookForm.total_copies.value),
    cover_url: bookForm.cover_url.value.trim() || null,
  };
  const submit = bookForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await api(editingId ? `/books/${editingId}` : '/books', { method: editingId ? 'PUT' : 'POST', body });
    modal.hide();
    showAlert(editingId ? 'Book updated.' : 'Book added.', 'success');
    load(currentPage);
  } catch (err) {
    showAlert(err.message, 'danger', err.details, 'modalAlerts');
  } finally {
    submit.disabled = false;
  }
});

async function removeBook(book) {
  if (!window.confirm(`Delete "${book.title}"? This cannot be undone.`)) return;
  try {
    await api(`/books/${book.id}`, { method: 'DELETE' });
    showAlert('Book deleted.', 'success');
    load(currentPage);
  } catch (err) {
    showAlert(err.message);     // e.g. 409: the book has loan history
  }
}

document.getElementById('addBook').addEventListener('click', () => openForm(null));
let timer;
searchBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load(1), 300); });

(async () => {
  try {
    const { categories } = await api('/categories');
    categories.forEach((c) => bookForm.category_id.append(el('option', { value: c.id, text: c.name })));
  } catch (err) { /* the category list stays empty */ }
  load(1);
})();
