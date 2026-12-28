'use client';

import dynamic from 'next/dynamic';

/**
 * Loads RuStringsProvider, and the Russian dictionary with it, as a separate chunk. The
 * dynamic() call has to be in a client component: Next.js does not split a client component
 * that a server component imports this way, and every page would download the dictionary.
 */
const RuStringsLoader = dynamic(() => import('./RuStringsProvider'));
export default RuStringsLoader;
