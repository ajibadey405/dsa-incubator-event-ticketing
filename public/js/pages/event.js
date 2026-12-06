import { createBooking, getEvent, getCurrentUser, joinWaitlist, pay } from '../api.js';
import { getToken } from '../session.js';
import { el, formatPriceCents } from '../ui.js';

const params = new URLSearchParams(window.location.search);
const eventId = params.get('id');
const applyMode = params.get('apply') === '1';
const root = document.querySelector('#event-root');
let countdownTimer = null;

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

function clampQuantity(input, seatsLeft) {
  const maximum = Math.min(10, seatsLeft);
  const parsed = Number(input.value);
  const safe = Number.isFinite(parsed) ? Math.min(Math.max(Math.floor(parsed), 1), maximum) : 1;
  input.value = String(safe);
  return safe;
}

async function renderEvent() {
  root.replaceChildren(el('p', { className: 'loading-message' }, ['Loading event…']));

  try {
    const event = await getEvent(eventId);

    if (!event) {
      root.replaceChildren(el('p', { className: 'empty-state' }, ['Event not found.']));
      return;
    }

    const page = el('div', { className: 'event-page' }, [
      el('a', { href: './index.html', className: 'back-link' }, ['← Back to events']),
      el('header', { className: 'event-hero' }, [
        el('div', {}, [
          el('p', { className: 'section-kicker', text: event.city }),
          el('h1', { text: event.title }),
          el('p', { className: 'event-location' }, [`${event.venue}`]),
          el('p', { className: 'event-date' }, [formatDate(event.startsAt)]),
        ]),
      ]),
      el('section', { className: 'tier-section' }, [
        el('div', { className: 'section-heading' }, [
          el('h2', { text: 'Choose a ticket' }),
          el('p', { text: 'Select a quantity before checkout.' }),
        ]),
        el('div', { className: 'tier-list', id: 'tier-list' }),
      ]),
    ]);

    root.replaceChildren(page);

    const tierList = document.querySelector('#tier-list');

    if (applyMode) {
      tierList?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      tierList?.classList.add('application-ready');
    }

    event.tiers.forEach((tier) => {
      const seatsLeft = Math.max(0, tier.capacity - tier.sold);
      const soldOut = seatsLeft === 0;
      const quantityId = `qty-${tier.id}`;

      const tierCard = el('article', { className: `tier-card${soldOut ? ' sold-out' : ''}` }, [
        el('div', { className: 'tier-card-header' }, [
          el('h3', { text: tier.name }),
          el('span', { className: soldOut ? 'availability sold' : 'availability' }, [soldOut ? 'Sold out' : `${seatsLeft} left`]),
        ]),
        el('p', { className: 'tier-price' }, [formatPriceCents(tier.price)]),
        el('label', { htmlFor: quantityId, className: 'field-label' }, [
          'Quantity',
          el('input', {
            id: quantityId,
            type: 'number',
            min: '1',
            max: String(Math.min(10, seatsLeft)),
            value: '1',
            disabled: soldOut ? 'disabled' : null,
            onInput: (event) => {
              if (!soldOut) clampQuantity(event.target, seatsLeft);
            },
          }),
        ]),
        el('button', {
          type: 'button',
          className: 'primary-button',
          disabled: soldOut ? 'disabled' : null,
          onClick: async () => {
            if (soldOut) return;

            if (!getToken()) {
              const returnUrl = `./event.html${window.location.search || `?id=${encodeURIComponent(event.id)}&apply=1`}`;
              window.location.href = `./login.html?return=${encodeURIComponent(returnUrl)}`;
              return;
            }

            try {
              const user = await getCurrentUser();
              if (user.role !== 'attendee') {
                showPageError('Only attendee accounts can buy tickets.');
                return;
              }
            } catch (error) {
              showPageError(error.message || 'Could not verify your account.');
              return;
            }

            const input = document.querySelector(`#${quantityId}`);
            const quantity = clampQuantity(input, seatsLeft);

            try {
              const booking = await createBooking({
                eventId: event.id,
                tierId: tier.id,
                quantity,
              });
              renderCheckout(event, tier, booking);
            } catch (error) {
              showPageError(error.message || 'Could not create the booking.');
            }
          },
        }, [soldOut ? 'Sold out' : 'Book now']),
        soldOut
          ? el('button', {
            type: 'button',
            className: 'waitlist-button',
            onClick: async () => {
              try {
                await joinWaitlist({
                  eventId: event.id,
                  tierId: tier.id,
                });
                alert('You have joined the waitlist.');
              } catch (error) {
                showPageError(error.message || 'Could not join the waitlist.');
              }
            },
          }, ['Join waitlist'])
          : null,
      ]);

      tierList.appendChild(tierCard);
    });
  } catch (error) {
    root.replaceChildren(el('p', { className: 'error-message' }, [error.message || 'Could not load this event.']));
  }
}

function showPageError(message) {
  const existing = document.querySelector('#page-error');
  if (existing) existing.remove();

  const error = el('p', { id: 'page-error', className: 'error-message', role: 'alert' }, [message]);
  document.querySelector('.event-page')?.appendChild(error);
}

function renderCheckout(event, tier, booking) {
  if (countdownTimer) clearInterval(countdownTimer);

  const oldCheckout = document.querySelector('#checkout-card');
  if (oldCheckout) oldCheckout.remove();

  const checkout = el('section', { id: 'checkout-card', className: 'checkout-card' }, [
    el('p', { className: 'section-kicker', text: 'Secure checkout' }),
    el('h2', { text: 'Complete payment' }),
    el('dl', { className: 'checkout-summary' }, [
      el('div', {}, [el('dt', { text: 'Event' }), el('dd', { text: event.title })]),
      el('div', {}, [el('dt', { text: 'Ticket' }), el('dd', { text: tier.name })]),
      el('div', {}, [el('dt', { text: 'Quantity' }), el('dd', { text: String(booking.quantity) })]),
      el('div', {}, [el('dt', { text: 'Total' }), el('dd', { text: formatPriceCents(booking.amountCents) })]),
    ]),
    el('div', { className: 'hold-status' }, [
      el('span', { text: 'Seats held for' }),
      el('strong', { id: 'countdown', className: 'countdown', text: countdownText(booking.expiresAt) }),
    ]),
    el('label', { htmlFor: 'card-number', className: 'field-label' }, [
      'Card number',
      el('input', { id: 'card-number', type: 'text', inputmode: 'numeric', autocomplete: 'cc-number', value: '4111111111111111', placeholder: '4111 1111 1111 1111' }),
    ]),
    el('label', { htmlFor: 'cardholder-name', className: 'field-label' }, [
      'Name on card',
      el('input', { id: 'cardholder-name', type: 'text', autocomplete: 'cc-name', value: 'Ada Lovelace', placeholder: 'Cardholder name' }),
    ]),
    el('p', { id: 'checkout-error', className: 'error-message', role: 'alert' }),
    el('button', {
      id: 'pay-button',
      type: 'button',
      className: 'primary-button full-width',
      onClick: async () => {
        const cardNumber = document.querySelector('#card-number')?.value || '';
        const cardholderName = document.querySelector('#cardholder-name')?.value || '';
        const errorBox = document.querySelector('#checkout-error');
        const payButton = document.querySelector('#pay-button');

        errorBox.textContent = '';
        payButton.disabled = true;
        payButton.textContent = 'Processing…';

        try {
          const paymentToken = cardNumber.toUpperCase().includes('FAIL') ? 'tok_declined' : 'tok_success';
          const response = await pay(booking.reference, { paymentToken, cardNumber, cardholderName });
          if (response.ok) {
            if (countdownTimer) clearInterval(countdownTimer);
            checkout.replaceChildren(
              el('div', { className: 'payment-success' }, [
                el('div', { className: 'success-icon', text: '✓' }),
                el('h2', { text: 'Payment successful' }),
                el('p', { text: 'Your booking is confirmed.' }),
                el('p', {}, [`Reference: ${response.booking.reference}`]),
                el('a', { href: './index.html', className: 'button-link' }, ['Browse more events']),
              ])
            );
          }
        } catch (error) {
          errorBox.textContent = error.code === 'PAYMENT_DECLINED'
            ? 'Card declined. Please check the details and try again.'
            : error.message || 'Payment could not be completed.';
        } finally {
          if (payButton.isConnected) {
            payButton.disabled = false;
            payButton.textContent = 'Pay now';
          }
        }
      },
    }, ['Pay now']),
  ]);

  document.querySelector('.event-page')?.appendChild(checkout);
  checkout.scrollIntoView({ behavior: 'smooth', block: 'start' });

  countdownTimer = setInterval(() => {
    const countdown = document.querySelector('#countdown');
    const payButton = document.querySelector('#pay-button');
    if (!countdown) {
      clearInterval(countdownTimer);
      return;
    }

    const text = countdownText(booking.expiresAt);
    countdown.textContent = text;

    if (text === '00:00') {
      if (payButton) {
        payButton.disabled = true;
        payButton.textContent = 'Hold expired';
      }
    }
  }, 1000);
}

renderEvent();
