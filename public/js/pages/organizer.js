import { getToken, clearToken } from '../session.js';
import { el, formatPriceCents } from '../ui.js';
import {
  createEvent,
  createTier,
  getCurrentUser,
  listMyEvents,
  listMyAttendees,
  publishEvent,
  unpublishEvent,
  updateEvent,
  updateTier,
} from '../api.js';

const root = document.querySelector('#organizer-root');

function datetimeLocalValue(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function createNotice(message, className) {
  return el('p', { className, role: 'alert' }, [message]);
}

async function loadOrganizerDashboard() {
  if (!root) return;

  if (!getToken()) {
    root.replaceChildren(el('div', { className: 'filters-panel' }, [
      el('h1', { text: 'Organizer access required' }),
      el('a', { href: './login.html', className: 'button-link' }, ['Go to login']),
    ]));
    return;
  }

  try {
    root.replaceChildren(el('p', { className: 'loading-message' }, ['Loading organizer dashboard…']));
    const me = await getCurrentUser();
    if (me.role !== 'organizer') throw new Error('You do not have organizer access.');

    const [events, registrations] = await Promise.all([listMyEvents(), listMyAttendees()]);

    const createForm = el('form', { className: 'filters-panel organizer-create-form' }, [
      el('h2', { text: 'Create event' }),
      el('div', { className: 'filters-grid' }, [
        el('label', { className: 'field-label' }, ['Title', el('input', { id: 'event-title', type: 'text', required: true })]),
        el('label', { className: 'field-label' }, ['City', el('input', { id: 'event-city', type: 'text', required: true })]),
        el('label', { className: 'field-label' }, ['Venue', el('input', { id: 'event-venue', type: 'text' })]),
        el('label', { className: 'field-label' }, ['Date', el('input', { id: 'event-date', type: 'datetime-local', required: true })]),
      ]),
      el('h3', { text: 'General ticket tier' }),
      el('div', { className: 'filters-grid organizer-tier-grid' }, [
        el('label', { className: 'field-label' }, ['Tier name', el('input', { id: 'tier-name', type: 'text', value: 'General', required: true })]),
        el('label', { className: 'field-label' }, ['Price (₦)', el('input', { id: 'tier-price', type: 'number', min: '0', step: '1', value: '5000', required: true })]),
        el('label', { className: 'field-label' }, ['Capacity', el('input', { id: 'tier-capacity', type: 'number', min: '1', step: '1', value: '100', required: true })]),
      ]),
      el('button', { type: 'submit', className: 'primary-button' }, ['Create and publish event']),
    ]);

    createForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = createForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      submit.textContent = 'Creating…';

      createForm.querySelectorAll('.success-message, .error-message').forEach((node) => node.remove());

      try {
        const title = document.querySelector('#event-title')?.value?.trim() || '';
        const city = document.querySelector('#event-city')?.value?.trim() || '';
        const venue = document.querySelector('#event-venue')?.value?.trim() || '';
        const date = document.querySelector('#event-date')?.value || '';
        const tierName = document.querySelector('#tier-name')?.value?.trim() || 'General';
        const nairaPrice = Number(document.querySelector('#tier-price')?.value || 0);
        const capacity = Number(document.querySelector('#tier-capacity')?.value || 0);

        if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Capacity must be a positive whole number.');
        if (!Number.isFinite(nairaPrice) || nairaPrice < 0) throw new Error('Enter a valid non-negative price.');

        const createdEvent = await createEvent({ title, city, venue, date: new Date(date).toISOString() });
        await createTier(createdEvent.id, {
          name: tierName,
          priceCents: Math.round(nairaPrice * 100),
          capacity,
        });
        await publishEvent(createdEvent.id);
        createForm.appendChild(createNotice('Event and ticket tier created and published.', 'success-message'));
        await loadOrganizerDashboard();
      } catch (error) {
        createForm.appendChild(createNotice(error.message || 'Could not create event.', 'error-message'));
      } finally {
        submit.disabled = false;
        submit.textContent = 'Create and publish event';
      }
    });

    const eventsList = el('section', { className: 'filters-panel organizer-events' }, [
      el('h2', { text: 'My events' }),
      ...(events.length ? events.map((event) => renderEventCard(event, loadOrganizerDashboard)) : [el('p', { className: 'empty' }, ['No events created yet.'])]),
    ]);

    const attendeeList = el('section', { className: 'filters-panel organizer-attendees' }, [
      el('h2', { text: 'Registered attendees' }),
      el('p', { className: 'muted', text: 'Attendees registered for your own events only.' }),
      ...(registrations.length ? registrations.map(renderRegistration) : [el('p', { className: 'empty' }, ['No attendee registrations yet.'])]),
    ]);

    root.replaceChildren(el('section', { className: 'home-page' }, [
      el('div', { className: 'filters-heading organizer-heading' }, [
        el('div', {}, [el('p', { className: 'section-kicker', text: 'Organizer' }), el('h1', { text: 'Event management' })]),
        el('button', { type: 'button', className: 'secondary-button', onClick: () => { clearToken(); window.location.href = './login.html'; } }, ['Log out']),
      ]),
      createForm,
      eventsList,
      attendeeList,
    ]));
  } catch (error) {
    root.replaceChildren(el('div', { className: 'filters-panel' }, [
      el('h2', { text: 'Access denied' }),
      el('p', { className: 'error-message' }, [error.message]),
      el('a', { href: './login.html', className: 'button-link' }, ['Try another account']),
    ]));
  }
}

function renderEventCard(event, refresh) {
  const eventEdit = el('form', { className: 'organizer-edit-form' }, [
    el('h3', { text: 'Edit event' }),
    el('div', { className: 'filters-grid organizer-edit-grid' }, [
      el('label', { className: 'field-label' }, ['Title', el('input', { name: 'title', type: 'text', value: event.title, required: true })]),
      el('label', { className: 'field-label' }, ['City', el('input', { name: 'city', type: 'text', value: event.city, required: true })]),
      el('label', { className: 'field-label' }, ['Venue', el('input', { name: 'venue', type: 'text', value: event.venue || '' })]),
      el('label', { className: 'field-label' }, ['Date', el('input', { name: 'date', type: 'datetime-local', value: datetimeLocalValue(event.startsAt), required: true })]),
    ]),
    el('button', { type: 'submit', className: 'secondary-button' }, ['Save event']),
  ]);

  eventEdit.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();
    const values = new FormData(eventEdit);
    try {
      await updateEvent(event.id, {
        title: values.get('title'),
        city: values.get('city'),
        venue: values.get('venue'),
        date: new Date(values.get('date')).toISOString(),
      });
      await refresh();
    } catch (error) {
      alert(error.message || 'Could not update event.');
    }
  });

  const tierCards = (event.tiers || []).map((tier) => {
    const tierEdit = el('form', { className: 'organizer-tier-edit' }, [
      el('input', { name: 'name', type: 'text', value: tier.name, 'aria-label': 'Tier name', required: true }),
      el('input', { name: 'price', type: 'number', min: '0', step: '1', value: String((tier.price || 0) / 100), 'aria-label': 'Price in naira', required: true }),
      el('input', { name: 'capacity', type: 'number', min: String(tier.sold || 0), step: '1', value: String(tier.capacity), 'aria-label': 'Tier capacity', required: true }),
      el('button', { type: 'submit', className: 'secondary-button' }, ['Save tier']),
    ]);

    tierEdit.addEventListener('submit', async (submitEvent) => {
      submitEvent.preventEvent?.();
      submitEvent.preventDefault();
      const values = new FormData(tierEdit);
      const naira = Number(values.get('price'));
      const capacity = Number(values.get('capacity'));
      try {
        await updateTier(event.id, tier.id, {
          name: values.get('name'),
          priceCents: Math.round(naira * 100),
          capacity,
        });
        await refresh();
      } catch (error) {
        alert(error.message || 'Could not update tier.');
      }
    });

    return el('article', { className: 'tier-card organizer-tier-card' }, [
      el('div', { className: 'tier-card-header' }, [
        el('h3', { text: tier.name }),
        el('span', { className: 'availability', text: `${Math.max(0, tier.capacity - tier.sold)} left` }),
      ]),
      el('p', { className: 'tier-price', text: formatPriceCents(tier.price) }),
      tierEdit,
    ]);
  });

  const statusButton = el('button', {
    type: 'button',
    className: 'secondary-button',
    onClick: async () => {
      try {
        if (event.status === 'published') await unpublishEvent(event.id);
        else await publishEvent(event.id);
        await refresh();
      } catch (error) {
        alert(error.message || 'Could not update event status.');
      }
    },
  }, [event.status === 'published' ? 'Unpublish' : 'Publish']);

  return el('article', { className: 'organizer-event-card' }, [
    el('div', { className: 'organizer-event-header' }, [
      el('div', {}, [
        el('h3', { text: event.title }),
        el('p', { className: 'muted', text: `${event.city} · ${event.venue || 'Venue not set'}` }),
      ]),
      el('span', { className: event.status === 'published' ? 'availability' : 'availability sold', text: event.status }),
    ]),
    eventEdit,
    el('h4', { text: 'Ticket tiers' }),
    el('div', { className: 'tier-list organizer-tier-list' }, tierCards),
    statusButton,
  ]);
}

function renderRegistration(registration) {
  return el('article', { className: 'attendee-registration' }, [
    el('div', {}, [
      el('strong', { text: registration.attendee?.name || 'Registered attendee' }),
      el('p', { className: 'muted', text: registration.attendee?.email || 'Email unavailable' }),
    ]),
    el('div', {}, [
      el('strong', { text: registration.eventTitle }),
      el('p', { className: 'muted', text: `${registration.tierName || 'Ticket'} · ${registration.quantity} ticket(s) · ${registration.status}` }),
      el('code', { text: registration.reference }),
    ]),
  ]);
}

loadOrganizerDashboard();
