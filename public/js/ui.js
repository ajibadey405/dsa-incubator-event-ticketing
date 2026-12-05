export function el(tag, props = {}, children = []) {
  const element = document.createElement(tag);

  Object.entries(props).forEach(([key, value]) => {
    if (value === null || value === undefined) return;

    if (key === 'className') {
      element.setAttribute('class', value);
      return;
    }

    if (key === 'dataset') {
      Object.entries(value).forEach(([dataKey, dataValue]) => {
        element.dataset[dataKey] = dataValue;
      });
      return;
    }

    if (key === 'text') {
      element.textContent = value;
      return;
    }

    if (key === 'htmlFor') {
      element.setAttribute('for', value);
      return;
    }

    if (key.startsWith('on') && typeof value === 'function') {
      element.addEventListener(key.slice(2).toLowerCase(), value);
      return;
    }

    element.setAttribute(key, value);
  });

  const normalizedChildren = Array.isArray(children) ? children : [children];
  normalizedChildren
    .filter((child) => child !== null && child !== undefined && child !== false)
    .forEach((child) => {
      if (typeof child === 'string' || typeof child === 'number') {
        element.appendChild(document.createTextNode(String(child)));
        return;
      }
      element.appendChild(child);
    });

  return element;
}

export function formatPriceCents(value) {
  const cents = Number(value ?? 0);
  const amount = cents / 100;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
}
