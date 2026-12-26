/** Localhost or the Cloudflare dev worker (and its preview URLs): where experiments are shown. */
export function isDevHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1'
    || (hostname.includes('car-issues-il-dev') && hostname.endsWith('.workers.dev'));
}
