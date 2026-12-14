// Librarian: add / rename / delete categories.
const rows = document.getElementById('categoryRows');
const form = document.getElementById('categoryForm');
const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById('categoryModal'));
let editingId = null;

function rowFor(cat) {
  const edit = el('button', { type: 'button', class: 'btn btn-outline-primary btn-sm me-1', text: 'Rename' });
  edit.addEventListener('click', () => openForm(cat));
  const del = el('button', { type: 'button', class: 'btn btn-outline-danger btn-sm', text: 'Delete' });
  del.addEventListener('click', async () => {
    if (!window.confirm(`Delete category "${cat.name}"? Its books will become uncategorised.`)) return;
    try {
      await api(`/categories/${cat.id}`, { method: 'DELETE' });
      showAlert('Category deleted.', 'success');
      load();
    } catch (err) { showAlert(err.message); }
  });
  return el('tr', {}, [el('td', { text: cat.name }), el('td', { class: 'text-end text-nowrap' }, [edit, del])]);
}

async function load() {
  try {
    const { categories } = await api('/categories');
    rows.replaceChildren(...(categories.length
      ? categories.map(rowFor)
      : [el('tr', {}, [el('td', { colspan: 2, class: 'text-muted', text: 'No categories yet.' })])]));
  } catch (err) { showAlert(err.message); }
}

function openForm(cat) {
  editingId = cat ? cat.id : null;
  form.classList.remove('was-validated');
  document.getElementById('modalAlerts').replaceChildren();
  document.getElementById('categoryModalTitle').textContent = cat ? 'Rename category' : 'Add category';
  form.name.value = cat ? cat.name : '';
  modal.show();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  form.classList.add('was-validated');
  if (!form.checkValidity()) return;
  try {
    await api(editingId ? `/categories/${editingId}` : '/categories', {
      method: editingId ? 'PUT' : 'POST',
      body: { name: form.name.value.trim() },
    });
    modal.hide();
    showAlert(editingId ? 'Category renamed.' : 'Category added.', 'success');
    load();
  } catch (err) {
    showAlert(err.message, 'danger', err.details, 'modalAlerts');
  }
});

document.getElementById('addCategory').addEventListener('click', () => openForm(null));
load();
