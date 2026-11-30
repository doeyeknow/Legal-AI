import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CATEGORIES } from '@/lib/motions/data';
import { DISCLAIMER } from '@/lib/motions/types';
import FinderShell from '@/components/FinderShell';
import JsonLd from '@/components/JsonLd';
import { Icon, CATEGORY_ICONS } from '@/components/icons';
import DocIcon from '@/components/DocIcon';
import { BUSINESS_BUNDLES } from '@/lib/business-bundles';
import {
  categoryBlurb,
  categoryFromSlug,
  categoryPath,
  categorySlug,
  heroImagePath,
  motionPath,
  motionsInCategory,
} from '@/lib/library-pages';
import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: categorySlug(c) }));
}

export function generateMetadata({ params }: { params: { category: string } }): Metadata {
  const category = categoryFromSlug(params.category);
  if (!category) return {};
  const list = motionsInCategory(category);
  return {
    title: `${category} documents — ${list.length} forms and templates`,
    description: `${categoryBlurb(category)} ${list.length} documents: ${list.slice(0, 8).map((m) => m.name).join(', ')}${list.length > 8 ? ', and more' : ''}. Free plain-English interview, ready-to-use PDF for $5.`,
    keywords: [category, ...list.map((m) => m.name), ...list.flatMap((m) => m.keywords)],
    alternates: { canonical: categoryPath(category) },
    openGraph: {
      url: categoryPath(category),
      title: `${category} documents | quikForm`,
      description: categoryBlurb(category),
      images: [heroImagePath(`${category} documents`, category)],
    },
  };
}

export default function CategoryPage({ params }: { params: { category: string } }) {
  const category = categoryFromSlug(params.category);
  if (!category) notFound();
  const list = motionsInCategory(category);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${category} documents`,
    url: `${SITE_URL}${categoryPath(category)}`,
    description: categoryBlurb(category),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: list.length,
      itemListElement: list.map((m, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: m.name,
        description: m.purpose,
        url: `${SITE_URL}${motionPath(m)}`,
      })),
    },
  };
  return (
    <FinderShell>
      <div className="library">
        <JsonLd data={ld} />
        <img
          className="libhero"
          src={heroImagePath(`${category} documents`, category)}
          alt={`${category} documents`}
          width={1200}
          height={630}
        />
        <p className="fineprint">
          <Link href="/library">← Document library</Link>
        </p>
        <h1>
          <Icon name={CATEGORY_ICONS[category] || 'doc'} size={26} /> {category}
        </h1>
        <p>{categoryBlurb(category)}</p>
        <p className="fineprint">{DISCLAIMER}</p>
        {category === 'Business & Nonprofit' ? (
          <div className="bizmenu">
            {BUSINESS_BUNDLES.map((b) => (
              <Link
                key={b.id}
                href={`/interview?motion=${encodeURIComponent(b.startMotionId)}`}
                className="bizcard"
                data-ripple
              >
                <span className="featicon" aria-hidden="true">
                  <Icon name={b.id === 'nonprofit' ? 'heart' : b.id === 'partnership' ? 'people' : 'briefcase'} size={22} />
                </span>
                <span className="feattitle">Start a {b.label.toLowerCase()}</span>
                <span className="featbody">
                  {b.documentIds.length} documents, bundled into one case file with every launch
                  step.
                </span>
                <span className="featmore">
                  Start <Icon name="chevronRight" size={13} />
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="libdoclist">
            {list.map((m) => (
              <Link key={m.id} href={motionPath(m)} className="libdoccard" data-ripple>
                <DocIcon motion={m} size={38} />
                <span className="feattitle">{m.name}</span>
                <span className="featbody">{m.purpose}</span>
                <span className="featmore">
                  Details <Icon name="chevronRight" size={13} />
                </span>
              </Link>
            ))}
          </div>
        )}
        <p>
          Not sure which one fits? <Link href="/interview">Describe your situation</Link> and the
          interview will match it.
        </p>
      </div>
    </FinderShell>
  );
}
