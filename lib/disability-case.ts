// Disability (SSA) case files. Client-safe: shared by the case
// view and the records-request route. A disability case is not a
// court case — its file shows SSA steps and medical-records
// requests, never court features.

import { buildFilingInfo, type FilingStep } from './filing-steps';
import { getMotion } from './motions/match';
import type { Answers } from './motions/types';

export const SSA_DOCUMENT_IDS = [
  'ssa-application-worksheet',
  'ssa-reconsideration-letter',
  'ssa-alj-hearing-letter',
  'ssa-appeals-council-letter',
];

export interface RecordsProvider {
  name: string;
  /** Listed by the applicant, or '' when the case file
   *  still has to find it. */
  email: string;
  /** The full listed line (city, dates, condition) —
   *  search context for finding the email. */
  hint?: string;
}

const EMAIL_RE = /[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+/;

/** Parse the records-request provider list: one provider
 *  per line. An email on the line is used as listed;
 *  lines without one still count — the case file finds
 *  the provider or hospital records email for them.
 *  Duplicates collapse. */
export function parseRecordsProviders(text: string | undefined): RecordsProvider[] {
  const out: RecordsProvider[] = [];
  const seen = new Set<string>();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(EMAIL_RE);
    const email = m ? m[0].toLowerCase() : '';
    let name = (m ? line.replace(m[0], '') : line)
      .replace(/[\s—–\-:,;]+$/g, '')
      .replace(/^[\s—–\-:,;]+/g, '')
      .trim();
    if (!name && email) name = email.split('@')[1] || email;
    if (!name) continue;
    const key = email || name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, email, hint: line });
    if (out.length >= 20) break;
  }
  return out;
}

/** Providers named in the medical-sources answer (name,
 *  city, dates, condition per line) are records sources
 *  too: the first segment names the provider and the
 *  whole line is the search hint. */
export function parseMedicalSources(text: string | undefined): RecordsProvider[] {
  const out: RecordsProvider[] = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(EMAIL_RE);
    const name = line.split(/[,;—–-]/)[0].trim();
    if (!name) continue;
    out.push({ name, email: m ? m[0].toLowerCase() : '', hint: line });
    if (out.length >= 20) break;
  }
  return out;
}

function mergeProviders(lists: RecordsProvider[][]): RecordsProvider[] {
  const out: RecordsProvider[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const p of list) {
      const key = p.email || p.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
      if (out.length >= 20) return out;
    }
  }
  return out;
}

export interface DisabilityCaseInfo {
  completedIds: string[];
  latestMotionId: string;
  latestAnswers: Answers;
  providers: RecordsProvider[];
}

interface DocLike {
  motionId: string;
  answers?: Answers;
  createdAt?: string;
}

/** A case is a disability case when any saved document is an SSA
 *  document. The latest SSA document (by list order, newest
 *  first in the case detail) carries the current stage and the
 *  provider list. */
export function disabilityFromDocuments(documents: DocLike[]): DisabilityCaseInfo | null {
  const ssaDocs = documents.filter((d) => SSA_DOCUMENT_IDS.includes(d.motionId));
  if (!ssaDocs.length) return null;
  const completedIds = SSA_DOCUMENT_IDS.filter((id) =>
    ssaDocs.some((d) => d.motionId === id),
  );
  const latest = ssaDocs[0];
  const latestAnswers = latest.answers || {};
  // Providers may be listed on an earlier SSA document when the
  // latest appeal letter left the field blank.
  let providers = mergeProviders([
    parseRecordsProviders(latestAnswers.medicalProviderEmails),
    parseMedicalSources(latestAnswers.medicalSources),
  ]);
  if (!providers.length) {
    for (const d of ssaDocs.slice(1)) {
      providers = mergeProviders([
        parseRecordsProviders(d.answers?.medicalProviderEmails),
        parseMedicalSources(d.answers?.medicalSources),
      ]);
      if (providers.length) break;
    }
  }
  return { completedIds, latestMotionId: latest.motionId, latestAnswers, providers };
}

/** The disability case steps: records first, then the SSA
 *  submission steps for the current stage (with the computed
 *  appeal deadline), then keeping the file current. */
export function disabilitySteps(info: DisabilityCaseInfo): FilingStep[] {
  const steps: FilingStep[] = [];
  if (info.providers.length) {
    steps.push({
      text: `Request your medical records from the ${info.providers.length} provider${info.providers.length === 1 ? '' : 's'} you listed, using the records-request panel in this case file. Replies come back to your platform inbox address. A provider may require its own authorization form or a copy fee — if it replies asking for either, follow its instructions and keep the reply with this case.`,
    });
  } else {
    steps.push({
      text: 'Gather your medical records. SSA decides mostly on medical evidence: office notes, test results, imaging, and hospital records from every treating source. List each treating hospital, clinic, or doctor in a new disability document and this case file will look for each provider or hospital records email to request records.',
    });
  }
  const motion = getMotion(info.latestMotionId);
  if (motion) {
    const info2 = buildFilingInfo('', info.latestAnswers.state || '', '', motion, info.latestAnswers);
    steps.push(...info2.steps);
  }
  steps.push({
    text: 'Keep treating your conditions and keep every appointment. Gaps in treatment are used as evidence that conditions are not severe. Add new treatment, tests, or hospital visits to your next disability document so the file stays current.',
  });
  return steps;
}
