import { getToken, clearToken } from '../session.js';
import { el, formatPriceCents } from '../ui.js';
import { listMyBookings, cancelBooking } from '../api.js';

const root = document.querySelector('#tickets-root');

async function loadTickets() {
  if (!root) return;

  if (!getToken()) {
    root.replaceChildren(
      el('div', { className: 'filters-panel' }, [
        el('h1', { text: 'Please log in' }),
        el('a', { href: './login.html', className: 'button-link' }, ['Go to login']),
      ])
    );
    return;
  }

  try {
    root.replaceChildren(el('p', { className: 'loading-message' }, ['Loading your tickets...']));
    const bookings = await listMyBookings();

    if (!bookings.length) {
      root.replaceChildren(
        el('div', { className: 'filters-panel' }, [
          el('h1', { text: 'My tickets' }),
          el('p', { className: 'empty' }, ['No tickets yet.']),
          el('a', { href: './index.html', className: 'button-link' }, ['Browse events']),
        ])
      );
      return;
    }

    const list = el('div', { className: 'event-list' });
    for (const booking of bookings) {
      const item = el('article', { className: 'event-card' }, [
        el('span', { className: 'event-city', text: booking.status }),
        el('h2', { text: `Reference: ${booking.reference}` }),
        el('p', { text: `Tickets: ${booking.quantity}` }),
        el('p', { text: `Amount: ${formatPriceCents(booking.amountCents)}` }),
      ]);

      if (booking.status === 'pending') {
        item.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'primary-button',
              onClick: async (event) => {
                event.currentTarget.disabled = true;
                try {
                  await cancelBooking(booking.reference);
                  await loadTickets();
                } catch (error) {
                  alert(error.message || 'Could not cancel booking.');
                  event.currentTarget.disabled = false;
                }
              },
            },
            ['Cancel booking']
          )
        );
      }

      list.appendChild(item);
    }

    root.replaceChildren(
      el('section', { className: 'home-page' }, [
        el('div', { className: 'filters-heading' }, [
          el('h1', { text: 'My tickets' }),
          el(
            'button',
            {
              type: 'button',
              className: 'primary-button',
              onClick: () => {
                clearToken();
                window.location.href = './login.html';
              },
            },
            ['Log out']
          ),
        ]),
        list,
      ])
    );
  } catch (error) {
    root.replaceChildren(
      el('div', { className: 'filters-panel' }, [
        el('h2', { text: 'Unable to load tickets' }),
        el('p', { className: 'error-message' }, [error.message]),
        el('a', { href: './login.html', className: 'button-link' }, ['Login again']),
      ])
    );
  }
}

loadTickets();
