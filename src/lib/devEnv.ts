import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * True on the dev site (Worker car-issues-il-dev, wrangler env "dev", which sets
 * CARISSUES_ENV = "dev") and under local `next dev`. Use it to keep features that are
 * not ready off the live site.
 */
export async function isDevEnvironment(): Promise<boolean> {
  if (process.env.NODE_ENV === 'development') return true;
  if (process.env.CARISSUES_ENV === 'dev') return true;
  try {
    const { env } = await getCloudflareContext({ async: true });
    return (env as { CARISSUES_ENV?: string }).CARISSUES_ENV === 'dev';
  } catch {
    return false;
  }
}
