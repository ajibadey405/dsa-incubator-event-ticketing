import { fetchJson, getToken, clearToken } from '../session.js';
import { el } from '../ui.js';

const root = document.querySelector('#tickets-root');

async function loadTickets() {
  if (!root) return;

  if (!getToken()) {
    root.replaceChildren(
      el('div', { className: 'filters-panel' }, [
        el('h1', {}, ['Please log in']),
        el('a', { href: './login.html', className: 'button-link' }, ['Go to login']),
      ])
    );
    return;
  }

  try {
    root.replaceChildren(el('p', {}, ['Loading your tickets...']));
    const result = await fetchJson('/api/bookings');
    const bookings = result.bookings || [];

    if (!bookings.length) {
      root.replaceChildren(el('p', { className: 'empty' }, ['No tickets yet.']));
      return;
    }

    const list = el('div', { className: 'event-list' });
    for (const booking of bookings) {
      const item = el('article', { className: 'event-card' }, [
        el('h2', {}, [`Reference: ${booking.reference}`]),
        el('p', {}, [`Status: ${booking.status}`]),
        el('p', {}, [`Tickets: ${booking.quantity}`]),
        el('p', {}, [`Amount: ${booking.amountCents}`]),
      ]);
      list.appendChild(item);
    }

    root.replaceChildren(
      el('section', { className: 'home-page' }, [
        el('h1', {}, ['My tickets']),
        el('button', {
          type: 'button',
          className: 'primary-button',
          onClick: () => {
            clearToken();
            window.location.href = './login.html';
          },
        }, ['Log out']),
        list,
      ])
    );
  } catch (error) {
    root.replaceChildren(
      el('div', { className: 'filters-panel' }, [
        el('h2', {}, ['Unable to load tickets']),
        el('p', { className: 'error-message' }, [error.message]),
        el('a', { href: './login.html', className: 'button-link' }, ['Login again']),
      ])
    );
  }
}

loadTickets();
