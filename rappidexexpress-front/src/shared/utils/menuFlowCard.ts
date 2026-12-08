// Menu Flow stores the textual address in clientLocation; never use it as href.
export const menuFlowMapLink = (value?: string, latitude?: number, longitude?: number): string | null => {
  if (value) {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
          ((['www.google.com','google.com','maps.google.com','www.google.com.br','google.com.br','maps.google.com.br'].includes(host) && (url.pathname === '/maps' || url.pathname.startsWith('/maps/') || (host.startsWith('maps.') && url.pathname === '/')) && !url.searchParams.has('url') && !url.searchParams.has('redirect')) ||
           (host === 'maps.app.goo.gl' && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) || (host === 'goo.gl' && /^\/maps\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)))) return url.href;
    } catch { /* fallback to coordinates/address */ }
  }
  if (typeof latitude === 'number' && typeof longitude === 'number' && Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  return null;
};

