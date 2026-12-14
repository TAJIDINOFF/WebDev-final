// Librarian: list of members with their loan counts.
const rows = document.getElementById('userRows');
const paginationList = document.getElementById('pagination');
const searchBox = document.getElementById('search');
const PER_PAGE = 15;

function rowFor(u) {
  return el('tr', {}, [
    el('td', { text: u.full_name }),
    el('td', { text: u.email }),
    el('td', {}, [el('span', { class: `badge ${u.role === 'librarian' ? 'text-bg-dark' : 'text-bg-light border'}`, text: u.role })]),
    el('td', { text: u.created_at.slice(0, 10) }),
    el('td', { text: String(u.active_loans) }),
    el('td', { class: u.overdue_loans ? 'text-danger fw-semibold' : '', text: String(u.overdue_loans) }),
  ]);
}

async function load(page = 1) {
  const params = new URLSearchParams({ page, limit: PER_PAGE });
  if (searchBox.value.trim()) params.set('search', searchBox.value.trim());
  try {
    const data = await api(`/users?${params}`);
    rows.replaceChildren(...(data.users.length
      ? data.users.map(rowFor)
      : [el('tr', {}, [el('td', { colspan: 6, class: 'text-muted', text: 'No members found.' })])]));
    renderPagination(paginationList, data.page, data.total, PER_PAGE, load);
  } catch (err) { showAlert(err.message); }
}

let timer;
searchBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load(1), 300); });
load(1);
