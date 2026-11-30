// Library page routing: one page per category and one
// details page per document, each with its own SEO
// metadata and a topic hero image.

import { ALL_MOTIONS, CATEGORIES } from './motions/data';
import type { MotionDef } from './motions/types';

export function categorySlug(category: string): string {
  return category
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function categoryFromSlug(slug: string): string | null {
  return CATEGORIES.find((c) => categorySlug(c) === slug) || null;
}

export function motionsInCategory(category: string): MotionDef[] {
  return ALL_MOTIONS.filter((m) => m.category === category);
}

export function motionPath(m: MotionDef): string {
  return `/library/${categorySlug(m.category)}/${m.id}`;
}

export function categoryPath(category: string): string {
  return `/library/${categorySlug(category)}`;
}

/** Topic hero image URL for a category or document page. */
export function heroImagePath(title: string, category: string): string {
  return `/library/hero?title=${encodeURIComponent(title)}&category=${encodeURIComponent(category)}&v=3`;
}

const BLURBS: Record<string, string> = {
  'General Civil': 'Everyday civil-case motions: continuances, dismissals, discovery, and the requests that keep a case moving.',
  'Initiating & Small Claims': 'Start a case the right way: complaints, small-claims filings, and the papers that open a lawsuit.',
  'Family': 'Custody, support, visitation, and family-court changes, written in plain English and ready to file.',
  'Criminal & Post-Conviction': 'Motions for criminal cases and after conviction, with honest notes on when a court-appointed lawyer matters.',
  'Landlord–Tenant': 'Evictions, stays, repairs, deposits, and landlord-tenant disputes for both sides of the lease.',
  'Post-Judgment & Enforcement': 'After judgment: collect what you won, challenge what you owe, and enforce or satisfy court orders.',
  'Probate, Guardianship & Estates': 'Probate filings, guardianships, and estate administration papers for families handling a loss.',
  'Debt, Consumer & Foreclosure': 'Debt defense, consumer disputes, and foreclosure responses that buy time and state your side clearly.',
  'Traffic & Municipal': 'Tickets, municipal court matters, and license-related requests handled without the guesswork.',
  'Appeals': 'Notices of appeal and the steps that move a case to a higher court before the deadline passes.',
  'Protection Orders': 'Protection and restraining order papers, prepared carefully for urgent situations.',
  'Administrative Review': 'Challenge agency decisions and request review of administrative actions.',
  'Forms & Companions': 'Standalone forms and add-ons that pair with any case type, including fee waivers and declarations.',
  'Wills & Estate': 'Last wills and estate basics: powers of attorney, health-care directives, and guardian nominations.',
  'Disability (SSA)': 'Social Security disability worksheets and appeal letters, with records requests and 60-day deadlines tracked.',
  'Business & Nonprofit': 'Form an LLC or nonprofit: articles, operating agreements, bylaws, and EIN and 501(c)(3) worksheets.',
  'Consumer Letters': 'Letters that get answers: debt validation, credit disputes, deposit demands, and hardship requests.',
  'Property & Vehicles': 'Deeds, leases, roommate agreements, and vehicle sale papers for property you own or transfer.',
  'Licensing Packets': 'Application packets for business, contractor, food, notary, and professional licenses — prepared, ready to submit.',
  'Intellectual Property': 'Copyright and patent preparation: assignments, licenses, takedowns, and provisional patent draft packages.',
};

export function categoryBlurb(category: string): string {
  return (
    BLURBS[category] ||
    `Documents in the ${category} category, prepared from a plain-English interview and delivered as ready-to-use PDFs.`
  );
}
