'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * The root layout (header, footer, <html lang/dir>) is rendered once and kept across
 * client-side navigations. It differs between the pilots (/ru, /ar) and the rest of the
 * site, so when a link crosses that boundary, reload the page to get the right layout.
 */
export default function LangBoundary({ serverLang }: { serverLang: 'ru' | 'ar' | null }) {
  const pathname = usePathname();
  useEffect(() => {
    const lang = pathname.match(/^\/(ru|ar)(?=\/|$)/)?.[1] ?? null;
    if (lang !== serverLang) window.location.reload();
  }, [pathname, serverLang]);
  return null;
}
