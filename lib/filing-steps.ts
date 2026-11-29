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
  const sba = { label: 'SBA: register your business', url: 'https://www.sba.gov/business-guide/launch-your-business/register-your-business' };
  const ein = { label: 'IRS: apply for an EIN online', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/apply-for-an-employer-identification-number-ein-online' };
  const exempt = { label: 'IRS: applying for tax-exempt status', url: 'https://www.irs.gov/charities-non-profits/applying-for-tax-exempt-status' };
  switch (motion.id) {
    case 'llc-articles-of-organization':
      return {
        zip: '', heading: 'How to form your LLC', countyName: null, approximate: false,
        steps: [
          { text: `Check that the LLC name is available${st ? ` in ${st}` : ''} on your Secretary of State's business search, then file the Articles of Organization with the Secretary of State (online in most states) and pay the state filing fee. Some states require their own form — use this document to prepare the information.`, links: [sba] },
          { text: 'The LLC exists when the state accepts the filing. Keep the accepted/stamped copy with your records.' },
          { text: 'Adopt an Operating Agreement (even for a single member), then apply for an EIN at irs.gov — it is free; never pay a third-party site for one.', links: [ein] },
          { text: 'Open a separate business bank account, and check state and local business-license requirements for your activity.' },
          { text: 'Calendar your state annual report and any franchise tax. Missing them can dissolve the LLC.' },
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
          { text: `File the Articles of Incorporation with the Secretary of State${st ? ` of ${st}` : ''} and pay the state filing fee. Some states require their own form — use this document to prepare the information, and keep the IRS-required purpose, limitations, and dissolution language.`, links: [sba] },
          { text: 'Hold an organizational board meeting: adopt bylaws, elect officers, and record it in minutes.' },
          { text: 'Apply for an EIN at irs.gov (free), then open a bank account in the corporation\'s name.', links: [ein] },
          { text: 'Apply for federal tax exemption (Form 1023-EZ or 1023) within 27 months of incorporation so approval is retroactive to incorporation. Incorporation alone does not make donations tax-deductible.', links: [exempt] },
          { text: 'Check whether your state requires charity registration before soliciting donations, and calendar annual state filings.' },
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
