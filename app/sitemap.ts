import type { MetadataRoute } from 'next';
import { ALL_MOTIONS, CATEGORIES } from '@/lib/motions/data';
import { categoryPath, motionPath } from '@/lib/library-pages';
import { guidePath } from '@/lib/guides';
import { SITE_URL } from '@/lib/site';

// Home, the library, the interview, and one landing URL per motion
// template (the interview deep link, which carries its own title).
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/library`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/interview`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/membership`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    ...CATEGORIES.map((c) => ({
      url: `${SITE_URL}${categoryPath(c)}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
    ...ALL_MOTIONS.map((m) => ({
      url: `${SITE_URL}${motionPath(m)}`,
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/guides`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    ...ALL_MOTIONS.map((m) => ({
      url: `${SITE_URL}${guidePath(m)}`,
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: 0.75,
    })),
  ];
}
