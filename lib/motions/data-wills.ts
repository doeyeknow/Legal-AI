import type { MotionDef } from './types';

// Wills & Estate (312). The will is not a court filing: the PDF
// renders as a last will and testament with a two-witness
// attestation and a self-proving affidavit (lib/pdf.ts), and the
// closing steps are signing/storage steps (lib/filing-steps.ts).
export const WILLS_MOTIONS: MotionDef[] = [
  {
    id: 'last-will-and-testament',
    num: 312,
    name: 'Last Will and Testament',
    category: 'Wills & Estate',
    docKind: 'will',
    purpose: 'States who receives your property when you die, names the executor who will carry out your wishes, and nominates guardians for minor children.',
    situations: [
      'I want to make a will so my property goes to the people I choose.',
      'I have kids and want to name who would raise them if something happens to me.',
      'I want to leave specific things to specific people and name someone to handle my estate.',
    ],
    keywords: ['will', 'last will', 'testament', 'estate plan', 'executor', 'guardian', 'bequest', 'inheritance', 'die', 'property after death'],
    fields: [
      { key: 'maritalStatus', label: 'What is your marital status?', type: 'select', options: ['Single', 'Married', 'Divorced', 'Widowed'], required: true },
      { key: 'spouseName', label: 'If you are married, what is your spouse\'s full legal name? If not married, type "none".' },
      { key: 'childrenNames', label: 'What is this child\'s full legal name and date of birth?', required: true },
      { key: 'executorName', label: 'Who do you name as executor (the person who will carry out this will)? Give their full legal name and city/state.', required: true },
      { key: 'alternateExecutor', label: 'If your executor cannot serve, who should serve instead? Full legal name and city/state, or type "none".' },
      { key: 'guardianNomination', label: 'Who do you nominate as guardian for your minor children if both parents cannot care for them? Full legal name and city/state. You may also name an alternate.' },
      { key: 'specificBequests', label: 'List any specific gifts: who gets what (for example, "my truck to my son John Smith"). One per line, or type "none".', type: 'textarea' },
      { key: 'residuaryBeneficiaries', label: 'Who receives everything else (the residue of your estate), and in what shares? For example: "50% to my wife Jane Smith, 50% to my daughter Ann Smith."', type: 'textarea', required: true },
      { key: 'residuaryAlternate', label: 'If a residuary beneficiary dies before you, who should receive that share instead? Or type "their descendants" or "the other beneficiaries".' },
      { key: 'funeralWishes', label: 'Any funeral, burial, or cremation wishes you want stated? Or type "none".', type: 'textarea' },
    ],
    prayer: 'I sign this will on the date shown below, in the presence of the witnesses whose signatures appear in the attestation that follows.',
    companions: ['Two disinterested witnesses present at signing', 'Notary for the self-proving affidavit (where your state allows it)'],
    proSe: 'Commonly done without a lawyer for straightforward estates. Blended families, special-needs beneficiaries, business ownership, and large estates are worth a lawyer\'s review.',
    gotchas: [
      'A will is only valid if it is signed correctly: sign in front of two witnesses who are present together, and have them sign the attestation.',
      'Do not handwrite changes on a signed will. In many states handwritten (holographic) wills and handwritten edits are invalid — make changes by signing a new will or a codicil with the same witness formalities.',
      'Beneficiary designations on accounts and insurance policies usually override the will for those assets — keep them consistent.',
      'Store the signed original where your executor can find it, and tell your executor where it is.',
    ],
    warning: 'This document prepares a will from your answers. It is not legal advice, and state law controls whether a will is validly signed. Follow the signing steps exactly.',
  },
];
