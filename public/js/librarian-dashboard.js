// Librarian dashboard: counts, overdue loans, recent activity (one API request).
const statsBox = document.getElementById('stats');
const overdueRows = document.getElementById('overdueRows');
const recentList = document.getElementById('recent');

function statCard(label, value, tone = '') {
  return el('div', { class: 'col' }, [
    el('div', { class: `card h-100 text-center ${tone}` }, [
      el('div', { class: 'card-body py-3' }, [
        el('div', { class: 'fs-3 fw-semibold', text: String(value) }),
        el('div', { class: 'small text-muted', text: label }),
      ]),
    ]),
  ]);
}

async function markReturned(loan, button) {
  button.disabled = true;
  try {
    await api(`/loans/${loan.id}/return`, { method: 'POST' });
    showAlert(`"${loan.title}" marked as returned.`, 'success');
    load();
  } catch (err) {
    showAlert(err.message);
    button.disabled = false;
  }
}

async function load() {
  try {
    const { counts, overdue, recent } = await api('/dashboard');

    statsBox.replaceChildren(
      statCard('Book titles', counts.titles),
      statCard('Copies in library', `${counts.available_copies} / ${counts.total_copies}`),
      statCard('Members', counts.members),
      statCard('On loan', counts.active_loans),
      statCard('Overdue', counts.overdue_loans, counts.overdue_loans > 0 ? 'border-danger text-danger' : ''),
      statCard('Fines collected', money(counts.fines_collected))
    );

    if (!overdue.length) {
      overdueRows.replaceChildren(el('tr', {}, [el('td', { colspan: 5, class: 'text-muted', text: 'No overdue loans. 🎉' })]));
    } else {
      overdueRows.replaceChildren(...overdue.map((loan) => {
        const btn = el('button', { type: 'button', class: 'btn btn-outline-primary btn-sm', text: 'Mark returned' });
        btn.addEventListener('click', () => markReturned(loan, btn));
        return el('tr', {}, [
          el('td', {}, [loan.full_name, el('div', { class: 'small text-muted', text: loan.email })]),
          el('td', { text: loan.title }),
          el('td', { text: loan.due_date }),
          el('td', { class: 'text-danger fw-semibold', text: money(loan.current_fine) }),
          el('td', {}, [btn]),
        ]);
      }));
    }

    recentList.replaceChildren(...(recent.length ? recent.map((l) => el('li', { class: 'list-group-item d-flex justify-content-between flex-wrap' }, [
      el('span', {}, [el('strong', { text: l.full_name }), ` ${l.action} `, el('em', { text: l.title })]),
      el('span', { class: 'text-muted small', text: l.returned_at || l.borrowed_at }),
    ])) : [el('li', { class: 'list-group-item text-muted', text: 'Nothing has happened yet.' })]));
  } catch (err) {
    showAlert(err.message);
  }
}

load();
