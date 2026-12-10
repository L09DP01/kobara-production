import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { DOC_SLUGS } from '@/content/docs/generated';
import { helpCategories, publishedHelpArticles } from '@/lib/help-center-content';
import { productPages, solutionPages, developerPages, paymentMethodPages, resourcePages } from '@/lib/public-site-content';
import { publicSeoOrigin } from '@/lib/public-seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = publicSeoOrigin((await headers()).get('host'));
  if (origin === 'https://docs.kobara.app') {
    return DOC_SLUGS.map(slug => ({ url: `${origin}/docs/${slug}` }));
  }
  if (origin === 'https://help.kobara.app') {
    return [
      { url: `${origin}/` },
      ...helpCategories.map(category => ({ url: `${origin}/${category.slug}` })),
      ...publishedHelpArticles.map(article => ({ url: `${origin}/${article.path}`, lastModified: article.lastUpdatedAt })),
    ];
  }
  if (!origin) return [];
  const pages = { products: productPages, solutions: solutionPages, developers: developerPages, 'payment-methods': paymentMethodPages, resources: resourcePages };
  return [
    '/', '/pricing', '/contact', '/terms', '/privacy', '/account-closure', '/developer', '/partnership/ambassador',
    ...Object.entries(pages).flatMap(([section, entries]) => Object.keys(entries).map(slug => `/${section}/${slug}`)),
  ].map(path => ({ url: `${origin}${path}` }));
}
