import { login } from '../api.js';
import { saveToken, getToken } from '../session.js';

const form = document.querySelector('#login-form');
const status = document.querySelector('#login-status');

if (getToken()) {
  window.location.href = './tickets.html';
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  if (!status) return;

  status.textContent = 'Logging in...';
  status.className = 'muted';
  if (button) { button.disabled = true; button.textContent = 'Logging in…'; }

  const email = document.querySelector('#login-email')?.value?.trim() || '';
  const password = document.querySelector('#login-password')?.value || '';

  try {
    const result = await login({ email, password });

    saveToken(result.token);
    status.textContent = 'Login successful.';
    status.className = 'success-message';
    setTimeout(() => {
      window.location.href = './tickets.html';
    }, 300);
  } catch (error) {
    status.textContent = error.message || 'Login failed.';
    status.className = 'error-message';
  } finally {
    const button = form?.querySelector('button[type="submit"]');
    if (button) { button.disabled = false; button.textContent = 'Login'; }
  }
});
