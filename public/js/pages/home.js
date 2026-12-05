import { listEvents } from '../api.js';
import { el, formatPriceCents } from '../ui.js';

const root = document.querySelector('#app');

function formatDate(dateText) {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateText));
}

async function loadEvents() {
  const list = document.querySelector('#event-list');
  list.replaceChildren(el('p', { className: 'loading-message' }, ['Loading events…']));

  const q = document.querySelector('#search')?.value || '';
  const city = document.querySelector('#city')?.value || '';
  const nairaInput = document.querySelector('#max-price')?.value || '';
  const sortBy = document.querySelector('#sort')?.value || 'date';
  const nairaAmount = nairaInput === '' ? undefined : Number(nairaInput);

  try {
    const events = await listEvents({
      q,
      city,
      maxPriceCents: Number.isFinite(nairaAmount) ? Math.round(nairaAmount * 100) : undefined,
      sortBy,
    });
    renderEvents(events);
  } catch (error) {
    list.replaceChildren(el('p', { className: 'error-message' }, [error.message || 'Could not load events.']));
  }
}

function renderEvents(events) {
  const list = document.querySelector('#event-list');
  list.replaceChildren();

  if (!events.length) {
    list.appendChild(el('p', { className: 'empty-state' }, ['No events match your filters.']));
    return;
  }

  events.forEach((event) => {
    const minimumPrice = event.minPriceCents ?? (event.tiers?.length ? Math.min(...event.tiers.map((tier) => tier.price ?? tier.priceCents)) : 0);
    const seatsLeft = event.seatsLeft ?? 0;

    const card = el('article', { className: 'event-card' }, [
      el('div', { className: 'event-card-top' }, [
        el('span', { className: 'event-city' }, [event.city]),
        el('span', { className: 'seats-count' }, [`${seatsLeft} seats left`]),
      ]),
      el('h2', {}, [event.title]),
      el('p', { className: 'event-location' }, [`${event.venue}`]),
      el('p', { className: 'event-date' }, [formatDate(event.startsAt)]),
      el('div', { className: 'event-card-footer' }, [
        el('strong', {}, [`From ${formatPriceCents(minimumPrice)}`]),
        el('a', { href: `./event.html?id=${encodeURIComponent(event.id)}`, className: 'button-link' }, ['View event']),
      ]),
    ]);

    list.appendChild(card);
  });
}

function buildHomePage() {
  const shell = el('div', { className: 'home-page' }, [
    el('section', { className: 'filters-panel' }, [
      el('div', { className: 'filters-heading' }, [
        el('div', {}, [
          el('p', { className: 'section-kicker', text: 'Discover' }),
          el('h1', { text: 'Find your next event' }),
        ]),
      ]),
      el('div', { className: 'filters-grid' }, [
        el('label', { htmlFor: 'search', className: 'field-label' }, [
          'Search',
          el('input', { id: 'search', type: 'search', placeholder: 'Title or venue' }),
        ]),
        el('label', { htmlFor: 'city', className: 'field-label' }, [
          'City',
          el('select', { id: 'city' }, [
            el('option', { value: '', text: 'All cities' }),
            el('option', { value: 'Lagos', text: 'Lagos' }),
            el('option', { value: 'Abuja', text: 'Abuja' }),
            el('option', { value: 'Port Harcourt', text: 'Port Harcourt' }),
          ]),
        ]),
        el('label', { htmlFor: 'max-price', className: 'field-label' }, [
          'Maximum price (₦)',
          el('input', { id: 'max-price', type: 'number', min: '0', step: '100', inputmode: 'decimal', placeholder: 'No limit' }),
        ]),
        el('label', { htmlFor: 'sort', className: 'field-label' }, [
          'Sort by',
          el('select', { id: 'sort' }, [
            el('option', { value: 'date', text: 'Date' }),
            el('option', { value: 'price', text: 'Price' }),
            el('option', { value: 'availability', text: 'Availability' }),
          ]),
        ]),
      ]),
      el('button', { type: 'button', className: 'primary-button', onClick: loadEvents }, ['Apply filters']),
    ]),
    el('section', { className: 'event-list-wrap' }, [
      el('div', { id: 'event-list', className: 'event-list', 'aria-live': 'polite' }),
    ]),
  ]);

  root.replaceChildren(shell);
  loadEvents();
}

buildHomePage();
