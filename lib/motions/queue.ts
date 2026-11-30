// Interview question-queue construction, split out of
// components/Interview.tsx so the queue rules live with the
// catalog types they depend on.

import { SHARED_FIELDS, type Answers, type MotionDef, type MotionField } from './types';
import { isCriminalAdversarial, statePartyName } from '../state-party';

/** The answers as the document generator should see them: for a
 *  criminal matter, an opposingParty that was never filled (the
 *  question is skipped) is derived from the state answer here as
 *  the final guarantee. */
export function withStateParty(m: MotionDef, a: Answers): Answers {
  if (isCriminalAdversarial(m) && !a.opposingParty && a.state) {
    const p = statePartyName(a.state);
    if (p) return { ...a, opposingParty: p };
  }
  return a;
}

/** Shared caption fields a non-court document (will, SSA
 *  disability, business formation) never asks: there is no case,
 *  no court, and no opposing party. Name, address, phone, email,
 *  ZIP and state still apply (the state drives the will's
 *  execution instructions and the business filing steps). */
const NON_COURT_SKIP = [
  'filerRole',
  'county',
  'courtName',
  'caseNumber',
  'opposingParty',
  'opposingAttorney',
];

/** Build a motion's question queue: shared fields (minus the
 *  seeded/skipped keys) + the motion's own fields. Matter types
 *  that never get the adversarial shared questions:
 *  - in-re matters (name change, probate, guardianship, adoption,
 *    record relief): there IS no opposing party — the caption's
 *    matter name comes from the motion's own answers (lib/pdf.ts
 *    inReMatter).
 *  - criminal / post-conviction matters: the other side is the
 *    State, auto-filled from the state answer (statePartyName),
 *    and there is no opposing attorney to name either.
 *  - non-court documents (will, SSA, business): no court caption
 *    fields at all.
 *  Everything else (protection orders, custody, civil) keeps both
 *  questions — there genuinely is a respondent/other party. */
export function buildQueue(m: MotionDef, skip: Set<string>): MotionField[] {
  const s = new Set(skip);
  if (m.captionStyle === 'in-re' || isCriminalAdversarial(m)) {
    s.add('opposingParty');
    s.add('opposingAttorney');
  }
  if (m.docKind) {
    for (const k of NON_COURT_SKIP) s.add(k);
  }
  const shared = SHARED_FIELDS.filter((f) => !s.has(f.key)).map((f) =>
    m.docKind === 'business' && f.key === 'state'
      ? { ...f, label: 'What state will the business or nonprofit be formed in?' }
      : f,
  );
  return [...shared, ...m.fields.filter((f) => !s.has(f.key))];
}
