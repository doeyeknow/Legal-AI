import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 54;
const TEXT_W = PAGE_W - MARGIN * 2;
const INK = rgb(0.08, 0.08, 0.1);
const GRAY = rgb(0.35, 0.35, 0.38);
const LIGHT = rgb(0.93, 0.94, 0.96);

export interface HospitalReleaseInput {
  patientName: string;
  dateOfBirth: string;
  phone?: string;
  address?: string;
  providerName: string;
  providerHint?: string;
  recipientEmail: string;
  initials?: string;
  ssnLast4?: string;
  signaturePngDataUrl: string;
  signedDate: string;
  expires: string;
}

class FormWriter {
  doc!: PDFDocument;
  page!: PDFPage;
  y = PAGE_H - MARGIN;
  regular!: PDFFont;
  bold!: PDFFont;
  italic!: PDFFont;

  async init(doc: PDFDocument) {
    this.doc = doc;
    this.regular = await doc.embedFont(StandardFonts.Helvetica);
    this.bold = await doc.embedFont(StandardFonts.HelveticaBold);
    this.italic = await doc.embedFont(StandardFonts.HelveticaOblique);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
    this.page.drawText('Document preparation only — not a law firm and not legal advice.', {
      x: MARGIN,
      y: 34,
      size: 7.5,
      font: this.italic,
      color: GRAY,
    });
  }

  ensure(space: number) {
    if (this.y - space < MARGIN + 24) this.newPage();
  }

  wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > width && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  text(text: string, opts?: { size?: number; bold?: boolean; italic?: boolean; indent?: number; spaceAfter?: number; align?: 'left' | 'center' }) {
    const size = opts?.size ?? 10.5;
    const font = opts?.bold ? this.bold : opts?.italic ? this.italic : this.regular;
    const indent = opts?.indent ?? 0;
    for (const ln of this.wrap(text, font, size, TEXT_W - indent)) {
      this.ensure(size + 4);
      const x = opts?.align === 'center'
        ? (PAGE_W - font.widthOfTextAtSize(ln, size)) / 2
        : MARGIN + indent;
      this.page.drawText(ln, { x, y: this.y - size, size, font, color: INK });
      this.y -= size + 4;
    }
    this.y -= opts?.spaceAfter ?? 5;
  }

  heading(text: string) {
    this.ensure(24);
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - 16,
      width: TEXT_W,
      height: 18,
      color: LIGHT,
    });
    this.page.drawText(text.toUpperCase(), {
      x: MARGIN + 6,
      y: this.y - 12,
      size: 9.5,
      font: this.bold,
      color: INK,
    });
    this.y -= 24;
  }

  field(label: string, value: string, width = TEXT_W) {
    this.ensure(18);
    const labelText = `${label}: `;
    this.page.drawText(labelText, { x: MARGIN, y: this.y - 10, size: 9.5, font: this.bold, color: INK });
    const x = MARGIN + this.bold.widthOfTextAtSize(labelText, 9.5);
    const shown = value || '________________________________________';
    const lines = this.wrap(shown, this.regular, 9.5, Math.max(80, width - (x - MARGIN)));
    this.page.drawText(lines[0], { x, y: this.y - 10, size: 9.5, font: this.regular, color: INK });
    this.page.drawLine({
      start: { x, y: this.y - 12 },
      end: { x: MARGIN + width, y: this.y - 12 },
      thickness: 0.5,
      color: GRAY,
    });
    this.y -= 16;
    for (const extra of lines.slice(1)) {
      this.ensure(14);
      this.page.drawText(extra, { x: MARGIN, y: this.y - 10, size: 9.5, font: this.regular, color: INK });
      this.y -= 13;
    }
  }

  check(label: string, checked: boolean, x: number, width: number) {
    this.ensure(16);
    const boxY = this.y - 11;
    this.page.drawRectangle({
      x,
      y: boxY,
      width: 10,
      height: 10,
      borderColor: INK,
      borderWidth: 0.7,
    });
    if (checked) {
      this.page.drawText('X', { x: x + 1.8, y: boxY + 1.2, size: 9, font: this.bold, color: INK });
    }
    const lines = this.wrap(label, this.regular, 9.3, width - 16);
    this.page.drawText(lines[0], { x: x + 15, y: boxY + 1.5, size: 9.3, font: this.regular, color: INK });
    return lines.length;
  }

  checkGrid(items: string[]) {
    const colW = TEXT_W / 2;
    for (let i = 0; i < items.length; i += 2) {
      const leftLines = this.check(items[i], true, MARGIN, colW - 8);
      let rightLines = 0;
      if (items[i + 1]) {
        const savedY = this.y;
        rightLines = this.check(items[i + 1], true, MARGIN + colW, colW - 8);
        this.y = savedY;
      }
      this.y -= Math.max(leftLines, rightLines, 1) * 12 + 3;
    }
    this.y -= 3;
  }
}

async function drawSignature(w: FormWriter, doc: PDFDocument, dataUrl: string) {
  try {
    const b64 = dataUrl.split(',')[1];
    const bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
    const img = await doc.embedPng(bytes);
    const dims = img.scaleToFit(220, 48);
    w.ensure(dims.height + 8);
    w.page.drawImage(img, {
      x: MARGIN,
      y: w.y - dims.height,
      width: dims.width,
      height: dims.height,
    });
    w.y -= dims.height + 2;
  } catch {
    w.text('________________________________________', { spaceAfter: 2 });
  }
}

/**
 * Hospital-facing authorization modeled on common patient
 * authorization forms (including the University of Utah Health
 * form Adam pointed to): patient identifiers, disclosing
 * provider, record categories, delivery format, recipient,
 * purpose, expiration, revocation, redisclosure, and signature
 * verification blocks. It is generic — the named provider is the
 * hospital/clinic receiving the request.
 */
export async function generateHospitalReleasePdf(input: HospitalReleaseInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const w = new FormWriter();
  await w.init(doc);

  w.text('PATIENT AUTHORIZATION FOR DISCLOSURE OF PROTECTED HEALTH INFORMATION', {
    bold: true,
    align: 'center',
    size: 13,
    spaceAfter: 4,
  });
  w.text('Release of Information — please place the completed form in the patient medical record.', {
    align: 'center',
    size: 9.5,
    italic: true,
    spaceAfter: 10,
  });

  w.heading('Patient information');
  w.field('Patient name (please print)', input.patientName);
  w.field('Date of birth', input.dateOfBirth);
  w.field('Phone', input.phone || '');
  w.field('Patient email', input.recipientEmail);
  w.field('Medical record number (if known)', '');
  w.field('SSN last 4 digits (if required by provider)', input.ssnLast4 || '');
  w.field('Treatment date(s)', input.providerHint ? `As listed by patient: ${input.providerHint}` : 'All dates of treatment');
  w.field('Treatment location', input.providerName);

  w.heading('Provider authorized to disclose');
  w.text(`I authorize the following health care provider to DISCLOSE my health information: ${input.providerName}.`, {
    spaceAfter: 6,
  });

  w.heading('Information to be released');
  w.text('Release the records marked below for the treatment dates above. If a category is not in the record, no separate notice is required.', {
    size: 9.5,
    spaceAfter: 5,
  });
  w.checkGrid([
    'Complete medical history / full record',
    'Abstract or summary',
    'History and physical',
    'Discharge summary',
    'Clinic / office visit notes',
    'Consultation reports',
    'Operative reports',
    'Emergency department reports',
    'Radiology reports and images',
    'Laboratory and pathology results',
    'Immunizations',
    'Treatment plans and progress notes',
    'Mental health records, if in the chart',
    'Substance use records, if in the chart',
    'HIV/AIDS-related records, if in the chart',
    'Genetic testing records, if in the chart',
    'Billing records needed to identify dates of care',
    'Other records needed for the disability claim',
  ]);
  w.text(`Sensitive-record notice: based on the dates, provider, and information designated above, this disclosure may include information about mental health care, substance use treatment, HIV/AIDS, or genetic testing if those records are part of the chart and disclosure is permitted by law. Patient initials for the sensitive categories marked above: ${input.initials || '__________'}. If a separate consent is legally required for any category, please reply with the required form or instructions.`, {
    size: 9.3,
    spaceAfter: 6,
  });

  w.heading('Format and delivery');
  w.checkGrid([
    'Email reply to the recipient email below',
    'Secure electronic copy / portal download',
    'Paper copy if email is not accepted',
    'CD-ROM or thumb drive if required by provider',
  ]);
  w.text('Additional costs may apply for media formats or paper copies over 10 pages. The patient agrees to be financially responsible for a lawful copy charge and asks the provider to state any fee before copying if the fee is not waived.', {
    size: 9.3,
    spaceAfter: 6,
  });

  w.heading('Recipient information');
  w.text('I authorize the following person to RECEIVE my health information:', { spaceAfter: 4 });
  w.field('Recipient', `${input.patientName} (self)`);
  w.field('Recipient email', input.recipientEmail);
  w.field('Recipient phone', input.phone || '');
  w.field('Recipient mailing address', input.address || '');

  w.heading('Purpose, expiration, and revocation');
  w.text('Purpose of disclosure: evidence for my Social Security disability claim.', { spaceAfter: 4 });
  w.text(`Expiration: this authorization expires on ${input.expires}, one year from the date signed below, unless revoked earlier or a different date/event is written here: ________________________________________.`, {
    spaceAfter: 4,
  });
  w.text('One-time disclosure only: ______ patient initials (leave blank for the one-year authorization above).', {
    spaceAfter: 4,
  });
  w.text('I understand that I may revoke this authorization in writing at any time by sending a written revocation to the disclosing provider’s medical records department. Revocation is not effective to the extent action has been taken in reliance on this authorization.', {
    spaceAfter: 4,
  });
  w.text('I understand that information disclosed under this authorization may be redisclosed by the recipient and may no longer be protected by federal privacy rules. The provider will not condition treatment, payment, enrollment, or eligibility for benefits on whether I sign this authorization, except where the authorization is needed to carry out the purpose stated above.', {
    spaceAfter: 6,
  });

  w.heading('Signature');
  w.text('By signing below, I state that I am the patient named above or a person legally authorized to sign for the patient, and that this authorization is voluntary.', {
    size: 9.5,
    spaceAfter: 6,
  });
  await drawSignature(w, doc, input.signaturePngDataUrl);
  w.field('Signature of patient or authorized representative', input.patientName);
  w.field('Printed name', input.patientName);
  w.field('Patient initials', input.initials || '');
  w.field('Date signed', input.signedDate);
  w.field('Relationship / authority if not the patient', 'Self');

  w.heading('Signature verification (provider use)');
  w.text('Signature must be verified by provider staff or notarized when the provider requires verification. When complete, place this form in the patient’s medical record.', {
    size: 9.3,
    spaceAfter: 6,
  });
  w.field('Provider staff signature', '');
  w.field('Printed name / ID', '');
  w.field('Date verified', '');
  w.text('Notary Public: SUBSCRIBED AND SWORN before me this ______ day of ____________________, 20____.', {
    size: 9.3,
    spaceAfter: 4,
  });
  w.field('Notary signature', '');
  w.field('Residing in', '');
  w.field('My commission expires', '');

  doc.setTitle(`Patient Authorization for Disclosure of Protected Health Information — ${input.patientName}`);
  doc.setAuthor('quikform.org (document preparation)');
  return doc.save();
}
