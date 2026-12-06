import { signup } from '../api.js';
import { saveToken, getToken, userFromToken } from '../session.js';

const form = document.querySelector('#signup-form');
const status = document.querySelector('#signup-status');

const roleDestination = (role) => {
  if (role === 'organizer') return './organizer.html';
  if (role === 'staff') return './checkin.html';
  return './tickets.html';
};

const existingToken = getToken();
if (existingToken) {
  window.location.replace(roleDestination(userFromToken()?.role));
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
    const result = await signup({ name, email, password, role });

    saveToken(result.token);
    status.textContent = 'Account created.';
    status.className = 'success-message';
    setTimeout(() => {
      window.location.replace(roleDestination(result.user?.role || role));
    }, 300);
  } catch (error) {
    status.textContent = error.message || 'Signup failed.';
    status.className = 'error-message';
  }
});
