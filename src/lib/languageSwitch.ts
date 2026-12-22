import type { MouseEvent } from 'react';

/**
 * Click handler for links between carissues.co.il and en.carissues.co.il. The link's href is
 * the clean page URL, which is what crawlers follow and people copy; `?clang=1` (it makes the
 * middleware remember the choice) is added only on a real click, so it never becomes a
 * crawlable duplicate. Ctrl/middle clicks open the clean URL, which shows the same page.
 */
export function rememberLanguageOnClick(e: MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  window.location.assign(`${e.currentTarget.href}?clang=1`);
}
