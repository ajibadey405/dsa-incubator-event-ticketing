import { getToken, clearToken } from '../session.js';
import { el } from '../ui.js';
import { createEvent, createTier, getCurrentUser, listMyEvents, publishEvent, unpublishEvent } from '../api.js';

const root = document.querySelector('#organizer-root');

async function loadOrganizerDashboard() {
  if (!root) return;

  if (!getToken()) {
    root.replaceChildren(
      el('div', { className: 'filters-panel' }, [
        el('h1', {}, ['Organizer access required']),
        el('a', { href: './login.html', className: 'button-link' }, ['Go to login']),
      ])
    );
    return;
  }

  try {
    root.replaceChildren(el('p', {}, ['Loading organizer dashboard...']));
    const me = await getCurrentUser();
    if (me.role !== 'organizer') {
      throw new Error('You do not have organizer access.');
    }

    const form = el('form', { className: 'filters-panel' }, [
      el('h2', {}, ['Create event']),
      el('label', { className: 'field-label' }, [
        'Title',
        el('input', { id: 'event-title', type: 'text', required: true }),
      ]),
      el('label', { className: 'field-label' }, [
        'City',
        el('input', { id: 'event-city', type: 'text', required: true }),
      ]),
      el('label', { className: 'field-label' }, [
        'Venue',
        el('input', { id: 'event-venue', type: 'text' }),
      ]),
      el('label', { className: 'field-label' }, [
        'Date',
        el('input', { id: 'event-date', type: 'datetime-local', required: true }),
      ]),
      el('button', { type: 'submit', className: 'primary-button' }, ['Create event']),
    ]);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const title = document.querySelector('#event-title')?.value?.trim() || '';
      const city = document.querySelector('#event-city')?.value?.trim() || '';
      const venue = document.querySelector('#event-venue')?.value?.trim() || '';
      const date = document.querySelector('#event-date')?.value || '';

      try {
        const createdEvent = await createEvent({ title, city, venue, date: new Date(date).toISOString() });

        const eventId = createdEvent.id;
        await createTier(eventId, { name: 'General', price: 5000, capacity: 100 });
        await publishEvent(eventId);

        const notice = el('p', { className: 'success-message' }, ['Event created successfully.']);
        form.appendChild(notice);
      } catch (error) {
        const notice = el('p', { className: 'error-message' }, [error.message]);
        form.appendChild(notice);
      }
    });

    const events = await listMyEvents();
    const eventsList = el('div', { className: 'events-list' }, [
      el('h2', {}, ['My Events']),
      ...(events.length ? events.map((event) =>
        el('div', { className: 'event-item' }, [
          el('h3', {}, [event.title]),
          el('p', {}, [`${event.city} · ${event.venue || 'Venue not set'}`]),
          el('p', {}, [`Status: ${event.status}`]),
          el('button', {
            type: 'button',
            className: 'primary-button',
            onClick: async () => {
              try {
                if (event.status === 'published') {
                  await unpublishEvent(event.id);
                } else {
                  await publishEvent(event.id);
                }
                await loadOrganizerDashboard();
              } catch (error) {
                alert(error.message || 'Could not update event status.');
              }
            },
          }, [event.status === 'published' ? 'Unpublish' : 'Publish']),
        ])
      ) : [el('p', { className: 'empty' }, ['No events created yet.'])]),
    ]);

    root.replaceChildren(
      el('section', { className: 'home-page' }, [
        el('h1', {}, ['Organizer dashboard']),
        el('button', {
          type: 'button',
          className: 'primary-button',
          onClick: () => {
            clearToken();
            window.location.href = './login.html';
          },
        }, ['Log out']),
        form,
        eventsList,
      ])
    );
  } catch (error) {
    root.replaceChildren(
      el('div', { className: 'filters-panel' }, [
        el('h2', {}, ['Access denied']),
        el('p', { className: 'error-message' }, [error.message]),
        el('a', { href: './login.html', className: 'button-link' }, ['Try another account']),
      ])
    );
  }
}

loadOrganizerDashboard();
