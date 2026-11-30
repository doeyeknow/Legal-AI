import Link from 'next/link';
import { DISCLAIMER } from '@/lib/motions/types';
import { Icon, type IconName } from '@/components/icons';
import HelpTip from '@/components/HelpTip';
import JsonLd from '@/components/JsonLd';
import HomeWalkthrough from '@/components/HomeWalkthrough';
import HeroSlides from '@/components/HeroSlides';
import MembershipPlans from '@/components/MembershipPlans';
import { ALL_MOTIONS, CATEGORIES } from '@/lib/motions/data';
import type { Metadata } from 'next';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: { absolute: `${SITE_NAME}.org — Court motions, wills & business documents for $5` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: '/' },
};

const HOME_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#org`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      publisher: { '@id': `${SITE_URL}/#org` },
      inLanguage: 'en-US',
    },
    {
      '@type': 'WebApplication',
      name: `${SITE_NAME} — ${SITE_TAGLINE}`,
      url: SITE_URL,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any (web browser)',
      description: SITE_DESCRIPTION,
      offers: {
        '@type': 'Offer',
        price: '5.00',
        priceCurrency: 'USD',
        description: 'One document PDF with next-step instructions. The interview is free.',
      },
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Document categories',
        itemListElement: CATEGORIES.map((c) => ({
          '@type': 'OfferCatalog',
          name: c,
          url: `${SITE_URL}/library`,
        })),
      },
      publisher: { '@id': `${SITE_URL}/#org` },
    },
  ],
};

// Homepage: the hero with the one primary action and quick entries
// (still an app home on a phone's first screen), then a scrolling
// showcase: an interactive walkthrough, the feature set, pricing,
// and the honest fine print.
const QUICK: { href: string; icon: IconName; label: string; sub: string }[] = [
  { href: '/library', icon: 'book', label: 'Document library', sub: 'Browse all documents' },
  { href: '/dashboard', icon: 'folder', label: 'My cases', sub: 'Case manager' },
  { href: '/dashboard/practice', icon: 'target', label: 'Hearing practice', sub: 'Member tool' },
  { href: '/account', icon: 'person', label: 'Account', sub: 'Saved information' },
];

interface Feature { icon: IconName; title: string; body: string; href?: string }

const GROUPS: { kicker: string; title: string; features: Feature[] }[] = [
  {
    kicker: 'Prepare',
    title: 'Get the right document, written well',
    features: [
      { icon: 'book', title: `${ALL_MOTIONS.length} document templates`, body: `Court motions — continuances, custody and support changes, eviction stays, appeals — plus wills and estate basics, starting a business or nonprofit, contracts, consumer letters, property and vehicle documents, disability appeals, licensing packets, and copyright/patent preparation across ${CATEGORIES.length} categories.`, href: '/library' },
      { icon: 'chat', title: 'A plain-English interview', body: 'Describe your need, get matched, answer one question at a time — typing or voice.' },
      { icon: 'sparkle', title: 'AI polish, your choice', body: 'Optional rewrite to sound professional. Keep yours or take the polish.' },
      { icon: 'wallet', title: 'Free fee waiver form', body: 'Add a court fee waiver request to your filing at no charge.' },
      { icon: 'pencil', title: 'Review and e-sign', body: 'Edit any answer, sign on screen, download a filing-ready PDF.' },
      { icon: 'person', title: 'Your details, saved', body: 'Save your details once; new documents start filled in.', href: '/account' },
    ],
  },
  {
    kicker: 'Case manager',
    title: 'Your whole case, in one place',
    features: [
      { icon: 'folder', title: 'Case manager', body: 'Documents, next steps, and deadlines for every matter in one file.', href: '/dashboard' },
      { icon: 'files', title: 'Business & disability case files', body: 'Formation bundles with state steps, and SSA files that track deadlines and records requests.' },
      { icon: 'list', title: 'Case timeline', body: 'Filings, mail, deadlines, and hearings in date order.' },
      { icon: 'eye', title: 'Instant document preview', body: 'Read, print, or download any document without leaving the case.' },
      { icon: 'mail', title: 'Court mail inbox', body: 'A private court-email address with search, stars, and replies.', href: '/dashboard/inbox' },
      { icon: 'calendar', title: 'Deadlines & calendar', body: 'Hearings and deadlines on a month calendar, with new-mail alerts.', href: '/dashboard/calendar' },
      { icon: 'files', title: 'Evidence locker', body: 'Every generated document across your cases, ready to share.', href: '/dashboard/evidence' },
    ],
  },
  {
    kicker: 'Get ready',
    title: 'Walk into court prepared',
    features: [
      { icon: 'target', title: 'Hearing practice', body: 'Rehearse likely judge questions with coaching after each answer.', href: '/dashboard/practice' },
      { icon: 'headphones', title: 'Hearing companion', body: 'Live transcript and quiet suggestions, where the court allows it.', href: '/dashboard/hearing-live' },
      { icon: 'search', title: 'Warrant & case lookup', body: 'The official way to check a warrant or case, state by state.', href: '/dashboard/warrants' },
      { icon: 'gavel', title: 'Charge library', body: 'Forty common charges in plain English: meaning, proof, range.', href: '/dashboard/charges' },
    ],
  },
];

export default function Home() {
  return (
    <div className="homepage">
      <JsonLd data={HOME_LD} />
      <section className="hero-card homehero">
        <HeroSlides />
        <p className="eyebrow">Legal document preparation</p>
        <h1>The legal document you need, done in minutes.</h1>
        <p className="herosub">
          Answer plain-English questions. Get a ready-to-use PDF with next steps.
        </p>
        <div className="herobtns">
          <Link className="btn primary big" href="/interview">Start free</Link>
          <Link className="btn ghost big" href="/library">Browse documents</Link>
        </div>
        <p className="heroprice">
          Free interview · <strong>$5</strong> per PDF · free with membership
        </p>
        <div className="herotiles" aria-label="Popular document types">
          {[
            { href: '/library/general-civil', icon: 'gavel' as IconName, label: 'Court motions' },
            { href: '/library/wills-and-estate', icon: 'scroll' as IconName, label: 'Wills & estate' },
            { href: '/library/business-and-nonprofit', icon: 'briefcase' as IconName, label: 'Start a business' },
            { href: '/library/disability-ssa', icon: 'medical' as IconName, label: 'Disability Case Management' },
            { href: '/library/consumer-letters', icon: 'mail' as IconName, label: 'Consumer letters' },
            { href: '/library/intellectual-property', icon: 'copyright' as IconName, label: 'Copyright & patents' },
          ].map((t) => (
            <Link key={t.href} href={t.href} className="herotile" data-ripple>
              <Icon name={t.icon} size={20} />
              <span>{t.label}</span>
            </Link>
          ))}
        </div>
        <p className="homerow">
          <HelpTip title="How this works">
            Describe what you need in plain words. We match it to the right document, ask its
            questions one at a time, and prepare your PDF. The interview is free; pay $5 for the
            PDF and next-step instructions, or download with membership.
          </HelpTip>
          <HelpTip title="The fine print">{DISCLAIMER}</HelpTip>
        </p>
      </section>

      <nav className="quickgrid" aria-label="Quick entries">
        {QUICK.map((q) => (
          <Link key={q.href} className="quicktile" href={q.href} data-ripple>
            <span className="quickicon" aria-hidden="true"><Icon name={q.icon} size={20} /></span>
            <span className="quicktexts">
              <span className="quicklabel">{q.label}</span>
              <span className="quicksub">{q.sub}</span>
            </span>
          </Link>
        ))}
      </nav>

      <ul className="statstrip" aria-label="At a glance">
        <li><strong>{ALL_MOTIONS.length}</strong><span>documents · {CATEGORIES.length} categories</span></li>
        <li><strong>$5</strong><span>per finished document</span></li>
        <li><strong>Free</strong><span>document interview</span></li>
        <li><strong>Any device</strong><span>phone, tablet, or computer</span></li>
      </ul>

      <section className="homesec" id="how" aria-labelledby="how-h">
        <p className="eyebrow">How it works</p>
        <h2 id="how-h">From “what do I do?” to a finished document in five steps</h2>
        <p className="seclede">No legal jargon, no blank forms. Tap a step to see what it looks like.</p>
        <HomeWalkthrough />
      </section>

      {GROUPS.map((g) => (
        <section className="homesec" key={g.kicker} aria-label={g.title}>
          <p className="eyebrow">{g.kicker}</p>
          <h2>{g.title}</h2>
          <div className={`featgrid n${g.features.length}`}>
            {g.features.map((f) => {
              const inner = (
                <>
                  <span className="featicon" aria-hidden="true"><Icon name={f.icon} size={20} /></span>
                  <span className="feattitle">{f.title}</span>
                  <span className="featbody">{f.body}</span>
                  {f.href && <span className="featmore">Open <Icon name="chevronRight" size={13} /></span>}
                </>
              );
              return f.href ? (
                <Link key={f.title} href={f.href} className="featcard link" data-ripple>{inner}</Link>
              ) : (
                <div key={f.title} className="featcard">{inner}</div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="homesec" id="pricing" aria-labelledby="price-h">
        <p className="eyebrow">Pricing</p>
        <h2 id="price-h">Buy one document or get all the tools</h2>
        <article className="pricecard single-motion">
          <div>
            <h3 className="pricename">One document, no subscription</h3>
            <p className="featbody">Start the interview for free. Pay once for the PDF and next-step instructions.</p>
          </div>
          <p className="priceamt"><s className="price-reference">$10</s> $5</p>
          <Link className="btn primary" href="/interview">Start my document</Link>
        </article>
        <h3 className="membership-label">Membership plans</h3>
        <p className="featbody">Every plan includes the dashboard, all tools, and unlimited document PDFs with next-step instructions at no extra charge.</p>
        <MembershipPlans />
      </section>

      <section className="homesec honest" aria-labelledby="honest-h">
        <h2 id="honest-h">What we are, honestly</h2>
        <p className="featbody">
          quikForm prepares documents from your answers. We are not a law firm and we don’t give
          legal advice. If your situation is complicated or a lot is at stake, talk to a lawyer or
          your local legal aid office.
        </p>
        <p className="fineprint">{DISCLAIMER}</p>
      </section>

      <section className="homecta">
        <h2>Ready when you are</h2>
        <p className="seclede">Start for free, then buy a PDF for $5 or download it at no extra charge with membership.</p>
        <Link className="btn primary big" href="/interview">Start my document</Link>
        <Link className="btn ghost big" href="/library">Browse the library</Link>
      </section>
    </div>
  );
}
