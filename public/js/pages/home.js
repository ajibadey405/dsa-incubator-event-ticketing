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
  const q = document.querySelector('#search')?.value || '';
  const city = document.querySelector('#city')?.value || '';
  const maxPrice = Number(document.querySelector('#max-price')?.value || Number.POSITIVE_INFINITY);
  const sortBy = document.querySelector('#sort')?.value || 'date';

  const events = await listEvents({ q, city, maxPriceCents: Number.isFinite(maxPrice) ? maxPrice : undefined, sortBy });
  renderEvents(events);
}

function renderEvents(events) {
  const list = document.querySelector('#event-list');
  list.replaceChildren();

  if (!events.length) {
    list.appendChild(el('p', { className: 'empty' }, ['No events match your filters.']));
    return;
  }

  events.forEach((event) => {
    const minPrice = Math.min(...event.tiers.map((tier) => tier.price));
    const seatsLeft = event.tiers.reduce((sum, tier) => sum + (tier.capacity - tier.sold), 0);

    const card = el('article', { className: 'event-card' }, [
      el('h2', {}, [event.title]),
      el('p', {}, [`${event.city} • ${event.venue}`]),
      el('p', {}, [formatDate(event.startsAt)]),
      el('p', {}, [`From ${formatPriceCents(minPrice)} • ${seatsLeft} seats left`]),
      el('a', { href: `./event.html?id=${event.id}`, className: 'button-link' }, ['View event']),
    ]);

    list.appendChild(card);
  });
}

function buildHomePage() {
  const shell = el('div', { className: 'home-page' }, [
    el('section', { className: 'filters-panel' }, [
      el('h1', { text: 'Browse events' }),
      el('label', { htmlFor: 'search', className: 'field-label' }, [
        'Search',
        el('input', { id: 'search', type: 'search', placeholder: 'Search by title or venue' }),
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
        'Max price',
        el('input', { id: 'max-price', type: 'number', min: '0', step: '100', placeholder: 'No limit' }),
      ]),
      el('label', { htmlFor: 'sort', className: 'field-label' }, [
        'Sort by',
        el('select', { id: 'sort' }, [
          el('option', { value: 'date', text: 'Date' }),
          el('option', { value: 'price', text: 'Price' }),
          el('option', { value: 'availability', text: 'Availability' }),
        ]),
      ]),
      el('button', { type: 'button', className: 'primary-button', onClick: loadEvents }, ['Apply filters']),
    ]),
    el('section', { className: 'event-list-wrap' }, [
      el('div', { id: 'event-list', className: 'event-list' }),
    ]),
  ]);

  root.appendChild(shell);
  loadEvents();
}

buildHomePage();
