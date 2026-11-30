import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ALL_MOTIONS } from '@/lib/motions/data';
import { getMotion } from '@/lib/motions/match';
import { DISCLAIMER } from '@/lib/motions/types';
import FinderShell from '@/components/FinderShell';
import JsonLd from '@/components/JsonLd';
import { Icon } from '@/components/icons';
import DocIcon from '@/components/DocIcon';
import {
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
  return ALL_MOTIONS.map((m) => ({ category: categorySlug(m.category), id: m.id }));
}

function load(params: { category: string; id: string }) {
  const motion = getMotion(params.id);
  const category = categoryFromSlug(params.category);
  if (!motion || !category || motion.category !== category) return null;
  return motion;
}

export function generateMetadata({ params }: { params: { category: string; id: string } }): Metadata {
  const motion = load(params);
  if (!motion) return {};
  return {
    title: `${motion.name} — prepare it online`,
    description: `${motion.purpose} Answer plain-English questions, sign, and download the finished PDF with next-step instructions for $5. ${motion.situations[0] || ''}`.trim(),
    keywords: [motion.name, motion.category, ...motion.keywords],
    alternates: { canonical: motionPath(motion) },
    openGraph: {
      url: motionPath(motion),
      title: `${motion.name} | quikForm`,
      description: motion.purpose,
      images: [heroImagePath(motion.name, motion.category)],
    },
  };
}

export default function MotionDetailPage({ params }: { params: { category: string; id: string } }) {
  const motion = load(params);
  if (!motion) notFound();
  const related = motionsInCategory(motion.category).filter((m) => m.id !== motion.id).slice(0, 6);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: motion.name,
    url: `${SITE_URL}${motionPath(motion)}`,
    description: motion.purpose,
    isPartOf: { '@type': 'CollectionPage', name: motion.category, url: `${SITE_URL}${categoryPath(motion.category)}` },
    mainEntity: {
      '@type': 'Product',
      name: motion.name,
      description: motion.purpose,
      category: motion.category,
      offers: { '@type': 'Offer', price: '5.00', priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
    },
  };
  return (
    <FinderShell>
      <div className="library">
        <JsonLd data={ld} />
        <img
          className="libhero"
          src={heroImagePath(motion.name, motion.category)}
          alt={motion.name}
          width={1200}
          height={630}
        />
        <p className="fineprint">
          <Link href="/library">Document library</Link> ·{' '}
          <Link href={categoryPath(motion.category)}>{motion.category}</Link>
        </p>
        <h1><DocIcon motion={motion} size={44} /> {motion.name}</h1>
        <p className="lede">{motion.purpose}</p>
        <div className="herobtns">
          <Link className="btn primary big" href={`/interview?motion=${motion.id}`}>
            Start this document — free interview
          </Link>
        </div>
        <p className="price">Free interview · <strong>$5</strong> per finished PDF · included with membership</p>

        {!!motion.situations.length && (
          <section>
            <h2>When people use this</h2>
            <ul>
              {motion.situations.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2>What you will be asked</h2>
          <p>
            The interview asks {motion.fields.length} question{motion.fields.length === 1 ? '' : 's'}{' '}
            for this document, one at a time, in plain English. Your answers become the finished
            document — review them, sign on screen, and download the PDF with next-step
            instructions.
          </p>
        </section>

        {!!motion.companions.length && (
          <section>
            <h2>What to have ready</h2>
            <ul>
              {motion.companions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2>Doing this yourself</h2>
          <p>{motion.proSe}</p>
        </section>

        {!!motion.gotchas.length && (
          <section>
            <h2>Watch out for</h2>
            <ul>
              {motion.gotchas.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </section>
        )}

        {!!related.length && (
          <section>
            <h2>More in {motion.category}</h2>
            <div className="libdoclist">
              {related.map((m) => (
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
          </section>
        )}

        <p className="fineprint">{DISCLAIMER}</p>
      </div>
    </FinderShell>
  );
}
