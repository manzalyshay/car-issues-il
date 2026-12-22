// GA4 goal events. gtag is loaded in app/layout.tsx on the production hosts only.
//
// A licence plate must never reach these events. GA4 adds the page address, title and
// referrer to every event on its own, and on /vehicle-lookup/<plate> all three can hold
// the plate, so they are overridden here.

type Params = Record<string, string | number>;
type Gtag = (command: 'event', name: string, params: Params) => void;

/** The URL with the plate replaced by a placeholder (query and hash dropped with it). */
export function withoutPlate(url: string): string {
  return url.replace(/(\/vehicle-lookup\/)[^/?#]+.*$/, '$1plate');
}

/** The goal event for a link clicked on a plate result page, or null for any other link. */
export function plateClickEvent(href: string): string | null {
  const path = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/(ru|ar)(?=\/)/, '');
  if (/^\/cars\/compare\//.test(path)) return 'plate_to_compare';
  if (/^\/cars\/[^/]+\/[^/#?]+#write-review$/.test(path)) return 'plate_to_review';
  if (/^\/cars\/[^/]+\/[^/]+/.test(path)) return 'plate_to_model';
  if (/^\/checklist\/?$/.test(path)) return 'plate_to_checklist';
  return null;
}

export function trackEvent(name: string, params: Params = {}): void {
  if (typeof window === 'undefined') return;
  const safe: Params = {
    ...params,
    page_location: withoutPlate(window.location.href),
    page_referrer: withoutPlate(document.referrer),
    page_title: window.location.pathname.includes('/vehicle-lookup/') ? 'Vehicle lookup result' : document.title,
  };
  // gtag loads after the page is interactive, so an event sent on load may come first: retry for 10 s.
  const send = (triesLeft: number) => {
    const gtag = (window as unknown as { gtag?: Gtag }).gtag;
    if (gtag) {
      try { gtag('event', name, safe); } catch { /* analytics must never break the page */ }
    } else if (triesLeft > 0) {
      setTimeout(() => send(triesLeft - 1), 500);
    }
  };
  send(20);
}
