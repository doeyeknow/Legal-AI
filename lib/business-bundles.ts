// Business / nonprofit formation bundles. Client-safe: shared by
// the case view, the interview seeding, and the server-side case
// attach logic in lib/cases.ts.

import type { Answers } from './motions/types';

export interface BundleStep {
  text: string;
  links?: { label: string; url: string }[];
}

export interface BusinessBundle {
  id: 'llc' | 'nonprofit' | 'sole-prop' | 'partnership';
  label: string;
  startMotionId: string;
  documentIds: string[];
  entityKeys: string[];
}

export const BUSINESS_BUNDLES: BusinessBundle[] = [
  {
    id: 'llc',
    label: 'LLC formation',
    startMotionId: 'llc-articles-of-organization',
    documentIds: [
      'llc-articles-of-organization',
      'llc-operating-agreement',
      'ein-application-worksheet',
    ],
    entityKeys: ['llcName', 'entityName'],
  },
  {
    id: 'sole-prop',
    label: 'Sole proprietorship',
    startMotionId: 'dba-statement-worksheet',
    documentIds: ['dba-statement-worksheet', 'ein-application-worksheet'],
    entityKeys: ['businessName', 'entityName'],
  },
  {
    id: 'partnership',
    label: 'Partnership',
    startMotionId: 'partnership-agreement',
    documentIds: ['partnership-agreement', 'ein-application-worksheet'],
    entityKeys: ['businessName', 'entityName'],
  },
  {
    id: 'nonprofit',
    label: 'Nonprofit formation',
    startMotionId: 'nonprofit-articles',
    documentIds: [
      'nonprofit-articles',
      'nonprofit-bylaws',
      'ein-application-worksheet',
      'form-1023-worksheet',
    ],
    entityKeys: ['corpName', 'entityName'],
  },
];

export function bundleForMotion(motionId: string): BusinessBundle | null {
  return BUSINESS_BUNDLES.find((b) => b.documentIds.includes(motionId)) || null;
}

export function entityNameFromAnswers(
  bundle: BusinessBundle,
  answers: Record<string, string> | undefined,
): string {
  if (!answers) return '';
  for (const key of bundle.entityKeys) {
    const value = String(answers[key] || '').trim();
    if (value) return value;
  }
  return '';
}

export interface BundleDocumentLike {
  motionId: string;
  answers?: Record<string, string>;
  createdAt?: string;
}

export interface BundleCaseInfo {
  bundle: BusinessBundle;
  entityName: string;
  state: string;
  completedIds: string[];
  nextMotionId: string | null;
}

function bundleScore(bundle: BusinessBundle, documents: BundleDocumentLike[]): number {
  let score = 0;
  for (const doc of documents) {
    if (doc.motionId === bundle.startMotionId) score += 3;
    else if (doc.motionId === 'ein-application-worksheet') {
      const type = String(doc.answers?.entityType || '').toLowerCase();
      if (bundle.id === 'llc' && type === 'llc') score += 1;
      if (bundle.id === 'nonprofit' && type.includes('nonprofit')) score += 1;
    } else if (bundle.documentIds.includes(doc.motionId)) score += 1;
  }
  return score;
}

export function bundleFromDocuments(
  documents: BundleDocumentLike[],
  fallbackTitle = '',
  fallbackState = '',
): BundleCaseInfo | null {
  const scored = BUSINESS_BUNDLES
    .map((bundle) => ({ bundle, score: bundleScore(bundle, documents) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  const bundle = scored[0].bundle;
  const sorted = [...documents].sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );
  let entityName = '';
  let state = '';
  for (const doc of sorted) {
    if (!entityName) entityName = entityNameFromAnswers(bundle, doc.answers);
    if (!state) state = String(doc.answers?.state || '').trim();
  }
  if (!entityName) entityName = fallbackTitle.trim();
  if (!state) state = fallbackState.trim();
  const completedIds = bundle.documentIds.filter((id) =>
    documents.some((d) => d.motionId === id),
  );
  const nextMotionId = bundle.documentIds.find((id) => !completedIds.includes(id)) || null;
  return { bundle, entityName, state, completedIds, nextMotionId };
}

/** Answers carried from the formation file into the next bundle
 *  document: the entity name under whichever key that document
 *  asks for, the formation state, and any same-key answers the
 *  earlier bundle documents already collected. */
export function seedAnswersForBundleDoc(
  bundle: BusinessBundle,
  targetMotionId: string,
  documents: BundleDocumentLike[],
  fallbackState = '',
): Answers {
  const info = bundleFromDocuments(documents, '', fallbackState);
  const seed: Answers = {};
  const sorted = [...documents].sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );
  for (const doc of sorted) {
    if (!bundle.documentIds.includes(doc.motionId)) continue;
    for (const [key, value] of Object.entries(doc.answers || {})) {
      if (value && String(value).trim()) seed[key] = String(value);
    }
  }
  const entityName = info?.entityName || entityNameFromAnswers(bundle, seed);
  if (entityName) {
    if (targetMotionId === 'ein-application-worksheet') seed.entityName = entityName;
    else if (bundle.id === 'llc') seed.llcName = entityName;
    else seed.corpName = entityName;
  }
  const state = info?.state || fallbackState.trim();
  if (state) seed.state = state;
  if (targetMotionId === 'ein-application-worksheet') {
    seed.entityType = bundle.id === 'llc' ? 'LLC' : bundle.id === 'nonprofit' ? 'Nonprofit corporation' : bundle.id === 'partnership' ? 'Partnership' : 'Sole proprietorship';
  }
  return seed;
}

export function bundleSteps(
  bundle: BusinessBundle,
  state: string,
  entityName: string,
): BundleStep[] {
  const st = state.trim();
  const name = entityName.trim() || (bundle.id === 'llc' ? 'the LLC' : 'the corporation');
  const agency = st
    ? `the ${st} Secretary of State (or the corporations division that handles business filings in ${st})`
    : 'your Secretary of State (or the corporations division that handles business filings in your state)';
  const sba = { label: 'SBA: register your business', url: 'https://www.sba.gov/business-guide/launch-your-business/register-your-business' };
  const ein = { label: 'IRS: apply for an EIN online', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/apply-for-an-employer-identification-number-ein-online' };
  const exempt = { label: 'IRS: applying for tax-exempt status', url: 'https://www.irs.gov/charities-non-profits/applying-for-tax-exempt-status' };

  if (bundle.id === 'llc') {
    return [
      { text: `Check that ${name} is available${st ? ` in ${st}` : ''} on ${agency}'s business search. The name must be distinguishable from existing businesses and include an LLC designator.`, links: [sba] },
      { text: `File the Articles of Organization with ${agency} and pay the state filing fee. Some states require their own form or online filing — use the prepared articles to supply the information. ${name} exists when the state accepts the filing; keep the accepted or stamped copy.` },
      { text: 'Sign the Operating Agreement with every member. It is generally not filed with the state — keep the signed original with the company records and give a copy to the bank when asked.' },
      { text: 'After the state accepts the filing, apply for an EIN at irs.gov. It is free; never pay a third-party site for one. Save the EIN confirmation letter permanently.', links: [ein] },
      { text: `Open a separate business bank account for ${name} and set up bookkeeping from day one — every dollar in and out recorded separately from personal money. Calendar the state annual report and any franchise tax so the LLC is not dissolved for missing them.` },
      { text: `Check ${st ? `${st} and local` : 'state and local'} business-license and permit requirements for the activity (city/county license, seller's permit if selling goods, professional licenses) and get them before opening. QuikForm's Licensing Packets prepare the paperwork.`, links: [sba] },
      { text: `Brand ${name}: pick a logo, colors, and a short tagline, and use them the same way everywhere. Check the name and logo against existing trademarks before printing anything — the Intellectual Property documents include a copyright worksheet and assignment forms.` },
      { text: 'Register a domain name that matches the business name, and set up business email on that domain (you@yourbusiness.com). A matching domain makes the business look established and is where customers will look first.' },
      { text: 'Build a website with a website builder: what you do, where you serve, prices or a quote request, and a contact form. Claim the free Google Business Profile so the business appears in local search and maps.' },
      { text: 'Advertise where customers already are: the Google profile and reviews first, then social media for your trade, local listings, and flyers or door hangers in your service area. Track which ads bring calls so spending follows results.' },
      { text: 'Protect the business: get quotes for general liability insurance, register for state taxes if required, and set a monthly routine for receipts, invoices, and tax deadlines.' },
    ];
  }

  if (bundle.id === 'sole-prop' || bundle.id === 'partnership') {
    const kind = bundle.id === 'sole-prop' ? 'sole proprietorship' : 'partnership';
    return [
      { text: bundle.id === 'sole-prop'
        ? `Register the business name: file the DBA / fictitious-name statement for ${name} with ${st ? `the ${st} county or state office that handles DBAs` : 'the county or state office that handles DBAs'}, and complete any newspaper publication your area requires.`
        : `Sign the Partnership Agreement with every partner before doing business as ${name}. It sets ownership, money, decisions, and what happens if a partner leaves — keep the signed original with the business records.`, links: [sba] },
      { text: 'Apply for an EIN at irs.gov if the business will hire employees, open a business bank account, or (for a partnership) file its own tax return. It is free; save the confirmation letter.', links: [ein] },
      { text: `Open a separate business bank account for ${name} and keep business money apart from personal money from day one. Note: a ${kind} does not separate the owners from business debts the way an LLC or corporation does.` },
      { text: `Check ${st ? `${st} and local` : 'state and local'} business-license and permit requirements for the activity, and get them before opening. QuikForm's Licensing Packets prepare the paperwork.` },
      { text: `Brand ${name}: pick a logo, colors, and a short tagline, used the same way everywhere. Register a matching domain name and set up business email on it.` },
      { text: 'Build a website with a website builder: what you do, where you serve, prices or a quote request, and a contact form. Claim the free Google Business Profile so the business appears in local search and maps.' },
      { text: 'Advertise where customers already are: the Google profile and reviews first, then social media for your trade, local listings, and flyers in your service area. Track which ads bring calls.' },
      { text: 'Protect the business: get quotes for general liability insurance, register for state taxes if required, and set a monthly routine for receipts, invoices, and tax deadlines.' },
    ];
  }

  return [
    { text: `Check that ${name} is available${st ? ` in ${st}` : ''}, then file the Articles of Incorporation with ${agency} and pay the state filing fee. Some states require their own form — use the prepared articles to supply the information, and keep the IRS-required purpose, limitations, and dissolution language.`, links: [sba] },
    { text: 'Hold an organizational board meeting: adopt the bylaws, elect officers, and record the adoption and elections in the minutes. Keep the signed bylaws with the corporation records; they are not filed with the state, but the IRS asks for a copy with the exemption application.' },
    { text: 'After incorporation, apply for an EIN at irs.gov (free), then open a bank account in the corporation\'s name. Save the EIN confirmation letter permanently.', links: [ein] },
    { text: 'Prepare and file the federal exemption application — Form 1023-EZ if eligible, otherwise the full Form 1023 — within 27 months of incorporation so approval, if granted, is retroactive to incorporation. Incorporation alone does not make donations tax-deductible; do not tell donors gifts are deductible until the IRS determination letter arrives.', links: [exempt] },
    { text: `Check whether ${st || 'your state'} requires charity registration before soliciting donations, calendar annual state filings, and after exemption approval file the required annual Form 990-series return every year — three missed years revokes exemption automatically.` },
    { text: `Brand ${name}: a clear name, logo, and one-sentence mission used consistently. Register a matching domain name and set up organization email on it.` },
    { text: 'Build a simple website: mission, programs, board, contact, and — only after the IRS determination letter — an online donation page. Claim the free Google Business Profile for local visibility.' },
    { text: 'Spread the word: announce the launch to your community, list the organization in local directories, and post program updates where supporters already are. Keep donor records from the first gift onward.' },
  ];
}
