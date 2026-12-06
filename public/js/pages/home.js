import { listEventsPage } from '../api.js';
import { el, formatPriceCents } from '../ui.js';

const root = document.querySelector('#app');
let currentPage = 1;
let pageSize = 12;

function formatDate(dateText) {
  return new Intl.DateTimeFormat('en-NG', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(dateText));
}

async function loadEvents({ resetPage = false } = {}) {
  if (resetPage) currentPage = 1;

  const list = document.querySelector('#event-list');
  const summary = document.querySelector('#result-summary');
  if (!list) return;

  list.replaceChildren(el('p', { className: 'loading-message' }, ['Finding events across Nigeria…']));

  const q = document.querySelector('#search')?.value?.trim() || '';
  const city = document.querySelector('#city')?.value || '';
  const nairaInput = document.querySelector('#max-price')?.value || '';
  const sortBy = document.querySelector('#sort')?.value || 'date';
  const sizeSelect = document.querySelector('#page-size');
  pageSize = Number(sizeSelect?.value || 12);
  const nairaAmount = nairaInput === '' ? undefined : Number(nairaInput);

  try {
    const result = await listEventsPage({
      q,
      city,
      maxPriceCents: Number.isFinite(nairaAmount) ? Math.round(nairaAmount * 100) : undefined,
      sortBy,
      limit: pageSize,
      offset: (currentPage - 1) * pageSize,
    });

    renderEvents(result.events);

    const start = result.total ? result.offset + 1 : 0;
    const end = Math.min(result.offset + result.events.length, result.total);
    if (summary) summary.textContent = result.total
      ? `Showing ${start}–${end} of ${result.total} events`
      : '0 events found';

    renderPagination(result.total);
  } catch (error) {
    list.replaceChildren(el('p', { className: 'error-message' }, [error.message || 'Could not load events.']));
  }
}

function renderEvents(events) {
  const list = document.querySelector('#event-list');
  list.replaceChildren();

  if (!events.length) {
    list.appendChild(el('p', { className: 'empty-state' }, ['No events match your filters. Try a broader search.']));
    return;
  }

  events.forEach((event, index) => {
    const minimumPrice = event.minPriceCents ?? (event.tiers?.length
      ? Math.min(...event.tiers.map((tier) => tier.price ?? tier.priceCents))
      : 0);
    const seatsLeft = event.seatsLeft ?? 0;
    const date = new Date(event.startsAt);

    const card = el('article', { className: 'event-card' }, [
      el('div', { className: 'event-card-media', 'aria-hidden': 'true' }, [
        el('span', { className: 'event-index', text: String((currentPage - 1) * pageSize + index + 1).padStart(2, '0') }),
        el('span', { className: 'event-date-block' }, [
          el('strong', { text: String(date.getDate()).padStart(2, '0') }),
          el('small', { text: date.toLocaleString('en-NG', { month: 'short' }).toUpperCase() }),
        ]),
      ]),
      el('div', { className: 'event-card-body' }, [
        el('div', { className: 'event-card-top' }, [
          el('span', { className: 'event-city', text: event.city }),
          el('span', { className: 'seats-count', text: `${seatsLeft} seats left` }),
        ]),
        el('h2', { text: event.title }),
        el('p', { className: 'event-location', text: event.venue }),
        el('p', { className: 'event-date', text: formatDate(event.startsAt) }),
        el('div', { className: 'event-card-footer' }, [
          el('div', {}, [
            el('small', { text: 'From' }),
            el('strong', { text: formatPriceCents(minimumPrice) }),
          ]),
          el('div', { className: 'event-card-actions' }, [
            el('a', { href: `./event.html?id=${encodeURIComponent(event.id)}`, className: 'button-link button-link-secondary', 'aria-label': `View details for ${event.title}` }, ['View']),
            el('a', { href: `./event.html?id=${encodeURIComponent(event.id)}&apply=1`, className: 'button-link', 'aria-label': `Apply for ${event.title}` }, ['Apply for event']),
          ]),
        ]),
      ]),
    ]);

    list.appendChild(card);
  });
}

function renderPagination(total) {
  const pagination = document.querySelector('#pagination');
  if (!pagination) return;
  pagination.replaceChildren();
  const pageCount = Math.ceil(total / pageSize);
  if (pageCount <= 1) return;

  pagination.appendChild(el('button', {
    type: 'button',
    className: 'page-button',
    disabled: currentPage === 1,
    onClick: () => { currentPage -= 1; loadEvents(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  }, ['← Previous']));

  getVisiblePages(currentPage, pageCount).forEach((page) => {
    if (page === '…') {
      pagination.appendChild(el('span', { className: 'page-ellipsis', text: '…' }));
      return;
    }
    pagination.appendChild(el('button', {
      type: 'button',
      className: `page-button${page === currentPage ? ' active' : ''}`,
      disabled: page === currentPage,
      onClick: () => { currentPage = page; loadEvents(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    }, [String(page)]));
  });

  pagination.appendChild(el('button', {
    type: 'button',
    className: 'page-button',
    disabled: currentPage === pageCount,
    onClick: () => { currentPage += 1; loadEvents(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  }, ['Next →']));
}

function getVisiblePages(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, '…', total];
  if (current >= total - 3) return [1, '…', total - 4, total - 3, total - 2, total - 1, total];
  return [1, '…', current - 1, current, current + 1, '…', total];
}

function buildHomePage() {
  if (!root) return;

  const shell = el('div', { className: 'home-page' }, [
    el('section', { className: 'discovery-hero' }, [
      el('div', { className: 'hero-copy' }, [
        el('p', { className: 'section-kicker', text: 'Nigerian experiences, all in one place' }),
        el('h1', { text: 'Discover your next unforgettable moment.' }),
        el('p', { className: 'hero-description', text: 'From Lagos stages to Abuja conferences, find and book remarkable events near you.' }),
      ]),
      el('div', { className: 'hero-mark', 'aria-hidden': 'true' }, [
        el('span', { text: '200+' }),
        el('small', { text: 'Nigerian events' }),
      ]),
    ]),
    el('section', { id: 'filters', className: 'filters-panel' }, [
      el('div', { className: 'filters-heading' }, [
        el('div', {}, [
          el('p', { className: 'section-kicker', text: 'Explore' }),
          el('h2', { text: 'Find an event' }),
        ]),
        el('p', { id: 'result-summary', className: 'result-summary', text: 'Loading events…' }),
      ]),
      el('form', { id: 'search-form', className: 'filter-form' }, [
        el('div', { className: 'filters-grid' }, [
          el('label', { htmlFor: 'search', className: 'field-label' }, ['Search', el('input', { id: 'search', type: 'search', name: 'q', placeholder: 'Title or venue' })]),
          el('label', { htmlFor: 'city', className: 'field-label' }, [
            'City',
            el('select', { id: 'city', name: 'city' }, [
              el('option', { value: '', text: 'All cities' }),
              ...['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Enugu', 'Benin City', 'Kaduna', 'Calabar', 'Kano', 'Owerri'].map((city) => el('option', { value: city, text: city })),
            ]),
          ]),
          el('label', { htmlFor: 'max-price', className: 'field-label' }, ['Maximum price (₦)', el('input', { id: 'max-price', name: 'maxPrice', type: 'number', min: '0', step: '100', inputmode: 'decimal', placeholder: 'No limit' })]),
          el('label', { htmlFor: 'sort', className: 'field-label' }, [
            'Sort by',
            el('select', { id: 'sort', name: 'sort' }, [
              el('option', { value: 'date', text: 'Date' }),
              el('option', { value: 'price', text: 'Price' }),
              el('option', { value: 'availability', text: 'Availability' }),
            ]),
          ]),
        ]),
        el('div', { className: 'filter-actions' }, [
          el('label', { htmlFor: 'page-size', className: 'page-size-label' }, [
            'Events per page',
            el('select', { id: 'page-size', name: 'pageSize' }, [
              el('option', { value: '12', text: '12' }),
              el('option', { value: '24', text: '24' }),
              el('option', { value: '36', text: '36' }),
              el('option', { value: '48', text: '48' }),
            ]),
          ]),
          el('div', { className: 'filter-buttons' }, [
            el('button', { type: 'button', className: 'secondary-button', onClick: clearFilters }, ['Clear']),
            el('button', { type: 'submit', className: 'primary-button' }, ['Apply filters']),
          ]),
        ]),
      ]),
    ]),
    el('section', { className: 'event-list-wrap' }, [
      el('div', { id: 'event-list', className: 'event-list', 'aria-live': 'polite' }),
      el('nav', { id: 'pagination', className: 'pagination', 'aria-label': 'Event pages' }),
    ]),
  ]);

  root.replaceChildren(shell);
  loadEvents();
}

function clearFilters() {
  const search = document.querySelector('#search');
  const city = document.querySelector('#city');
  const maxPrice = document.querySelector('#max-price');
  const sort = document.querySelector('#sort');
  const pageSizeSelect = document.querySelector('#page-size');
  if (search) search.value = '';
  if (city) city.value = '';
  if (maxPrice) maxPrice.value = '';
  if (sort) sort.value = 'date';
  if (pageSizeSelect) pageSizeSelect.value = '12';
  loadEvents({ resetPage: true });
}

buildHomePage();

document.querySelector('#search-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  loadEvents({ resetPage: true });
});

['#search', '#city', '#max-price', '#sort', '#page-size'].forEach((selector) => {
  document.querySelector(selector)?.addEventListener('change', () => {
    loadEvents({ resetPage: true });
  });
});
