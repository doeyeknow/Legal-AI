import Link from 'next/link';
import { ALL_MOTIONS, CATEGORIES } from '@/lib/motions/data';
import { DISCLAIMER } from '@/lib/motions/types';
import LibrarySearch from '@/components/LibrarySearch';
import FinderShell from '@/components/FinderShell';
import JsonLd from '@/components/JsonLd';
import { Icon, CATEGORY_ICONS } from '@/components/icons';
import {
  categoryBlurb,
  categoryPath,
  heroImagePath,
  motionsInCategory,
} from '@/lib/library-pages';
import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Document library — 365 legal forms and templates',
  description: `Browse ${ALL_MOTIONS.length} legal document templates across ${CATEGORIES.length} categories: ${CATEGORIES.join(', ')}. Open a category, read each document's details, then start the free interview and download a ready-to-use PDF for $5.`,
  keywords: [...CATEGORIES, ...ALL_MOTIONS.map((m) => m.name)],
  alternates: { canonical: '/library' },
  openGraph: {
    url: '/library',
    title: 'Document library | quikForm',
    images: [heroImagePath('Document library', '365 documents')],
  },
};

const LIBRARY_LD = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Document library',
  url: `${SITE_URL}/library`,
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: CATEGORIES.length,
    itemListElement: CATEGORIES.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c,
      description: categoryBlurb(c),
      url: `${SITE_URL}${categoryPath(c)}`,
    })),
  },
};

export default function LibraryPage() {
  return (
    <FinderShell>
      <div className="library">
        <JsonLd data={LIBRARY_LD} />
        <h1>Document library</h1>
        <p>
          {ALL_MOTIONS.length} documents in {CATEGORIES.length} categories. Open a category to see
          its documents, or search everything at once. Or{' '}
          <Link href="/interview">describe your situation</Link> and let the interview match it for
          you. Prefer reading first? See the <Link href="/guides">step-by-step guides</Link>.
        </p>
        <p className="fineprint">{DISCLAIMER}</p>
        <LibrarySearch motions={ALL_MOTIONS} />
        <div className="libcatrows">
          {[...CATEGORIES].sort((a, b) => a.localeCompare(b)).map((c) => {
            const list = motionsInCategory(c);
            return (
              <Link key={c} href={categoryPath(c)} className="libcatrow" data-ripple>
                <img
                  className="libcatthumb"
                  src={heroImagePath(`${c} documents`, c)}
                  alt=""
                  width={1200}
                  height={630}
                  loading="lazy"
                  decoding="async"
                />
                <span className="featicon" aria-hidden="true">
                  <Icon name={CATEGORY_ICONS[c] || 'doc'} size={20} />
                </span>
                <span className="libcatname">{c}</span>
                <span className="libcatcount">
                  {list.length} document{list.length === 1 ? '' : 's'}
                </span>
                <Icon name="chevronRight" size={15} />
              </Link>
            );
          })}
        </div>
        <section className="libhonest">
          <h2>Honest about what this is</h2>
          <p>
            Some motions are routine paperwork courts expect people to file themselves —
            continuances, fee waivers, support changes. Some are not: a motion to suppress
            evidence or for summary judgment is real legal argument, and this service says so on
            those flows and points you to a lawyer or legal aid. Every criminal flow starts with a
            reminder: if you cannot afford a lawyer, you have the right to a court-appointed one.
            Ask for it.
          </p>
        </section>
        <section className="libfine">
          <p className="fineprint">{DISCLAIMER}</p>
          <p className="fineprint">
            This service prepares documents from the answers you give. It does not review your
            case, and it cannot tell you whether a motion is right for you. Court rules, fees, and
            deadlines vary by court and change over time — confirm them with the clerk of your
            court. If your situation involves a child in danger, a criminal charge, or a deadline
            measured in days, contact a lawyer or your local legal aid office as well.
          </p>
        </section>
      </div>
    </FinderShell>
  );
}
