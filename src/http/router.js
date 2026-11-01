export function createRouter(routes = []) {
  const list = routes.map((route) => ({
    method: String(route.method || 'GET').toUpperCase(),
    path: route.path,
    handler: route.handler,
    params: [...(route.path.match(/:[^/]+/g) || [])].map((param) => param.slice(1)),
  }));

  return {
    match(method, path) {
      const normalizedMethod = String(method || 'GET').toUpperCase();
      const normalizedPath = path || '/';

      for (const route of list) {
        if (route.method !== normalizedMethod) continue;

        const routeParts = route.path.split('/').filter(Boolean);
        const requestParts = normalizedPath.split('/').filter(Boolean);

        if (routeParts.length !== requestParts.length) continue;

        const params = {};
        let isMatch = true;

        for (let i = 0; i < routeParts.length; i += 1) {
          const routePart = routeParts[i];
          const requestPart = requestParts[i];

          if (routePart.startsWith(':')) {
            params[routePart.slice(1)] = requestPart;
          } else if (routePart !== requestPart) {
            isMatch = false;
            break;
          }
        }

        if (isMatch) {
          return { route, params };
        }
      }

      return null;
    },
  };
}
