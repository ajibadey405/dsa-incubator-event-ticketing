import { login } from '../api.js';
import { saveToken, getToken, userFromToken } from '../session.js';

const form = document.querySelector('#login-form');
const status = document.querySelector('#login-status');

const roleDestination = (role) => {
  if (role === 'organizer') return './organizer.html';
  if (role === 'staff') return './checkin.html';
  return './tickets.html';
};

const returnParam = new URLSearchParams(window.location.search).get('return') || '';
const safeReturnUrl = /^\.\/[^#\s]+/.test(returnParam) ? returnParam : '';

const existingToken = getToken();
if (existingToken) {
  const payload = userFromToken();
  window.location.replace(payload?.role === 'attendee' && safeReturnUrl ? safeReturnUrl : roleDestination(payload?.role));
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
    window.setTimeout(() => {
      if (result.user?.role === 'attendee' && safeReturnUrl) {
        window.location.replace(safeReturnUrl);
      } else {
        window.location.replace(roleDestination(result.user?.role));
      }
    }, 300);
  } catch (error) {
    status.textContent = error.message || 'Login failed.';
    status.className = 'error-message';
  } finally {
    const submitButton = form?.querySelector('button[type="submit"]');
    if (submitButton) { submitButton.disabled = false; submitButton.textContent = 'Login'; }
  }
});
