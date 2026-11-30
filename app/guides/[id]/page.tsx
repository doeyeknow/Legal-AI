import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ALL_MOTIONS } from '@/lib/motions/data';
import { DISCLAIMER } from '@/lib/motions/types';
import FinderShell from '@/components/FinderShell';
import JsonLd from '@/components/JsonLd';
import DocIcon from '@/components/DocIcon';
import { guideFaqs, guidePath, guideSteps, guideTitle } from '@/lib/guides';
import { heroImagePath, motionPath } from '@/lib/library-pages';
import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';

export function generateStaticParams() {
  return ALL_MOTIONS.map((m) => ({ id: m.id }));
}

function motion(id: string) {
  return ALL_MOTIONS.find((m) => m.id === id) || null;
}

export function generateMetadata({ params }: { params: { id: string } }): Metadata {
  const m = motion(params.id);
  if (!m) return {};
  const title = guideTitle(m);
  return {
    title: `${title} — step-by-step guide`,
    description: `${m.purpose} What you need, the traps to avoid, and how to prepare it in minutes with a free plain-English interview.`,
    keywords: [title, m.name, ...m.keywords, ...m.situations],
    alternates: { canonical: guidePath(m) },
    openGraph: {
      url: guidePath(m),
      title: `${title} | quikForm`,
      description: m.purpose,
      images: [heroImagePath(title, m.category)],
    },
  };
}

export default function GuidePage({ params }: { params: { id: string } }) {
  const m = motion(params.id);
  if (!m) notFound();
  const title = guideTitle(m);
  const steps = guideSteps(m);
  const faqs = guideFaqs(m);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'HowTo',
        name: title,
        description: m.purpose,
        url: `${SITE_URL}${guidePath(m)}`,
        step: steps.map((text, i) => ({
          '@type': 'HowToStep',
          position: i + 1,
          text,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };
  return (
    <FinderShell>
      <div className="library">
        <JsonLd data={ld} />
        <img
          className="libhero"
          src={heroImagePath(title, m.category)}
          alt={title}
          width={1200}
          height={630}
        />
        <p className="fineprint">
          <Link href="/guides">← All guides</Link> · <Link href={motionPath(m)}>Document details</Link>
        </p>
        <h1>
          <DocIcon motion={m} size={34} /> {title}
        </h1>
        <p>{m.purpose}</p>

        <h2>When you need it</h2>
        <ul>
          {m.situations.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>

        <h2>What you will need</h2>
        <ul>
          {m.fields.slice(0, 8).map((f) => (
            <li key={f.key}>{f.label.replace(/\?$/, '')}</li>
          ))}
          {m.companions.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>

        <h2>Step by step</h2>
        <ol>
          {steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>

        {m.gotchas.length > 0 && (
          <>
            <h2>Watch out for</h2>
            <ul>
              {m.gotchas.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </>
        )}

        {m.proSe && (
          <>
            <h2>Can you do it yourself?</h2>
            <p>{m.proSe}</p>
          </>
        )}

        <h2>Common questions</h2>
        {faqs.map((f) => (
          <div key={f.q}>
            <h3>{f.q}</h3>
            <p>{f.a}</p>
          </div>
        ))}

        <p>
          <Link className="btn primary big" href={`/interview?motion=${encodeURIComponent(m.id)}`}>
            Start the free interview
          </Link>
        </p>
        <p className="fineprint">{DISCLAIMER}</p>
      </div>
    </FinderShell>
  );
}
