import { clearToken, getToken } from './session.js';
import { getCurrentUser } from './api.js';

async function buildNav() {
  const nav = document.querySelector('.nav');
  if (!nav) return;

  let links = nav.querySelector('.nav-links');
  if (!links) {
    links = document.createElement('div');
    links.className = 'nav-links';
    nav.appendChild(links);
  }

  links.replaceChildren();

  if (!getToken()) {
    const login = document.createElement('a');
    login.href = './login.html';
    login.className = 'nav-login';
    login.textContent = 'Login';
    links.appendChild(login);
    return;
  }

  try {
    const user = await getCurrentUser();
    if (user.role === 'attendee') addLink(links, './tickets.html', 'My tickets');
    if (user.role === 'organizer') addLink(links, './organizer.html', 'My events');
    if (user.role === 'staff') addLink(links, './checkin.html', 'Check-in');

    const userLabel = document.createElement('span');
    userLabel.className = 'nav-user';
    userLabel.textContent = user.name || user.email;
    links.appendChild(userLabel);

    const logout = document.createElement('button');
    logout.type = 'button';
    logout.className = 'nav-logout';
    logout.textContent = 'Log out';
    logout.addEventListener('click', () => {
      clearToken();
      window.location.href = './login.html';
    });
    links.appendChild(logout);
  } catch {
    const login = document.createElement('a');
    login.href = './login.html';
    login.className = 'nav-login';
    login.textContent = 'Login';
    links.appendChild(login);
  }
}

function addLink(container, href, text) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = text;
  container.appendChild(link);
}

buildNav();
