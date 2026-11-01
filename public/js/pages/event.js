import { createBooking, getEvent, pay } from '../api.js';
import { el, formatPriceCents } from '../ui.js';

const params = new URLSearchParams(window.location.search);
const eventId = params.get('id');
const root = document.querySelector('#event-root');

function formatDate(dateText) {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateText));
}

function countdownText(expiresAt) {
  const remaining = Math.max(0, expiresAt - Date.now());
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

async function renderEvent() {
  const event = await getEvent(eventId);
  if (!event) {
    root.replaceChildren(el('p', { className: 'empty' }, ['Event not found.']));
    return;
  }

  const details = el('article', { className: 'event-page' }, [
    el('h1', {}, [event.title]),
    el('p', {}, [`${event.city} • ${event.venue}`]),
    el('p', {}, [formatDate(event.startsAt)]),
  ]);

  const tierList = el('div', { className: 'tier-list' });

  event.tiers.forEach((tier) => {
    const seatsLeft = tier.capacity - tier.sold;
    const isSoldOut = seatsLeft <= 0;

    const tierCard = el('div', { className: `tier-card${isSoldOut ? ' sold-out' : ''}` }, [
      el('h3', {}, [tier.name]),
      el('p', {}, [formatPriceCents(tier.price)]),
      el('p', {}, [`${seatsLeft} left`]),
      el('button', {
        type: 'button',
        className: 'primary-button',
        disabled: isSoldOut ? 'disabled' : null,
        onClick: async () => {
          if (isSoldOut) return;
          const quantityInput = document.querySelector(`#qty-${tier.id}`);
          const quantity = Number(quantityInput?.value || 1);
          const safeQuantity = Math.min(Math.max(quantity, 1), 10, seatsLeft);
          const booking = await createBooking({
            eventId: event.id,
            tierId: tier.id,
            userId: 'guest-user',
            quantity: safeQuantity,
          });

          renderCheckout(event, tier, booking);
        },
      }, [isSoldOut ? 'Sold out' : 'Book now']),
      el('label', { htmlFor: `qty-${tier.id}`, className: 'field-label' }, [
        'Quantity',
        el('input', {
          id: `qty-${tier.id}`,
          type: 'number',
          min: '1',
          max: String(Math.min(10, seatsLeft)),
          value: '1',
        }),
      ]),
    ]);

    tierList.appendChild(tierCard);
  });

  details.appendChild(tierList);
  root.replaceChildren(details);
}

function renderCheckout(event, tier, booking) {
  const checkout = el('section', { className: 'checkout-card' }, [
    el('h2', {}, ['Checkout']),
    el('p', {}, [`Event: ${event.title}`]),
    el('p', {}, [`Tier: ${tier.name}`]),
    el('p', {}, [`Quantity: ${booking.quantity}`]),
    el('p', {}, [`Total: ${formatPriceCents(booking.total)}`]),
    el('p', { id: 'countdown', className: 'countdown' }, [countdownText(booking.expiresAt)]),
    el('label', { htmlFor: 'card-number', className: 'field-label' }, [
      'Card number',
      el('input', { id: 'card-number', type: 'text', value: '4111111111111111', placeholder: '4111 1111 1111 1111' }),
    ]),
    el('label', { htmlFor: 'cardholder-name', className: 'field-label' }, [
      'Name on card',
      el('input', { id: 'cardholder-name', type: 'text', value: 'Ada Lovelace', placeholder: 'Cardholder name' }),
    ]),
    el('button', {
      type: 'button',
      className: 'primary-button',
      onClick: async () => {
        const cardNumber = document.querySelector('#card-number')?.value || '';
        const holderName = document.querySelector('#cardholder-name')?.value || '';
        const response = await pay(booking.id, { cardNumber, cardholderName: holderName });

        if (!response.ok) {
          const errorBox = document.querySelector('#checkout-error');
          if (!errorBox) {
            const box = el('p', { id: 'checkout-error', className: 'error-message' }, ['Card declined. Please try again.']);
            document.querySelector('.checkout-card')?.appendChild(box);
          }
          return;
        }

        const success = el('p', { className: 'success-message' }, ['Payment successful. Booking confirmed.']);
        const container = document.querySelector('.checkout-card');
        container.replaceChildren(success);
      },
    }, ['Pay now']),
  ]);

  const rootCard = document.querySelector('.event-page');
  if (rootCard) {
    rootCard.appendChild(checkout);
  }

  const timer = setInterval(() => {
    const countdown = document.querySelector('#countdown');
    if (!countdown) {
      clearInterval(timer);
      return;
    }

    countdown.textContent = countdownText(booking.expiresAt);
  }, 1000);
}

renderEvent();
