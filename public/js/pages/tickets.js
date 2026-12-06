import { getToken, clearToken } from '../session.js';
import { el, formatPriceCents } from '../ui.js';
import { listMyBookings, cancelBooking, previewCancellation, listWaitlistOffers, acceptWaitlistOffer } from '../api.js';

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
      const qrContainer = booking.status === 'paid' && booking.ticketToken
        ? el('div', { className: 'ticket-qr', dataset: { ticketQr: booking.reference } })
        : null;

      const item = el('article', { className: 'event-card' }, [
        el('span', { className: 'event-city', text: booking.status }),
        el('h2', { text: `Reference: ${booking.reference}` }),
        el('p', { text: `Tickets: ${booking.quantity}` }),
        el('p', { text: `Amount: ${formatPriceCents(booking.amountCents)}` }),
        booking.status === 'paid' && booking.ticketToken
          ? el('div', { className: 'ticket-token-card' }, [
              el('strong', { text: 'Signed ticket QR' }),
              qrContainer,
              el('code', { text: booking.ticketToken }),
              el('p', { className: 'muted', text: 'Present this QR code or signed ticket code at check-in.' })
            ])
          : null,
      ]);

      if (booking.status === 'pending' || booking.status === 'paid') {
        item.appendChild(
          el('button', {
            type: 'button',
            className: 'primary-button',
            onClick: async (event) => {
              event.currentTarget.disabled = true;
              try {
                const preview = await previewCancellation(booking.reference);
                const refundText = booking.status === 'paid'
                  ? `Refund: ${formatPriceCents(preview.refundCents)} (${preview.percentage}%)`
                  : 'No refund for an unpaid booking. The held seats will be released.';

                if (!window.confirm(`${refundText}\n\nConfirm cancellation?`)) {
                  event.currentTarget.disabled = false;
                  return;
                }

                await cancelBooking(booking.reference);
                await loadTickets();
              } catch (error) {
                alert(error.message || 'Could not cancel booking.');
                event.currentTarget.disabled = false;
              }
            }
          }, ['Cancel booking'])
        );
      }

      if (booking.status === 'paid' && !booking.ticketToken) {
        item.appendChild(el('p', { className: 'error-message' }, ['Signed ticket code unavailable.']))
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

    window.requestAnimationFrame(() => {
      root.querySelectorAll('[data-ticket-qr]').forEach((container) => {
        const booking = bookings.find((entry) => entry.reference === container.dataset.ticketQr);
        if (!booking?.ticketToken) return;

        try {
          if (typeof window.QRCode !== 'function') {
            container.replaceChildren(el('p', { className: 'error-message', text: 'QR library unavailable.' }));
            return;
          }

          container.replaceChildren();
          new window.QRCode(container, {
            text: booking.ticketToken,
            width: 220,
            height: 220,
            colorDark: '#0f172a',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel.H,
          });
          container.setAttribute('role', 'img');
          container.setAttribute('aria-label', `QR code for ticket ${booking.reference}`);
        } catch {
          container.replaceChildren(el('p', { className: 'error-message', text: 'QR code could not be generated.' }));
        }
      });
    });

    // Load waitlist offers
    let offers = [];
    try {
      offers = await listWaitlistOffers();
    } catch {
      offers = [];
    }

    const offerSection = el('section', { className: 'filters-panel waitlist-offers' }, [
      el('h2', { text: 'Seat offers' })
    ]);

    if (!offers.length) {
      offerSection.appendChild(el('p', { className: 'empty', text: 'No active seat offers.' }));
    } else {
      offers.forEach((offer) => {
        const offerCard = el('article', { className: 'tier-card waitlist-offer-card' }, [
          el('h3', { text: 'A seat is waiting for you' }),
          el('p', { text: `Quantity: ${offer.quantity}` }),
          el('p', { className: 'countdown', text: 'Offer expires soon' }),
          el('button', {
            type: 'button',
            className: 'primary-button',
            onClick: async (event) => {
              event.currentTarget.disabled = true;
              try {
                await acceptWaitlistOffer(offer.id);
                await loadTickets();
              } catch (error) {
                alert(error.message || 'Could not accept the seat offer.');
                event.currentTarget.disabled = false;
              }
            }
          }, ['Accept offer'])
        ]);
        offerSection.appendChild(offerCard);

        const countdown = offerCard.querySelector('.countdown');
        const updateCountdown = () => {
          const remaining = Math.max(0, new Date(offer.expiresAt).getTime() - Date.now());
          const seconds = Math.ceil(remaining / 1000);
          const minutes = Math.floor(seconds / 60);
          countdown.textContent = `Expires in ${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
          if (remaining <= 0) {
            clearInterval(timer);
            countdown.textContent = 'Offer expired';
          }
        };
        const timer = setInterval(updateCountdown, 1000);
        updateCountdown();
      });
    }

    root.appendChild(offerSection);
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
