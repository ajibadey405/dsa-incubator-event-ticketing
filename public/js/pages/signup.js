import { fetchJson, saveToken, getToken } from '../session.js';

const form = document.querySelector('#signup-form');
const status = document.querySelector('#signup-status');

if (getToken()) {
  window.location.href = './tickets.html';
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!status) return;

  status.textContent = 'Creating account...';
  status.className = 'muted';

  const name = document.querySelector('#signup-name')?.value?.trim() || '';
  const email = document.querySelector('#signup-email')?.value?.trim() || '';
  const password = document.querySelector('#signup-password')?.value || '';
  const role = document.querySelector('#signup-role')?.value || 'attendee';

  try {
    const result = await fetchJson('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    });

    saveToken(result.token);
    status.textContent = 'Account created.';
    status.className = 'success-message';
    setTimeout(() => {
      window.location.href = role === 'organizer' ? './organizer.html' : './tickets.html';
    }, 300);
  } catch (error) {
    status.textContent = error.message || 'Signup failed.';
    status.className = 'error-message';
  }
});
