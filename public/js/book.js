// Book details page.
const page = document.getElementById('bookPage');
const details = document.getElementById('bookDetails');
const bookId = Number(page.dataset.bookId);

function render(book) {
  const available = book.available_copies > 0;

  const borrowArea = [];
  if (!available) {
    borrowArea.push(el('p', { class: 'text-muted', text: 'All copies are currently on loan.' }));
  } else if (isLoggedIn()) {
    const btn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Borrow this book' });
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        showAlert(await borrowBook(book.id), 'success');
        load();
      } catch (err) {
        showAlert(err.message);
        btn.disabled = false;
      }
    });
    borrowArea.push(btn);
  } else {
    borrowArea.push(el('a', { class: 'btn btn-primary', href: `/login?next=/books/${book.id}`, text: 'Log in to borrow' }));
  }

  details.replaceChildren(
    el('div', { class: 'col-12 col-md-4 col-lg-3' }, [coverImage(book, 'img-fluid rounded shadow-sm w-100')]),
    el('div', { class: 'col-12 col-md-8 col-lg-9' }, [
      el('h1', { class: 'h3', text: book.title }),
      el('p', { class: 'lead text-muted', text: `by ${book.author}` }),
      el('dl', { class: 'row' }, [
        el('dt', { class: 'col-sm-3', text: 'Category' }), el('dd', { class: 'col-sm-9', text: book.category || '—' }),
        el('dt', { class: 'col-sm-3', text: 'ISBN' }), el('dd', { class: 'col-sm-9', text: book.isbn || '—' }),
        el('dt', { class: 'col-sm-3', text: 'Availability' }),
        el('dd', { class: 'col-sm-9', text: `${book.available_copies} of ${book.total_copies} copies available` }),
      ]),
      ...borrowArea,
    ])
  );
  document.title = `${book.title} | Library`;
}

async function load() {
  try {
    const { book } = await api(`/books/${bookId}`);
    render(book);
  } catch (err) {
    details.replaceChildren(el('p', { class: 'text-danger', text: err.status === 404 ? 'This book does not exist.' : err.message }));
  }
}

load();
