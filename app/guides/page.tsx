import Link from 'next/link';
import { ALL_MOTIONS, CATEGORIES } from '@/lib/motions/data';
import { DISCLAIMER } from '@/lib/motions/types';
import FinderShell from '@/components/FinderShell';
import JsonLd from '@/components/JsonLd';
import DocIcon from '@/components/DocIcon';
import { guidePath, guideTitle } from '@/lib/guides';
import { heroImagePath } from '@/lib/library-pages';
import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Legal document guides — how to file, step by step',
  description: `Plain-English guides for ${ALL_MOTIONS.length} legal documents: what each one does, when you need it, what to gather, and the traps to avoid. Free interview, ready-to-use PDF for $5.`,
  keywords: ['legal document guides', 'how to file a motion', ...CATEGORIES],
  alternates: { canonical: '/guides' },
  openGraph: {
    url: '/guides',
    title: 'Legal document guides | quikForm',
    images: [heroImagePath('Legal document guides', 'Guides')],
  },
};

const LD = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Legal document guides',
  url: `${SITE_URL}/guides`,
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: ALL_MOTIONS.length,
    itemListElement: ALL_MOTIONS.map((m, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: guideTitle(m),
      url: `${SITE_URL}${guidePath(m)}`,
    })),
  },
};

export default function GuidesPage() {
  return (
    <FinderShell>
      <div className="library">
        <JsonLd data={LD} />
        <h1>Legal document guides</h1>
        <p>
          {ALL_MOTIONS.length} plain-English guides: what each document does, when you need it,
          what to gather, and the traps to avoid. Pick one, then start the free interview.
        </p>
        <p className="fineprint">{DISCLAIMER}</p>
        {[...CATEGORIES].sort((a, b) => a.localeCompare(b)).map((c) => (
          <section key={c}>
            <img
              className="libhero"
              src={heroImagePath(`${c} guides`, c)}
              alt=""
              width={1200}
              height={630}
              loading="lazy"
              decoding="async"
            />
            <h2>{c}</h2>
            <div className="libdoclist">
              {ALL_MOTIONS.filter((m) => m.category === c).map((m) => (
                <Link key={m.id} href={guidePath(m)} className="libdoccard" data-ripple>
                  <DocIcon motion={m} size={38} />
                  <span className="feattitle">{guideTitle(m)}</span>
                  <span className="featbody">{m.purpose}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </FinderShell>
  );
}
