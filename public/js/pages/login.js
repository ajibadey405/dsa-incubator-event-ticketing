import { fetchJson, saveToken, getToken } from '../session.js';

const form = document.querySelector('#login-form');
const status = document.querySelector('#login-status');

if (getToken()) {
  window.location.href = './tickets.html';
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!status) return;

  status.textContent = 'Logging in...';
  status.className = 'muted';

  const email = document.querySelector('#login-email')?.value?.trim() || '';
  const password = document.querySelector('#login-password')?.value || '';

  try {
    const result = await fetchJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    saveToken(result.token);
    status.textContent = 'Login successful.';
    status.className = 'success-message';
    setTimeout(() => {
      window.location.href = './tickets.html';
    }, 300);
  } catch (error) {
    status.textContent = error.message || 'Login failed.';
    status.className = 'error-message';
  }
});
