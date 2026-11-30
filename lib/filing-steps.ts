import type { MotionDef } from './motions/types';
import { resolveZip, NM_BY_COUNTY, STATE_FALLBACKS } from './courts';

export interface FilingStep {
  text: string;
  links?: { label: string; url: string }[];
}

export interface FilingInfo {
  zip: string;
  heading: string;
  countyName: string | null;
  approximate: boolean;
  steps: FilingStep[];
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/** SSA appeal deadline: 60 days after receipt of the notice, and
 *  SSA presumes receipt 5 days after the notice date. Returns the
 *  computed last day to appeal, or null without a usable date. */
function ssaDeadline(noticeDate: string | undefined): string | null {
  if (!noticeDate) return null;
  const d = new Date(`${noticeDate.trim()}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + 65);
  return fmtDate(d);
}

function willSteps(stateAnswer: string): FilingInfo {
  const st = stateAnswer.trim();
  return {
    zip: '',
    heading: 'How to sign and store your will',
    countyName: null,
    approximate: false,
    steps: [
      { text: 'Print the will on plain paper. Do not sign it yet, and do not write anything on the printed pages.' },
      { text: 'Gather two witnesses who are 18 or older and who do not receive anything under the will (disinterested witnesses). Everyone — you and both witnesses — must be together in the same room.' },
      { text: 'Say out loud that this is your will and that you want the witnesses to watch you sign it. Sign on the testator line, then have each witness sign the attestation and print their name and address.' },
      { text: 'Sign the self-proving affidavit in front of a notary (a bank or UPS store usually has one). Most states accept self-proving affidavits, which lets the court accept the will later without tracking down the witnesses. If your state does not use them, the witnessed signing above is what matters.' },
      { text: 'Do not handwrite changes on the signed will. Handwritten (holographic) wills and handwritten edits are invalid in many states. To change anything, sign a new will or a codicil using the same witness steps.' },
      { text: 'Store the signed original in a fireproof place your executor can reach, and tell your executor where it is. A will locked in a safe deposit box no one can open does no good. Keep a copy marked "copy" with your other papers.' },
      { text: `State law controls will signing${st ? ` — confirm ${st}'s requirements` : ''} if anything about your situation is unusual (a prior marriage, property in another state, a beneficiary with special needs). Review the will after marriages, divorces, births, deaths, or major property changes, and keep beneficiary designations on accounts and insurance consistent with it.` },
    ],
  };
}

function ssaSteps(motion: MotionDef, answers?: Record<string, string>): FilingInfo {
  const deadline = ssaDeadline(answers?.denialDate);
  const deadlineStep: FilingStep = {
    text: deadline
      ? `DEADLINE: based on the notice date you entered, your appeal is due by ${deadline} (60 days after SSA presumes you received the notice, 5 days after its date). File before that date even if you are still gathering evidence.`
      : 'DEADLINE: appeals are generally due 60 days after you receive the denial notice (SSA presumes receipt 5 days after the notice date). File on time even if you are still gathering evidence.',
  };
  const formsLink = { label: 'SSA forms', url: 'https://www.ssa.gov/forms/' };
  const disabilityLink = { label: 'SSA disability benefits', url: 'https://www.ssa.gov/disability' };
  switch (motion.id) {
    case 'ssa-application-worksheet':
      return {
        zip: '', heading: 'How to apply for disability', countyName: null, approximate: false,
        steps: [
          { text: 'Apply online at ssa.gov, by phone at 1-800-772-1213, or in person at your local Social Security office. Use this worksheet to answer the application questions completely.', links: [disabilityLink] },
          { text: 'List every treating doctor, clinic, and hospital with dates. SSA decides mostly on medical records, and missing sources are the most common reason for denial.' },
          { text: 'Complete the Adult Disability Report and the Function Report SSA sends you. Describe a typical day honestly, including what you cannot do.' },
          { text: 'Keep treating your conditions and keep every appointment while the claim is pending. Send SSA new records as they are created.' },
          { text: 'If you are denied, do not start over — appeal. The appeal deadline is generally 60 days from the denial notice, and appeals preserve your original application date.' },
        ],
      };
    case 'ssa-reconsideration-letter':
      return {
        zip: '', heading: 'How to file your reconsideration appeal', countyName: null, approximate: false,
        steps: [
          deadlineStep,
          { text: 'File the appeal online at ssa.gov, or mail/deliver SSA-561 (Request for Reconsideration), SSA-3441 (Disability Report — Appeal), and SSA-827 (Authorization to Disclose Information) with this letter to your local Social Security office.', links: [formsLink, disabilityLink] },
          { text: 'Attach copies of new medical evidence. Keep copies of everything you send, and note the date you sent it.' },
          { text: 'Keep treating and send new records to SSA as they are created. Reconsideration is decided on the paper record — there is no hearing at this step.' },
          { text: 'If reconsideration is denied, the next step is a hearing before an Administrative Law Judge, again within 60 days of that denial.' },
        ],
      };
    case 'ssa-alj-hearing-letter':
      return {
        zip: '', heading: 'How to request your hearing', countyName: null, approximate: false,
        steps: [
          deadlineStep,
          { text: 'File HA-501 (Request for Hearing by Administrative Law Judge) with SSA-3441 and SSA-827, online at ssa.gov or at your local Social Security office, with this letter.', links: [formsLink, disabilityLink] },
          { text: 'Submit medical evidence as you get it. Evidence generally must be in no later than 5 business days before the hearing.' },
          { text: 'Consider a disability lawyer or advocate for the hearing. Fees are regulated by SSA and are usually paid only from back benefits if you win.' },
          { text: 'Keep treating your conditions while you wait, and tell SSA if your address or phone number changes so the hearing notice reaches you.' },
        ],
      };
    case 'ssa-appeals-council-letter':
      return {
        zip: '', heading: 'How to request Appeals Council review', countyName: null, approximate: false,
        steps: [
          deadlineStep,
          { text: 'File HA-520 (Request for Review of Hearing Decision) with this letter, online at ssa.gov or at your local Social Security office, and include a copy of the judge\'s decision.', links: [formsLink, disabilityLink] },
          { text: 'The Appeals Council reviews the record that was before the judge. New evidence counts only if it is new, material, and about the period on or before the judge\'s decision.' },
          { text: 'If the Appeals Council denies review or denies the claim, the next step is a federal court lawsuit, generally within 60 days. That step usually requires a lawyer.' },
        ],
      };
    default:
      return { zip: '', heading: 'How to submit to Social Security', countyName: null, approximate: false, steps: [deadlineStep, { text: 'Submit through ssa.gov or your local Social Security office, and keep copies of everything.', links: [disabilityLink] }] };
  }
}

function businessSteps(motion: MotionDef, stateAnswer: string): FilingInfo {
  const st = stateAnswer.trim();
  const agency = st
    ? `the ${st} Secretary of State (or the corporations division that handles business filings in ${st})`
    : 'your Secretary of State (or the corporations division that handles business filings in your state)';
  const sba = { label: 'SBA: register your business', url: 'https://www.sba.gov/business-guide/launch-your-business/register-your-business' };
  const ein = { label: 'IRS: apply for an EIN online', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/apply-for-an-employer-identification-number-ein-online' };
  const exempt = { label: 'IRS: applying for tax-exempt status', url: 'https://www.irs.gov/charities-non-profits/applying-for-tax-exempt-status' };
  switch (motion.id) {
    case 'llc-articles-of-organization':
      return {
        zip: '', heading: 'How to form your LLC', countyName: null, approximate: false,
        steps: [
          { text: `Check that the LLC name is available${st ? ` in ${st}` : ''} on ${agency}'s business search, then file the Articles of Organization with ${agency} (online in most states) and pay the state filing fee. Some states require their own form — use this document to prepare the information.`, links: [sba] },
          { text: `The LLC exists when ${st || 'the state'} accepts the filing. Keep the accepted/stamped copy with your records.` },
          { text: 'Adopt an Operating Agreement (even for a single member), then apply for an EIN at irs.gov — it is free; never pay a third-party site for one.', links: [ein] },
          { text: `Open a separate business bank account, and check ${st ? `${st} and local` : 'state and local'} business-license requirements for your activity.` },
          { text: `Calendar the ${st ? `${st} ` : 'state '}annual report and any franchise tax. Missing them can dissolve the LLC.` },
        ],
      };
    case 'llc-operating-agreement':
      return {
        zip: '', heading: 'How to put your operating agreement in place', countyName: null, approximate: false,
        steps: [
          { text: 'Have every member sign the agreement. It is generally not filed with the state — keep the signed original with the company records.' },
          { text: 'Give a copy to your bank when opening the LLC account; banks commonly ask for the Articles of Organization, the Operating Agreement, and the EIN letter.' },
          { text: 'Follow the agreement: separate accounts, documented decisions, and amendments in writing. Treating the LLC as separate from yourself is what preserves liability protection.' },
        ],
      };
    case 'ein-application-worksheet':
      return {
        zip: '', heading: 'How to get your EIN', countyName: null, approximate: false,
        steps: [
          { text: 'Make sure the entity is formed with the state first. Then apply at irs.gov during business hours — the online application issues the EIN immediately in most cases.', links: [ein] },
          { text: 'Enter the responsible party\'s taxpayer identification only on the IRS site. It is never needed on this worksheet.' },
          { text: 'Save the EIN confirmation letter (CP 575) permanently; banks and the IRS will ask for it. The IRS issues EINs free — any site charging a fee is not the IRS.' },
        ],
      };
    case 'nonprofit-articles':
      return {
        zip: '', heading: 'How to incorporate your nonprofit', countyName: null, approximate: false,
        steps: [
          { text: `File the Articles of Incorporation with ${agency} and pay the state filing fee. Some states require their own form — use this document to prepare the information, and keep the IRS-required purpose, limitations, and dissolution language.`, links: [sba] },
          { text: 'Hold an organizational board meeting: adopt bylaws, elect officers, and record it in minutes.' },
          { text: 'Apply for an EIN at irs.gov (free), then open a bank account in the corporation\'s name.', links: [ein] },
          { text: 'Apply for federal tax exemption (Form 1023-EZ or 1023) within 27 months of incorporation so approval is retroactive to incorporation. Incorporation alone does not make donations tax-deductible.', links: [exempt] },
          { text: `Check whether ${st || 'your state'} requires charity registration before soliciting donations, and calendar annual ${st ? `${st} ` : 'state '}filings.` },
        ],
      };
    case 'nonprofit-bylaws':
      return {
        zip: '', heading: 'How to adopt your bylaws', countyName: null, approximate: false,
        steps: [
          { text: 'Adopt the bylaws by board vote at a duly noticed meeting and record the adoption in the minutes.' },
          { text: 'Keep the signed bylaws with the corporation\'s records. They are not filed with the state, but the IRS asks for a copy with the exemption application.' },
          { text: 'Follow the bylaws — quorum, notice, and conflict-of-interest rules — and amend them only by the amendment process they state.' },
        ],
      };
    case 'form-1023-worksheet':
      return {
        zip: '', heading: 'How to apply for 501(c)(3) exemption', countyName: null, approximate: false,
        steps: [
          { text: 'Confirm the prerequisites: state incorporation with IRS-required article language, adopted bylaws, and an EIN.', links: [exempt] },
          { text: 'Check Form 1023-EZ eligibility (including gross-receipts and asset limits). Eligible organizations file 1023-EZ online through Pay.gov; others file the full Form 1023.' },
          { text: 'Apply within 27 months of incorporation so exemption, if approved, reaches back to the incorporation date. Do not tell donors gifts are deductible until the IRS determination letter arrives.' },
          { text: 'After approval, file the required annual information return (Form 990 series) every year — three missed years revokes exemption automatically — and register with your state charity regulator where required.' },
        ],
      };
    default:
      return { zip: '', heading: 'Filing steps', countyName: null, approximate: false, steps: [{ text: 'File with your Secretary of State and keep the accepted copy with your records.', links: [sba] }] };
  }
}

function estateSteps(motion: MotionDef, stateAnswer: string): FilingInfo {
  const st = stateAnswer.trim();
  const stateNote = st ? ` ${st} law controls the signing requirements — confirm them if anything about your situation is unusual.` : ' Your state law controls the signing requirements.';
  if (motion.id === 'hipaa-authorization') {
    return {
      zip: '', heading: 'How to use your HIPAA authorization', countyName: null, approximate: false,
      steps: [
        { text: 'Sign and date the authorization. No witness or notary is required for a HIPAA authorization, but some providers ask for photo ID when you present it.' },
        { text: 'Give a copy to each healthcare provider or insurer named in it, and a copy to the person you authorized. Keep the original with your records.' },
        { text: 'The authorization ends on the expiration date or event you stated. You may revoke it in writing at any time before it expires, except for disclosures already made in reliance on it.' },
      ],
    };
  }
  return {
    zip: '', heading: 'How to sign and store this document', countyName: null, approximate: false,
    steps: [
      { text: 'Print the document on plain paper. Do not sign it yet, and do not write anything on the printed pages.' },
      { text: 'Sign in front of two adult witnesses who are not named in the document, and have the signature notarized. Many states require one or both for powers of attorney and healthcare directives — doing both satisfies most states.' + stateNote },
      { text: 'Give copies to the people named in the document (your agent, alternate agent, and for healthcare documents your doctor). Keep the signed original in a fireproof place they can reach, and tell them where it is.' },
      { text: 'Do not handwrite changes on the signed document. To change anything, sign a new document using the same witness and notary steps, and destroy or clearly revoke the old one.' },
      { text: 'Review the document after marriages, divorces, births, deaths, or major property or health changes.' },
    ],
  };
}

function agreementSteps(motion: MotionDef): FilingInfo {
  return {
    zip: '', heading: 'How to put this agreement in place', countyName: null, approximate: false,
    steps: [
      { text: 'Read the whole agreement with the other party before signing. Fill every blank by hand only if the printed answer is wrong — better, regenerate the document with the corrected answer.' },
      { text: 'Both parties sign and date. Each party keeps a signed copy; a clear scan of the signed agreement is a usable copy for most purposes.' },
      { text: motion.id === 'dba-statement-worksheet'
        ? 'File the fictitious business name statement with the office your state or county requires (often the county clerk or Secretary of State), publish notice if your jurisdiction requires it, and calendar any renewal.'
        : 'Follow the agreement as written. Amendments should be in writing and signed by both parties; oral side agreements are hard to prove.' },
      { text: 'If the other party will not sign, do not sign alone and treat it as binding — an unsigned agreement generally binds no one.' },
    ],
  };
}

function letterSteps(motion: MotionDef): FilingInfo {
  const steps: FilingStep[] = [
    { text: 'Print the letter, sign it, and keep a copy. Send it by certified mail with return receipt requested so you can prove the date it was received.' },
    { text: 'Keep every response, envelope, and receipt with your copy. Do not send originals of supporting documents — send copies.' },
  ];
  if (motion.id === 'debt-validation-letter') {
    steps.push({ text: 'Send the letter within 30 days of the collector\'s first written notice to preserve your validation rights. Until the collector validates the debt, it must stop collection activity on the disputed amount.' });
  }
  if (motion.id === 'credit-dispute-letter') {
    steps.push({ text: 'Send a copy to each credit bureau reporting the error, and to the company that furnished the information. Bureaus generally must investigate within 30 days of receiving your dispute.' });
  }
  if (motion.id === 'cease-contact-letter') {
    steps.push({ text: 'After the collector receives this letter, it may contact you only to confirm it will stop or to notify you of a specific legal action. Log any further contact with dates and times.' });
  }
  if (motion.id === 'security-deposit-demand') {
    steps.push({ text: 'State law sets the deadline for returning a deposit and the penalties for missing it. If the landlord does not pay or respond, small claims court is the usual next step.' });
  }
  steps.push({ text: 'If the matter is not resolved, consider a complaint to your state attorney general or the Consumer Financial Protection Bureau, and keep your records for at least the limitations period in your state.' });
  return { zip: '', heading: 'How to send this letter', countyName: null, approximate: false, steps };
}

function deedSteps(motion: MotionDef, stateAnswer: string): FilingInfo {
  const st = stateAnswer.trim();
  if (motion.id === 'vehicle-bill-of-sale' || motion.id === 'vehicle-title-poa') {
    return {
      zip: '', heading: 'How to complete the vehicle transfer', countyName: null, approximate: false,
      steps: [
        { text: 'Both buyer and seller sign. Complete the title assignment on the back of the title exactly as your state requires — names, odometer reading, and date must match this document.' },
        { text: 'The buyer takes the signed title, this document, and proof of insurance to the motor vehicle office to register the vehicle and apply for a new title. Fees and taxes are set by your state.' },
        { text: 'The seller should remove the license plates as state law requires and notify the motor vehicle office of the sale where the state provides a seller notice.' },
        { text: 'Keep copies of the signed title, this document, and the payment record.' },
      ],
    };
  }
  if (motion.id === 'residential-lease' || motion.id === 'roommate-agreement') {
    return {
      zip: '', heading: 'How to put this lease in place', countyName: null, approximate: false,
      steps: [
        { text: 'Walk the property with the other party, note existing damage in writing or photos, and attach the notes to both copies.' },
        { text: 'All parties sign and date. Each party keeps a signed copy.' },
        { text: 'Handle the security deposit and first rent exactly as the agreement states, with receipts. State law controls deposit limits, required disclosures, and notice periods — the agreement cannot waive them.' },
        { text: 'Keep rent receipts and all notices in writing for the whole tenancy.' },
      ],
    };
  }
  return {
    zip: '', heading: 'How to sign and record this deed', countyName: null, approximate: false,
    steps: [
      { text: 'Confirm the legal description against the current deed exactly — a wrong legal description can cloud title. The street address alone is not enough.' },
      { text: `Sign the deed in front of a notary${st ? ` in ${st}` : ''}. Most states require notarization for recording, and some require witnesses as well — the document includes both.` },
      { text: 'Record the signed deed promptly with the county recorder (or clerk) where the property is located, and pay the recording fee. An unrecorded deed can lose to a later recorded claim.' },
      { text: 'Complete any transfer tax or exemption form your county requires at recording, and keep the recorded copy with your property records.' },
      { text: motion.id === 'transfer-on-death-deed'
        ? 'A transfer-on-death deed works only in states that authorize it, and it must be recorded before death to be effective. Confirm your state allows it before relying on this deed.'
        : 'Notify your homeowner\'s insurance and any lender or HOA of the ownership change. A deed does not by itself remove a mortgage or change loan obligations.' },
    ],
  };
}

function licensingSteps(motion: MotionDef, stateAnswer: string): FilingInfo {
  const st = stateAnswer.trim();
  return {
    zip: '', heading: 'How to complete your license application', countyName: null, approximate: false,
    steps: [
      { text: `Use this packet to prepare your application. The license itself is issued by your ${st ? st : 'state'} or local licensing authority — QuikForm prepares paperwork, it does not issue licenses or guarantee approval.` },
      { text: 'Confirm the exact requirements on the issuing authority\'s official website or office: application form, fees, exams, background checks, fingerprints, bond, and insurance vary by license and jurisdiction.' },
      { text: 'Gather every document on the checklist before submitting. Incomplete applications are the most common cause of delay.' },
      { text: 'Submit the application with the required fee and keep copies of everything, including payment receipts and any confirmation number.' },
      { text: 'Do not operate, advertise, or hold yourself out as licensed until the license is issued. Calendar the renewal date and any continuing-education requirements as soon as the license arrives.' },
    ],
  };
}

function ipSteps(motion: MotionDef): FilingInfo {
  const copyrightOffice = { label: 'U.S. Copyright Office', url: 'https://www.copyright.gov' };
  const uspto = { label: 'USPTO', url: 'https://www.uspto.gov' };
  switch (motion.id) {
    case 'copyright-registration-worksheet':
      return {
        zip: '', heading: 'How to register your copyright', countyName: null, approximate: false,
        steps: [
          { text: 'Copyright exists automatically when the work is created, but registration gives a public record and is generally required before suing over a U.S. work. Timely registration also affects eligibility for statutory damages and attorney\'s fees.', links: [copyrightOffice] },
          { text: 'File the application online through the Copyright Office eCO system using this worksheet, pay the filing fee, and upload or mail the deposit copy of the work as the system directs.' },
          { text: 'Keep the certificate and your dated drafts or source files. Registration covers the work as deposited — later versions may need their own registration.' },
        ],
      };
    case 'dmca-takedown-notice':
      return {
        zip: '', heading: 'How to send the takedown notice', countyName: null, approximate: false,
        steps: [
          { text: 'Send the notice to the service provider\'s designated DMCA agent (listed on the provider\'s site and in the Copyright Office directory), not to a general support address.' },
          { text: 'Identify each infringing URL specifically. The provider must act expeditiously on a proper notice; the poster may file a counter-notice, after which the material may be restored unless you file suit.' },
          { text: 'Send only notices you believe in good faith are accurate. Knowingly false takedown notices can create liability.' },
        ],
      };
    case 'provisional-patent-package':
      return {
        zip: '', heading: 'How to use this provisional patent package', countyName: null, approximate: false,
        steps: [
          { text: 'WARNING: this package prepares a provisional application draft. It is not a filed patent, it is not examined, and it gives no patent rights by itself. Only a registered patent attorney or agent may prosecute a patent for you before the USPTO.', links: [uspto] },
          { text: 'A provisional application must be filed with the USPTO (with the filing fee) to establish a filing date. A nonprovisional application claiming its benefit must be filed within 12 months or the benefit is lost permanently.' },
          { text: 'Public disclosure, offers for sale, or public use before filing can bar patent rights, especially outside the United States. Do not disclose the invention publicly before filing, and use an NDA for private disclosures.' },
          { text: 'The description must enable a person skilled in the field to make and use the invention. Weak descriptions are the most common reason a provisional fails to support later claims — a registered practitioner review is strongly recommended before filing.' },
        ],
      };
    case 'invention-disclosure-worksheet':
    case 'prior-art-search-checklist':
      return {
        zip: '', heading: 'How to protect the invention while you prepare', countyName: null, approximate: false,
        steps: [
          { text: 'Keep dated records of conception and development, and keep the invention confidential. Public disclosure before filing can bar patent rights.', links: [uspto] },
          { text: 'Use a non-disclosure agreement before showing the invention to anyone outside your team.' },
          { text: 'Search patents and publications for similar inventions and record what you find. A search cannot prove an invention is patentable — only the USPTO decides that during examination.' },
          { text: 'If you decide to file, a provisional application establishes a filing date for 12 months; a nonprovisional application must follow within that year.' },
        ],
      };
    default:
      return {
        zip: '', heading: 'How to put this document in place', countyName: null, approximate: false,
        steps: [
          { text: 'Both parties sign and date where the document calls for signatures. Each party keeps a signed copy.' },
          { text: 'Assignments of copyrights and patents can be recorded (Copyright Office for copyrights, USPTO for patents). Recording is not required between the parties, but it protects against later conflicting transfers.' },
          { text: 'Keep the signed document with the work or invention records it covers.' },
        ],
      };
  }
}

/** Build the numbered filing steps shown after PDF generation. */
export function buildFilingInfo(
  zip: string,
  stateAnswer: string,
  countyAnswer: string,
  motion: MotionDef,
  answers?: Record<string, string>
): FilingInfo {
  if (motion.docKind === 'will') return willSteps(stateAnswer);
  if (motion.docKind === 'ssa') return ssaSteps(motion, answers);
  if (motion.docKind === 'business') return businessSteps(motion, stateAnswer);
  if (motion.docKind === 'estate') return estateSteps(motion, stateAnswer);
  if (motion.docKind === 'agreement') return agreementSteps(motion);
  if (motion.id === 'dmca-takedown-notice') return ipSteps(motion);
  if (motion.docKind === 'letter') return letterSteps(motion);
  if (motion.docKind === 'deed' || ['residential-lease', 'roommate-agreement', 'vehicle-bill-of-sale', 'vehicle-title-poa'].includes(motion.id)) return deedSteps(motion, stateAnswer);
  if (motion.docKind === 'licensing') return licensingSteps(motion, stateAnswer);
  if (motion.docKind === 'ip') return ipSteps(motion);
  const zipMatch = resolveZip(zip);
  const explicitState = stateAnswer.trim().toLowerCase();
  const county = countyAnswer.trim().replace(/\s+county$/i, '').toLowerCase();
  const isNM = explicitState ? ['new mexico', 'nm'].includes(explicitState) : zipMatch.isNM;
  const res = {
    zip: zipMatch.zip, isNM,
    county: isNM ? (county ? NM_BY_COUNTY[county] || null : zipMatch.county) : null,
    approximate: isNM && !county && Boolean(zipMatch.county),
  };
  const steps: FilingStep[] = [];

  steps.push({
    text: 'Print two copies of everything in your packet: one for the court, one for the other party. Keep a third copy for yourself.',
  });

  if (res.isNM && res.county) {
    const c = res.county;
    steps.push({
      text: `File at the ${c.districtCourt} (county seat: ${c.countySeat}). Many smaller cases — small claims and many evictions — file instead at the ${c.lowerCourt}. When in doubt, call the clerk and ask which court takes your case type.`,
      links: [
        { label: `${c.county} County court information (NM Courts)`, url: c.filingUrl },
        { label: 'New Mexico Courts self-help', url: c.selfHelpUrl },
      ],
    });
    steps.push({
      text: 'You can look up your case and deadlines afterward on the New Mexico case lookup.',
      links: [{ label: 'NM Case Lookup', url: 'https://caselookup.nmcourts.gov' }],
    });
  } else if (res.isNM) {
    steps.push({
      text: `Confirm the filing court and county with the clerk before submitting. If your case is already open, use the court on your case documents. For a new case, the New Mexico Courts self-help site can help you identify where to file.`,
      links: [{ label: 'New Mexico Courts self-help', url: 'https://www.nmcourts.gov/self-help/' }],
    });
  } else {
    const st = (stateAnswer || '').trim();
    const fb = STATE_FALLBACKS[st.toUpperCase()] || Object.values(STATE_FALLBACKS).find(
      (s) => s.name.toLowerCase() === st.toLowerCase()
    );
    steps.push({
      text: `File at the court named in your caption${countyAnswer ? ` for ${countyAnswer} County` : ''}${st ? `, ${st}` : ''}. Start at your state judiciary's self-help site to find that court's filing page, hours, and local forms — many courts require their own cover sheet or form on top of a general motion.`,
      links: fb
        ? [{ label: `${fb.name} courts / self-help`, url: fb.judiciaryUrl }]
        : [{ label: 'Find your state court (USA.gov state courts directory)', url: 'https://www.usa.gov/state-courts' }],
    });
  }

  steps.push({
    text: 'Pay the filing fee at the clerk\'s window if one applies (many motions in an already-open case are free or low-cost). If you cannot afford it, file the fee-waiver (in forma pauperis) request in this app at the same time — do not skip filing because of the fee.',
  });

  if (motion.companions.length) {
    steps.push({
      text: `File these companions with the motion: ${motion.companions.join('; ')}.`,
    });
  }

  steps.push({
    text: 'Serve a copy on the other party (or their lawyer) using the method your court allows — usually mail, email/e-service, or hand delivery for motions in an open case — then make sure the Certificate of Service in your packet is signed and filed. This is how you prove they got it.',
  });

  for (const g of motion.gotchas) {
    steps.push({ text: `FOR THIS MOTION: ${g}` });
  }

  steps.push({
    text: 'Keep your stamped copies and proof of service somewhere safe, and watch the mail/email for a hearing notice or the other side\'s response. Response deadlines commonly run about two to three weeks but vary by court — if you get a notice, act on its dates, not on general advice.',
  });

  const countyName = res.county ? res.county.county : countyAnswer || null;
  return {
    zip: res.zip,
    heading: res.county
      ? `How to file in ${res.county.county} County, New Mexico`
      : 'How to file your motion',
    countyName,
    approximate: res.approximate,
    steps,
  };
}
