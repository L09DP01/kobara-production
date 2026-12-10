import { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { publicSeoOrigin } from '@/lib/public-seo';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = publicSeoOrigin((await headers()).get('host'));
  return {
    rules: {
      userAgent: '*',
      allow: '/',
    },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
