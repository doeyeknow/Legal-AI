// SEO guide pages: one plain-English "how to" guide per
// document, written from the document's own catalog data
// (purpose, situations, companions, gotchas, pro-se note).
// No invented fees, deadlines, or court rules — steps stay
// generic and point back to the filing office.

import type { MotionDef } from './motions/types';

export function guidePath(m: MotionDef): string {
  return `/guides/${m.id}`;
}

export function guideTitle(m: MotionDef): string {
  const name = m.name.replace(/^Motion (for|to) /, '');
  if (m.docKind === 'will') return `How to write a ${name.toLowerCase()}`;
  if (m.docKind === 'ssa') return `How to prepare: ${m.name}`;
  if (m.docKind === 'business') return `How to prepare: ${m.name}`;
  if (m.docKind === 'licensing') return `How to apply: ${m.name}`;
  if (/^motion/i.test(m.name)) return `How to file a motion for ${name.toLowerCase()}`;
  return `How to prepare a ${name.toLowerCase()}`;
}

export function guideSteps(m: MotionDef): string[] {
  const base = [
    `Start the free interview and answer the questions about your situation — ${m.fields.length} questions for this document.`,
    'Review every answer on the review screen and fix anything that is wrong.',
    'Sign on screen, then download the finished PDF ($5, or included with membership).',
  ];
  if (!m.docKind) {
    return [
      ...base,
      'File the PDF with the court named in the caption and pay any filing fee the court requires — confirm the amount and accepted payment methods with the clerk.',
      'Serve a copy on the other party the way your court requires, and keep proof of service.',
      'Calendar any response deadline or hearing date the court gives you.',
    ];
  }
  if (m.docKind === 'ssa') {
    return [
      ...base,
      'Submit the document to Social Security the way your notice directs, and keep a copy with proof of the submission date.',
      'Watch the deadline on your notice — disability appeals generally allow 60 days from the notice date.',
    ];
  }
  if (m.docKind === 'business') {
    return [
      ...base,
      'File or record the document with the office your state requires (usually the Secretary of State or corporations division) and keep the accepted copy.',
      'Finish the remaining formation documents in your case file, then follow the launch steps there.',
    ];
  }
  if (m.docKind === 'licensing') {
    return [
      ...base,
      'Submit the packet to the licensing agency for your state or city and pay its fee — the agency, not this service, issues the license.',
    ];
  }
  if (m.docKind === 'will') {
    return [
      ...base,
      'Sign the document with the witnesses the signing instructions require, and store the signed original where your executor can find it.',
    ];
  }
  return [
    ...base,
    'Sign where the document asks, keep a copy, and send or file it the way the next-step instructions describe.',
  ];
}

export function guideFaqs(m: MotionDef): { q: string; a: string }[] {
  const faqs = [
    { q: `What does a ${m.name} do?`, a: m.purpose },
    {
      q: `How much does a ${m.name} cost on quikForm?`,
      a: 'The interview is free. The finished PDF with next-step instructions is $5, or included at no extra charge with a membership.',
    },
    {
      q: 'Is this legal advice?',
      a: 'No. quikForm prepares documents from your answers. It is not a law firm and does not review your case. For complicated situations, talk to a lawyer or your local legal aid office.',
    },
  ];
  if (m.proSe) faqs.splice(1, 0, { q: 'Can I do this myself?', a: m.proSe });
  return faqs;
}
