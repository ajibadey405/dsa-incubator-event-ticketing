import { fetchJson, getToken } from '../session.js';

const form = document.querySelector('#checkin-form');
const status = document.querySelector('#checkin-status');

if (!getToken()) {
  window.location.href = './login.html';
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.textContent = 'Checking ticket…';
  status.className = 'muted';

  const eventId = document.querySelector('#checkin-event')?.value?.trim();
  const code = document.querySelector('#checkin-code')?.value?.trim();

  try {
    const result = await fetchJson('/api/checkin', {
      method: 'POST',
      body: JSON.stringify({ eventId, code })
    });
    status.textContent = result.admitted ? 'Ticket admitted.' : 'Ticket was not admitted.';
    status.className = 'success-message';
  } catch (error) {
    status.textContent = error.message || 'Check-in failed.';
    status.className = 'error-message';
  }
});
