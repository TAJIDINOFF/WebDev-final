// "My loans" page: history, fines and returning books.
const rows = document.getElementById('loanRows');
const summary = document.getElementById('fineSummary');

const money = (v) => `£${Number(v).toFixed(2)}`;

function statusBadge(loan) {
  if (loan.returned_at) return el('span', { class: 'badge text-bg-secondary', text: 'Returned' });
  if (loan.overdue) return el('span', { class: 'badge text-bg-danger', text: 'Overdue' });
  return el('span', { class: 'badge text-bg-success', text: 'On loan' });
}

function loanRow(loan) {
  let action = null;
  if (!loan.returned_at) {
    action = el('button', { type: 'button', class: 'btn btn-outline-primary btn-sm', text: 'Return' });
    action.addEventListener('click', async () => {
      action.disabled = true;
      try {
        await api(`/loans/${loan.id}/return`, { method: 'POST' });
        showAlert(`"${loan.title}" returned. Thank you!`, 'success');
        load();
      } catch (err) {
        showAlert(err.message);
        action.disabled = false;
      }
    });
  }
  return el('tr', {}, [
    el('td', {}, [el('a', { href: `/books/${loan.book_id}`, text: loan.title }), el('div', { class: 'small text-muted', text: loan.author })]),
    el('td', { text: loan.borrowed_at }),
    el('td', { text: loan.due_date }),
    el('td', { text: loan.returned_at || '—' }),
    el('td', { class: Number(loan.current_fine) > 0 ? 'text-danger fw-semibold' : '', text: money(loan.current_fine) }),
    el('td', {}, [statusBadge(loan)]),
    el('td', {}, [action]),
  ]);
}

async function load() {
  try {
    const data = await api('/loans/mine');
    if (!data.loans.length) {
      rows.replaceChildren(el('tr', {}, [el('td', { colspan: 7, class: 'text-muted' }, [
        'You have not borrowed anything yet. ', el('a', { href: '/', text: 'Browse the catalogue' }),
      ])]));
    } else {
      rows.replaceChildren(...data.loans.map(loanRow));
    }
    summary.replaceChildren();
    if (Number(data.outstanding_fines) > 0) {
      summary.append(el('div', { class: 'alert alert-warning', text:
        `Fines accrued on books you still have: ${money(data.outstanding_fines)}. Return them to settle the fine.` }));
    }
  } catch (err) {
    if (err.status === 401) { window.location.href = '/login?next=/my-loans'; return; }
    showAlert(err.message);
  }
}

load();
