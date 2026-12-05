const TOKEN_KEY = 'ticketing_token';

export function saveToken(token) {
  if (!token || typeof localStorage === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function getToken() {
  if (typeof localStorage === 'undefined') return '';
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function clearToken() {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
}

export function authHeaders(extra = {}) {
  const token = getToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function fetchJson(url, options = {}) {
  const token = getToken();
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (error) {
    throw new Error('Network request failed');
  }

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const message = payload?.error?.message || 'Request failed.';
    const code = payload?.error?.code || 'REQUEST_FAILED';
    const error = new Error(message);
    error.code = code;
    error.status = response.status;

    if (response.status === 401 && code === 'UNAUTHENTICATED' && token) {
      clearToken();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ticketing-session-expired'));
    }

    throw error;
  }

  return payload;
}

export function userFromToken() {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1] || ''));
    return payload;
  } catch {
    return null;
  }
}
