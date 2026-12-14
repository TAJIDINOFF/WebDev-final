// Profile page: edit own name/email and change password.
const profileForm = document.getElementById('profileForm');
const passwordForm = document.getElementById('passwordForm');

(async () => {
  try {
    const { user } = await api('/auth/me');
    profileForm.full_name.value = user.full_name;
    profileForm.email.value = user.email;
  } catch (err) {
    if (err.status === 401) window.location.href = '/login?next=/profile';
    else showAlert(err.message);
  }
})();

profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  profileForm.classList.add('was-validated');
  if (!profileForm.checkValidity()) return;
  try {
    await api('/users/me', {
      method: 'PUT',
      body: { full_name: profileForm.full_name.value.trim(), email: profileForm.email.value.trim() },
    });
    window.location.reload();       // reload so the navbar shows the new name
  } catch (err) {
    showAlert(err.message, 'danger', err.details);
  }
});

const confirmField = document.getElementById('confirm_password');
const newField = document.getElementById('new_password');
const checkMatch = () => confirmField.setCustomValidity(confirmField.value === newField.value ? '' : 'mismatch');
newField.addEventListener('input', checkMatch);
confirmField.addEventListener('input', checkMatch);

passwordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  checkMatch();
  passwordForm.classList.add('was-validated');
  if (!passwordForm.checkValidity()) return;
  try {
    await api('/users/me/password', {
      method: 'PUT',
      body: { current_password: document.getElementById('current_password').value, new_password: newField.value },
    });
    passwordForm.reset();
    passwordForm.classList.remove('was-validated');
    showAlert('Password changed.', 'success');
  } catch (err) {
    showAlert(err.message, 'danger', err.details);
  }
});
