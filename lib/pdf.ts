import { PDFDocument, StandardFonts, rgb, PDFPage, PDFFont } from 'pdf-lib';
import type { MotionDef, Answers } from './motions/types';
import { fill, DISCLAIMER } from './motions/types';
import { isCriminalAdversarial, statePartyName } from './state-party';
import { buildFilingInfo } from './filing-steps';

const INK = rgb(0.08, 0.08, 0.1);
const GRAY = rgb(0.35, 0.35, 0.38);
const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 72;
const TEXT_W = PAGE_W - MARGIN * 2;

class Writer {
  doc!: PDFDocument;
  page!: PDFPage;
  y = PAGE_H - MARGIN;
  regular!: PDFFont;
  bold!: PDFFont;
  italic!: PDFFont;
  filingSection = false;
  filingBanner = 'FILING INSTRUCTIONS - KEEP THESE PAGES. DO NOT FILE THEM WITH THE COURT.';

  async init(doc: PDFDocument) {
    this.doc = doc;
    this.regular = await doc.embedFont(StandardFonts.TimesRoman);
    this.bold = await doc.embedFont(StandardFonts.TimesRomanBold);
    this.italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
    this.page.drawText(DISCLAIMER, {
      x: MARGIN,
      y: 40,
      size: 8,
      font: this.italic,
      color: GRAY,
    });
    if (this.filingSection) {
      this.page.drawText(this.filingBanner, {
        x: MARGIN, y: this.y, size: 9, font: this.bold, color: GRAY,
      });
      this.y -= 20;
    }
  }

  ensure(space: number) {
    if (this.y - space < MARGIN + 30) this.newPage();
  }

  private wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > width && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  para(text: string, opts?: { size?: number; bold?: boolean; italic?: boolean; indent?: number; spaceAfter?: number; align?: 'left' | 'center' }) {
    const size = opts?.size ?? 12;
    const font = opts?.bold ? this.bold : opts?.italic ? this.italic : this.regular;
    const indent = opts?.indent ?? 0;
    const lines = this.wrap(text, font, size, TEXT_W - indent);
    for (const ln of lines) {
      this.ensure(size + 5);
      let x = MARGIN + indent;
      if (opts?.align === 'center') {
        x = (PAGE_W - font.widthOfTextAtSize(ln, size)) / 2;
      }
      this.page.drawText(ln, { x, y: this.y - size, size, font, color: INK });
      this.y -= size + 5;
    }
    this.y -= opts?.spaceAfter ?? 8;
  }

  heading(text: string) {
    this.ensure(30);
    this.y -= 6;
    this.para(text.toUpperCase(), { bold: true, size: 12, spaceAfter: 4 });
  }

  line() {
    this.ensure(14);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_W - MARGIN, y: this.y },
      thickness: 0.75,
      color: INK,
    });
    this.y -= 14;
  }

  gap(n = 10) {
    this.y -= n;
  }
}

function partyLine(a: Answers): {
  title: string; filer: string; opp: string;
  first: string; firstRole: string; second: string; secondRole: string;
} {
  const role = (a.filerRole || 'Plaintiff').toLowerCase();
  const isFam = role === 'petitioner' || role === 'respondent';
  const filerRoleLabel = a.filerRole || 'Plaintiff';
  const oppRoleLabel = isFam
    ? role === 'petitioner'
      ? 'Respondent'
      : 'Petitioner'
    : role === 'plaintiff'
      ? 'Defendant'
      : 'Plaintiff';
  const filerName = a.fullName || '__________';
  const oppName = a.opposingParty || '__________';
  // Captions are ordered by ROLE, not by who happens to be filing:
  // the plaintiff/petitioner side heads the caption. When the filer
  // is the defendant or respondent (a criminal defendant, a person
  // answering a case), the other side leads — e.g. "State of New
  // Mexico, Plaintiff, v. <filer>, Defendant."
  const filerLeads = role !== 'defendant' && role !== 'respondent';
  const first = filerLeads ? filerName : oppName;
  const firstRole = filerLeads ? filerRoleLabel : oppRoleLabel;
  const second = filerLeads ? oppName : filerName;
  const secondRole = filerLeads ? oppRoleLabel : filerRoleLabel;
  return {
    title: `${first}, ${firstRole}, v. ${second}, ${secondRole}`,
    filer: filerRoleLabel,
    opp: oppRoleLabel,
    first, firstRole, second, secondRole,
  };
}

/** The matter name for an in-re caption, sourced from what the
 *  filing is actually about (never a typed "other party"): the
 *  protected person (guardianships), dedicated name fields
 *  (adoption / minor name change), the decedent (estates), or the
 *  filer themselves (name change, emancipation, record relief). */
export function inReMatter(a: Answers): string {
  return (
    a.protectedPerson ||
    a.childCurrentName ||
    a.childName ||
    a.adopteeName ||
    (a.decedentName ? `Estate of ${a.decedentName}` : '') ||
    a.opposingParty ||
    a.fullName ||
    '__________'
  );
}

export interface PdfInput {
  motion: MotionDef;
  answers: Answers;
  signaturePngDataUrl?: string | null;
  feeWaiverAdded?: boolean;
  /** Confirmed court-mail facts for the case (lib/inbox.ts
   *  getCaseFacts — CONFIRMED facts only, ever). Rendered as an
   *  underlay beneath every fill() call: the filer's own answers
   *  always win, and anything unconfirmed is never in this bag. */
  caseFacts?: Answers;
  includeFilingInstructions?: boolean;
}

async function drawSignature(w: Writer, doc: PDFDocument, input: PdfInput, a: Answers) {
  if (input.signaturePngDataUrl) {
    try {
      const b64 = input.signaturePngDataUrl.split(',')[1];
      const bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
      const img = await doc.embedPng(bytes);
      const dims = img.scaleToFit(220, 55);
      w.ensure(dims.height + 10);
      w.page.drawImage(img, { x: MARGIN, y: w.y - dims.height, width: dims.width, height: dims.height });
      w.y -= dims.height + 2;
      return;
    } catch {
      // fall through to the blank line
    }
  }
  w.para('___________________________________', { spaceAfter: 2 });
}

function signatureBlock(w: Writer, a: Answers, today: string) {
  w.para(a.fullName || '', { spaceAfter: 0 });
  w.para(a.address || '', { spaceAfter: 0 });
  w.para(`${a.phone || ''}${a.email ? ' · ' + a.email : ''}`, { spaceAfter: 0 });
  w.para(`Date signed: ${today}`, { spaceAfter: 10 });
}

function filingPages(w: Writer, input: PdfInput, a: Answers) {
  if (!input.includeFilingInstructions) return;
  const info = buildFilingInfo(a.zip || '', a.state || '', a.county || '', input.motion, a);
  w.filingSection = true;
  if (input.motion.docKind) {
    w.filingBanner = 'INSTRUCTIONS - KEEP THESE PAGES. DO NOT SUBMIT THEM WITH YOUR DOCUMENT.';
  }
  w.newPage();
  w.heading(info.heading);
  if (info.approximate) w.para('The county was estimated from your ZIP code. Confirm it against your case paperwork before filing.');
  for (const [index, step] of info.steps.entries()) {
    w.para(`${index + 1}. ${step.text}`, { size: 11 });
    for (const link of step.links || []) {
      w.para(`${link.label}: ${link.url}`, { size: 9, indent: 10 });
    }
  }
}

/** Last will and testament: articles, testator signature, a
 *  two-witness attestation, and a self-proving affidavit with a
 *  notary block. No court caption and no certificate of service —
 *  a will is signed, not filed. */
async function generateWillPdf(input: PdfInput, a: Answers): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const w = new Writer();
  await w.init(doc);
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
  const name = a.fullName || '__________';
  const has = (v?: string) => Boolean(v && v.trim() && v.trim().toLowerCase() !== 'none');

  w.para('LAST WILL AND TESTAMENT', { bold: true, align: 'center', size: 14, spaceAfter: 2 });
  w.para(`of ${name}`, { align: 'center', size: 12, spaceAfter: 10 });
  w.para(
    `I, ${name}, a resident of the State of ${a.state || '__________'}, being of sound mind and memory, make this my Last Will and Testament. I revoke all wills and codicils I have made before this one.`
  );

  w.heading('Article I — Family');
  const marital = (a.maritalStatus || '').trim();
  if (marital.toLowerCase() === 'married' && has(a.spouseName)) {
    w.para(`I am married to ${a.spouseName!.trim()}.`);
  } else if (marital) {
    w.para(`My marital status is: ${marital.toLowerCase()}.`);
  }
  const children = (a.childrenNames || '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (children.length) {
    w.para(`My children are: ${children.join('; ')}. References in this will to "my children" include each of them and any child later born to or legally adopted by me.`);
  } else {
    w.para('I have no children at the time I sign this will. References in this will to "my children" include any child later born to or legally adopted by me.');
  }

  w.heading('Article II — Debts, Taxes, and Expenses');
  w.para('I direct my executor to pay my legally enforceable debts, the expenses of my last illness and funeral, and the costs of administering my estate, without court order where the law allows, except that secured debts on property passing under this will shall be paid as my executor determines is in the best interest of my estate.');

  w.heading('Article III — Specific Gifts');
  if (has(a.specificBequests)) {
    for (const line of a.specificBequests!.split('\n').map((s) => s.trim()).filter(Boolean)) {
      w.para(line.endsWith('.') ? line : `${line}.`);
    }
    w.para('If a beneficiary named in this Article does not survive me, that gift lapses and becomes part of the residue of my estate, unless the gift itself states otherwise.');
  } else {
    w.para('I make no specific gifts of particular items. Everything I own passes under Article IV.');
  }

  w.heading('Article IV — Residue of My Estate');
  w.para(`I give the residue of my estate — everything I own that is not disposed of above — as follows: ${has(a.residuaryBeneficiaries) ? a.residuaryBeneficiaries!.trim() : '__________'}`);
  if (has(a.residuaryAlternate)) {
    w.para(`If a residuary beneficiary does not survive me, that share passes as follows: ${a.residuaryAlternate!.trim()}`);
  }
  w.para('If a beneficiary is a minor or is incapacitated when a share becomes distributable, my executor may hold, manage, or distribute that share for the beneficiary\'s benefit as the law of my state allows.');

  w.heading('Article V — Executor');
  w.para(`I nominate ${has(a.executorName) ? a.executorName!.trim() : '__________'} as executor of this will.`);
  if (has(a.alternateExecutor)) {
    w.para(`If that executor cannot or does not serve, I nominate ${a.alternateExecutor!.trim()} as alternate executor.`);
  }
  w.para('My executor may sell, lease, or otherwise manage estate property, settle claims, and distribute the estate, with all powers allowed by the law of my state. I ask that bond be waived or set at the lowest amount the court allows, where my state permits a will to do so.');

  if (children.length && has(a.guardianNomination)) {
    w.heading('Article VI — Guardians for Minor Children');
    w.para(`If at my death I have minor children and no surviving parent is able to care for them, I nominate ${a.guardianNomination!.trim()} as guardian of the person and estate of my minor children.`);
  }

  if (has(a.funeralWishes)) {
    w.heading('Funeral and Burial Wishes');
    w.para(a.funeralWishes!.trim());
  }

  w.heading('General Provisions');
  w.para('If any provision of this will is held invalid, the remaining provisions continue in full effect. Headings are for convenience only. This will is governed by the law of my state of residence at my death.');

  w.gap(6);
  w.para(`Signed on ${today}.`, { spaceAfter: 14 });
  await drawSignature(w, doc, input, a);
  w.para(`${name}, Testator`, { spaceAfter: 10 });

  w.heading('Attestation of Witnesses');
  w.para(
    `Each undersigned witness states: ${name} signed this instrument as a last will and testament in our presence, declared it to be ${'his or her'} will, and asked us to act as witnesses. We were both present at the same time, and we now sign as witnesses in the presence of the testator and of each other.`
  );
  for (const n of [1, 2]) {
    w.gap(10);
    w.para('___________________________________', { spaceAfter: 2 });
    w.para(`Witness ${n} signature`, { size: 11, spaceAfter: 0 });
    w.para('Printed name: ________________________   Address: ________________________', { size: 11, spaceAfter: 0 });
    w.para('Date: ________________________', { size: 11, spaceAfter: 6 });
  }

  w.heading('Self-Proving Affidavit');
  w.para(
    `State of ${a.state || '__________'}. Before me, the undersigned authority, on this day personally appeared ${name}, the testator, and the two witnesses whose names are signed above, all known to me or proved to me on the basis of satisfactory evidence. The testator declared that this instrument is the testator's last will and testament, that the testator signed it willingly and as a free and voluntary act, and that the testator is eighteen years of age or older, of sound mind, and under no constraint or undue influence. Each witness stated that the testator signed the will in the witness's presence, that the witness signed as witness at the testator's request and in the testator's presence, and that the witness is eighteen years of age or older and competent to testify.`
  );
  w.gap(10);
  w.para('___________________________________', { spaceAfter: 2 });
  w.para(`${name}, Testator`, { size: 11, spaceAfter: 8 });
  for (const n of [1, 2]) {
    w.para('___________________________________', { spaceAfter: 2 });
    w.para(`Witness ${n}`, { size: 11, spaceAfter: 8 });
  }
  w.para('Sworn to and subscribed before me on ________________________, by the testator and witnesses named above.', { spaceAfter: 14 });
  w.para('___________________________________', { spaceAfter: 2 });
  w.para('Notary Public', { size: 11, spaceAfter: 0 });
  w.para('[SEAL]', { size: 11, spaceAfter: 10 });

  filingPages(w, input, a);
  doc.setTitle(`Last Will and Testament — ${name}`);
  doc.setAuthor('quikform.org (document preparation)');
  return doc.save();
}

/** Non-court documents (SSA worksheets/letters, business
 *  formation): title, declarative body from the document's
 *  bodyTemplate or field statements, closing section, and a
 *  plain signature block — no caption, no certificate of
 *  service, no "appearing pro se". */
async function generatePlainPdf(input: PdfInput, a: Answers): Promise<Uint8Array> {
  const { motion } = input;
  const facts = input.caseFacts || {};
  const doc = await PDFDocument.create();
  const w = new Writer();
  await w.init(doc);
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  if (motion.docKind === 'letter') {
    w.para(a.fullName || '', { spaceAfter: 0 });
    w.para(a.address || '', { spaceAfter: 0 });
    w.para(`${a.phone || ''}${a.email ? ' · ' + a.email : ''}`, { spaceAfter: 0 });
    w.para(today, { spaceAfter: 10 });
    if (a.recipientName) w.para(a.recipientName, { spaceAfter: 0 });
    if (a.recipientAddress) w.para(a.recipientAddress, { spaceAfter: 10 });
    w.para(`Re: ${a.subjectLine || motion.name}`, { bold: true, spaceAfter: 8 });
  } else if (motion.docKind === 'ssa' && motion.id !== 'ssa-application-worksheet') {
    w.para(a.fullName || '', { spaceAfter: 0 });
    w.para(a.address || '', { spaceAfter: 0 });
    w.para(`${a.phone || ''}${a.email ? ' · ' + a.email : ''}`, { spaceAfter: 0 });
    w.para(today, { spaceAfter: 10 });
    w.para('Social Security Administration', { spaceAfter: 0 });
    w.para('Office of Disability Adjudication and Review / Local Social Security Office', { spaceAfter: 10 });
    w.para(`Re: ${motion.name} — ${a.fullName || ''}`, { bold: true, spaceAfter: 8 });
  } else {
    w.para(motion.name.toUpperCase(), { bold: true, align: 'center', size: 13, spaceAfter: 4 });
    w.para(`Prepared for ${a.fullName || ''} · ${today}`, { align: 'center', size: 11, spaceAfter: 10 });
  }

  w.heading(motion.bodyHeading || 'Details');
  if (motion.bodyTemplate && motion.bodyTemplate.length) {
    for (const p of motion.bodyTemplate) w.para(fill(p, { ...facts, ...a }));
  } else {
    let n = 1;
    for (const f of motion.fields) {
      const v = a[f.key];
      if (!v || !v.trim()) continue;
      const text = f.statement
        ? fill(f.statement, { ...facts, ...a, value: v.trim() })
        : v.trim();
      w.para(`${n}. ${text}`);
      n++;
    }
  }

  w.heading(motion.prayerHeading || 'Next Steps');
  w.para(fill(motion.prayer, { ...facts, ...a }));

  w.gap(6);
  await drawSignature(w, doc, input, a);
  signatureBlock(w, a, today);

  if (motion.docKind === 'agreement') {
    w.gap(8);
    w.para('___________________________________', { spaceAfter: 2 });
    w.para(`${a.counterpartyName || 'Other party'} — signature`, { size: 11, spaceAfter: 0 });
    w.para('Printed name / title: ________________________   Date: ________________________', { size: 11, spaceAfter: 6 });
  }

  if (motion.docKind === 'deed' || (motion.docKind === 'estate' && motion.id !== 'hipaa-authorization')) {
    w.heading('Witnesses');
    for (const n of [1, 2]) {
      w.gap(10);
      w.para('___________________________________', { spaceAfter: 2 });
      w.para(`Witness ${n} signature`, { size: 11, spaceAfter: 0 });
      w.para('Printed name: ________________________   Address: ________________________', { size: 11, spaceAfter: 0 });
      w.para('Date: ________________________', { size: 11, spaceAfter: 6 });
    }
    w.heading('Notary Acknowledgment');
    w.para(`State of ${a.state || '__________'}. This instrument was acknowledged before me on ________________________, by ${a.fullName || '__________'}, who is personally known to me or proved to me on the basis of satisfactory evidence.`);
    w.gap(12);
    w.para('___________________________________', { spaceAfter: 2 });
    w.para('Notary Public', { size: 11, spaceAfter: 0 });
    w.para('[SEAL]', { size: 11, spaceAfter: 10 });
  }

  filingPages(w, input, a);
  doc.setTitle(`${motion.name} — ${a.fullName || ''}`);
  doc.setAuthor('quikform.org (document preparation)');
  return doc.save();
}

export async function generateMotionPdf(input: PdfInput): Promise<Uint8Array> {
  const { motion } = input;
  // Criminal matters: the other side is the State, derived from
  // the state answer here in the generator itself, so EVERY
  // generation path (interview, checkout return, dashboard
  // re-download) captions it correctly even when the stored
  // answers never carried an opposingParty (the interview never
  // asks for one in a criminal case).
  const a: Answers =
    isCriminalAdversarial(motion) && !(input.answers.opposingParty || '').trim() && input.answers.state
      ? { ...input.answers, opposingParty: statePartyName(input.answers.state) }
      : input.answers;
  if (motion.docKind === 'will') return generateWillPdf(input, a);
  if (motion.docKind) return generatePlainPdf(input, a);
  const facts = input.caseFacts || {};
  const doc = await PDFDocument.create();
  const w = new Writer();
  await w.init(doc);
  const roles = partyLine(a);
  const today = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  // ---------- Caption ----------
  w.para(`IN THE ${a.courtName && a.courtName.toLowerCase() !== 'not sure' ? a.courtName.toUpperCase() : `DISTRICT COURT OF ${(a.county || '__________').toUpperCase()} COUNTY`}`, { bold: true, align: 'center', spaceAfter: 2 });
  w.para(`${(a.state || '').toUpperCase()}`, { bold: true, align: 'center', spaceAfter: 10 });
  w.gap(4);
  if (motion.captionStyle === 'in-re') {
    // Non-adversarial matters (probate, guardianship, name change):
    // the caption names the matter itself, sourced from the
    // motion's own answers — see inReMatter.
    w.para(`IN RE: ${inReMatter(a).toUpperCase()}`, { bold: true, align: 'center', spaceAfter: 6 });
  } else {
    w.para(`${roles.first},`, { spaceAfter: 0 });
    w.para(`${roles.firstRole},`, { indent: 36, spaceAfter: 6 });
    w.para('v.', { indent: 36, spaceAfter: 6 });
    w.para(`${roles.second},`, { spaceAfter: 0 });
    w.para(`${roles.secondRole}.`, { indent: 36, spaceAfter: 4 });
  }
  w.para(`Case No.: ${a.caseNumber && a.caseNumber.toLowerCase() !== 'none' ? a.caseNumber : '__________________'}`, { align: 'center', spaceAfter: 2 });
  w.line();

  // ---------- Title ----------
  w.para(motion.name.toUpperCase(), { bold: true, align: 'center', size: 13, spaceAfter: 4 });
  if (input.feeWaiverAdded) {
    w.para('(with Request to Waive Filing Fees attached)', { italic: true, align: 'center', size: 11 });
  }
  w.gap(4);

  // ---------- Introduction ----------
  w.heading('Introduction');
  w.para(
    `${a.fullName || 'The undersigned'}, appearing pro se (self-represented), respectfully submits this ${motion.name}. ${motion.purpose}`
  );

  // ---------- Statement of facts / body ----------
  w.heading(motion.bodyHeading || 'Statement of Facts and Grounds');
  if (motion.bodyTemplate && motion.bodyTemplate.length) {
    for (const p of motion.bodyTemplate) w.para(fill(p, { ...facts, ...a }));
  } else {
    // No prose template: the grounds are composed from each field's
    // declarative `statement` template (or, failing that, the answer
    // standing alone as the assertion). The interview question
    // (f.label) is NEVER printed — the document states facts; it
    // does not show the questions that gathered them.
    let n = 1;
    for (const f of motion.fields) {
      const v = a[f.key];
      if (!v || !v.trim()) continue;
      const text = f.statement
        ? fill(f.statement, { ...facts, ...a, value: v.trim() })
        : v.trim();
      w.para(`${n}. ${text}`);
      n++;
    }
    w.para(
      'The grounds for this motion are as stated above. The undersigned asks the Court to consider the facts stated here together with any supporting documents attached to this filing.'
    );
  }
  if (motion.warning) {
    w.para(`Note acknowledged by the filer at the time of preparation: ${motion.warning}`, { italic: true, size: 11 });
  }

  // ---------- Prayer ----------
  w.heading(motion.prayerHeading || 'Prayer for Relief');
  w.para(fill(motion.prayer, { ...facts, ...a }));

  w.gap(6);
  w.para('Respectfully submitted,', { spaceAfter: 14 });

  // ---------- Signature block ----------
  if (input.signaturePngDataUrl) {
    try {
      const b64 = input.signaturePngDataUrl.split(',')[1];
      const bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
      const img = await doc.embedPng(bytes);
      const dims = img.scaleToFit(220, 55);
      w.ensure(dims.height + 10);
      w.page.drawImage(img, { x: MARGIN, y: w.y - dims.height, width: dims.width, height: dims.height });
      w.y -= dims.height + 2;
    } catch {
      w.para('/s/ ' + (a.fullName || ''), { spaceAfter: 2 });
    }
  } else {
    w.para('___________________________________', { spaceAfter: 2 });
  }
  w.para(a.fullName || '', { spaceAfter: 0 });
  w.para('Appearing pro se', { italic: true, size: 11, spaceAfter: 0 });
  w.para(a.address || '', { spaceAfter: 0 });
  w.para(`${a.phone || ''}${a.email ? ' · ' + a.email : ''}`, { spaceAfter: 0 });
  w.para(`Date signed: ${today}`, { spaceAfter: 10 });

  // ---------- Verification (affidavit-bearing motions + fee waiver) ----------
  if (motion.needsAffidavit || input.feeWaiverAdded) {
    w.heading('Verification');
    w.para(
      `I, ${a.fullName || 'the undersigned'}, declare under penalty of perjury under the laws of the State of ${a.state || '__________'} that the facts stated in this document are true and correct to the best of my knowledge and belief.`
    );
    w.para(`Signed on ${today}.`, { spaceAfter: 12 });
    w.para('___________________________________', { spaceAfter: 2 });
    w.para(`${a.fullName || ''}, appearing pro se`, { spaceAfter: 10 });
  }

  // ---------- Certificate of conference ----------
  if (motion.needsConferenceCert) {
    w.heading('Certificate of Conference');
    w.para(
      `I certify that before filing this motion I conferred, or made good-faith attempts to confer, with ${a.opposingParty || 'the opposing party'}${a.opposingAttorney && a.opposingAttorney.toLowerCase() !== 'none' ? ` through counsel, ${a.opposingAttorney}` : ''} in an effort to resolve the matters raised in this motion without court action, as described in the motion.`
    );
    w.para(`Signed on ${today} by ${a.fullName || 'the undersigned'}.`, { spaceAfter: 10 });
  }

  // ---------- Certificate of service ----------
  w.heading('Certificate of Service');
  w.para(
    `I certify that on ${today} I served a true copy of this ${motion.name} on ${a.opposingAttorney && a.opposingAttorney.toLowerCase() !== 'none' ? a.opposingAttorney + ', attorney for ' : ''}${a.opposingParty || 'the opposing party'} by mail, email/e-service, or hand delivery, as permitted by the rules of this Court.`
  );
  w.para('___________________________________', { spaceAfter: 2 });
  w.para(`${a.fullName || ''}, appearing pro se`, { spaceAfter: 10 });

  // ---------- Proposed order ----------
  if (motion.needsProposedOrder) {
    w.newPage();
    w.para('PROPOSED ORDER', { bold: true, align: 'center', size: 13, spaceAfter: 4 });
    w.para(
      motion.captionStyle === 'in-re' ? `In re: ${inReMatter(a)}` : roles.title,
      { align: 'center', size: 11, spaceAfter: 2 }
    );
    w.para(`Case No.: ${a.caseNumber && a.caseNumber.toLowerCase() !== 'none' ? a.caseNumber : '__________________'}`, { align: 'center', size: 11 });
    w.gap(8);
    w.para(
      `On this day the Court considered the ${motion.name} filed by ${a.fullName || 'the movant'}. Having considered the motion and any response, the Court finds that the motion should be:`
    );
    w.gap(8);
    w.para('[ ]  GRANTED     [ ]  DENIED     [ ]  GRANTED IN PART as follows:', { spaceAfter: 16 });
    for (let i = 0; i < 5; i++) w.para('____________________________________________________________________', { spaceAfter: 12 });
    w.para('IT IS HEREBY ORDERED accordingly.', { spaceAfter: 24 });
    w.para('___________________________________', { spaceAfter: 2 });
    w.para('Judge', { spaceAfter: 0 });
    w.para(`Date: __________________`, { spaceAfter: 10 });
    if (motion.id === 'fee-waiver') {
      w.para('(Self-help fee-waiver packets instruct filers to leave this order blank for the judge. It is intentionally unfilled.)', { italic: true, size: 11 });
    }
  }

  // ---------- IFP add-on ----------
  if (input.feeWaiverAdded) {
    w.newPage();
    w.para('REQUEST TO WAIVE FILING FEES (IN FORMA PAUPERIS)', { bold: true, align: 'center', size: 12 });
    w.gap(4);
    w.para(
      `${a.fullName || 'The undersigned'} asks the Court to waive the filing fees and costs in this case because I cannot afford them. Household: ${a.ifpHousehold || '__________'}. Monthly income: ${a.ifpIncome || '__________'}. Means-tested benefits received: ${a.ifpBenefits || '__________'}. Essential monthly expenses: ${a.ifpExpenses || '__________'}. Cash and bank balances: ${a.ifpAssets || '__________'}. I declare under penalty of perjury that the foregoing is true and correct.`
    );
    w.gap(10);
    w.para(`Signed on ${today}.`, { spaceAfter: 12 });
    w.para('___________________________________', { spaceAfter: 2 });
    w.para(`${a.fullName || ''}, appearing pro se`, { spaceAfter: 10 });
  }

  filingPages(w, input, a);
  doc.setTitle(`${motion.name} — ${a.fullName || 'pro se'}`);
  doc.setAuthor('quikform.org (document preparation)');
  return doc.save();
}
