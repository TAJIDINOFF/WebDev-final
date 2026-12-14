// Login and registration forms: HTML5 validation first, then the API call.

// Only allow redirects to paths on THIS site (blocks open redirects such as ?next=https://evil.com).
function safeNext() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

async function submitForm(form, work) {
  form.classList.add('was-validated');
  if (!form.checkValidity()) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await work();
  } catch (err) {
    showAlert(err.message, 'danger', err.details);
    button.disabled = false;
  }
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitForm(loginForm, async () => {
      await api('/auth/login', {
        method: 'POST',
        body: { email: loginForm.email.value.trim(), password: loginForm.password.value },
      });
      window.location.href = safeNext();
    });
  });
}

const registerForm = document.getElementById('registerForm');
if (registerForm) {
  const confirm = registerForm.confirm;
  const checkMatch = () => confirm.setCustomValidity(confirm.value === registerForm.password.value ? '' : 'mismatch');
  registerForm.password.addEventListener('input', checkMatch);
  confirm.addEventListener('input', checkMatch);

  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    checkMatch();
    submitForm(registerForm, async () => {
      const body = {
        full_name: registerForm.full_name.value.trim(),
        email: registerForm.email.value.trim(),
        password: registerForm.password.value,
      };
      await api('/auth/register', { method: 'POST', body });
      // Log in straight away so the new member lands in the catalogue.
      await api('/auth/login', { method: 'POST', body: { email: body.email, password: body.password } });
      window.location.href = '/';
    });
  });
}
