// Librarian: every loan, filter by status, mark returns.
const rows = document.getElementById('loanRows');
const paginationList = document.getElementById('pagination');
const filter = document.getElementById('statusFilter');
const PER_PAGE = 15;

let status = '';
let currentPage = 1;

function badge(loan) {
  if (loan.returned_at) return el('span', { class: 'badge text-bg-secondary', text: 'Returned' });
  if (loan.overdue) return el('span', { class: 'badge text-bg-danger', text: 'Overdue' });
  return el('span', { class: 'badge text-bg-success', text: 'On loan' });
}

function rowFor(loan) {
  let action = null;
  if (!loan.returned_at) {
    action = el('button', { type: 'button', class: 'btn btn-outline-primary btn-sm text-nowrap', text: 'Mark returned' });
    action.addEventListener('click', async () => {
      action.disabled = true;
      try {
        await api(`/loans/${loan.id}/return`, { method: 'POST' });
        showAlert(`"${loan.title}" marked as returned.`, 'success');
        load(currentPage);
      } catch (err) {
        showAlert(err.message);
        action.disabled = false;
      }
    });
  }
  return el('tr', {}, [
    el('td', {}, [loan.full_name, el('div', { class: 'small text-muted', text: loan.email })]),
    el('td', { text: loan.title }),
    el('td', { text: loan.borrowed_at }),
    el('td', { text: loan.due_date }),
    el('td', { text: loan.returned_at || '—' }),
    el('td', { class: Number(loan.current_fine) > 0 ? 'text-danger fw-semibold' : '', text: money(loan.current_fine) }),
    el('td', {}, [badge(loan)]),
    el('td', {}, [action]),
  ]);
}

async function load(page = 1) {
  currentPage = page;
  const params = new URLSearchParams({ page, limit: PER_PAGE });
  if (status) params.set('status', status);
  try {
    const data = await api(`/loans?${params}`);
    rows.replaceChildren(...(data.loans.length
      ? data.loans.map(rowFor)
      : [el('tr', {}, [el('td', { colspan: 8, class: 'text-muted', text: 'No loans found.' })])]));
    renderPagination(paginationList, data.page, data.total, PER_PAGE, load);
  } catch (err) { showAlert(err.message); }
}

filter.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-status]');
  if (!button) return;
  filter.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
  status = button.dataset.status;
  load(1);
});

load(1);
