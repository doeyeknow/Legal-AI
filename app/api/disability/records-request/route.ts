import { NextRequest, NextResponse } from 'next/server';
import { dbUnavailable, notFound, requireUser } from '@/lib/api-guard';
import {
  APP_SENT_STATUS_PREFIX,
  addComm,
  countAppSentComms,
  getCaseDetail,
} from '@/lib/cases';
import { formatFromHeader, sendViaResend } from '@/lib/comm-send';
import { disabilityFromDocuments } from '@/lib/disability-case';
import { getOrMintInboxAddress } from '@/lib/inbox';
import { resolveProviderEmails } from '@/lib/provider-email-finder';
import { generateHospitalReleasePdf } from '@/lib/hospital-release-pdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

// POST /api/disability/records-request — email medical-records
// requests to the providers listed in the user's disability
// case. Body: { caseId, signature } where signature is the
// applicant's drawn signature (PNG data URL) captured in the
// case file. The provider list, name, and date of birth come
// from the SAVED disability document, never from the request.
//
// Each email goes from the user's own platform inbox address
// (reply_to the same), with a signed release-of-information
// PDF attached, asking the provider to reply to that address
// with the records. Only successful sends are logged to the
// case; failures are reported per provider and log nothing.
const SENDS_PER_HOUR = 20;
const SENDS_PER_DAY = 50;

function formatDob(dob: string): string {
  const m = String(dob || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dob || '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export async function POST(req: NextRequest) {
  const g = await requireUser(req);
  if ('error' in g) return g.error;

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'sending_not_configured', message: 'Email sending is not set up yet, so records requests cannot be sent from here.' },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const caseId = typeof body?.caseId === 'string' ? body.caseId : '';
  const signature = typeof body?.signature === 'string' ? body.signature : '';
  if (!caseId) return NextResponse.json({ error: 'A case is required.' }, { status: 400 });
  if (!signature.startsWith('data:image/png;base64,') || signature.length > 2_000_000) {
    return NextResponse.json(
      { error: 'Sign the release first — the request cannot be sent without your signature.' },
      { status: 400 },
    );
  }

  try {
    const detail = await getCaseDetail(g.user.id, caseId);
    if (!detail) return notFound();
    const info = disabilityFromDocuments(detail.documents);
    if (!info) {
      return NextResponse.json({ error: 'This case has no disability document yet.' }, { status: 400 });
    }
    if (!info.providers.length) {
      return NextResponse.json(
        { error: 'No providers are listed in this case. Add your hospitals, clinics, and doctors in a disability document first.' },
        { status: 400 },
      );
    }
    // Emails the applicant typed in the case file for
    // providers the lookup could not find. Validated and
    // matched to listed providers by name only.
    const overrides = new Map<string, string>();
    const rawOverrides = body?.providerEmails;
    if (rawOverrides && typeof rawOverrides === 'object') {
      for (const [name, email] of Object.entries(rawOverrides as Record<string, unknown>)) {
        const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) overrides.set(name.toLowerCase(), e);
      }
    }
    const providers = info.providers.map((p) =>
      p.email ? p : { ...p, email: overrides.get(p.name.toLowerCase()) || '' },
    );
    // Find each provider's email automatically: a listed
    // email wins, then a published provider email, then
    // the hospital medical-records email. Providers with
    // no found email are reported, never guessed.
    const resolved = await resolveProviderEmails(
      providers,
      info.latestAnswers.state || '',
    );
    const sendable = resolved.filter((p) => p.email);
    const unresolved = resolved
      .filter((p) => !p.email)
      .map((p) => ({ name: p.name }));
    if (!sendable.length) {
      return NextResponse.json(
        {
          error: 'no_provider_emails_found',
          message: 'No provider or hospital records email could be found. Type an email for a provider in the case file and try again.',
          notFound: unresolved,
        },
        { status: 400 },
      );
    }
    const [perHour, perDay] = await Promise.all([
      countAppSentComms(g.user.id, 60),
      countAppSentComms(g.user.id, 24 * 60),
    ]);
    if (perHour + sendable.length > SENDS_PER_HOUR || perDay + sendable.length > SENDS_PER_DAY) {
      return NextResponse.json(
        { error: 'send_limit_reached', message: 'You have reached the email sending limit for now — try again later.' },
        { status: 429 },
      );
    }

    const a = info.latestAnswers;
    const fullName = a.fullName || g.user.fullName || '';
    const dob = formatDob(a.dateOfBirth || '');
    const { address } = await getOrMintInboxAddress(g.user.id);
    const from = formatFromHeader(fullName, address);
    const signedDate = new Date().toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
    });
    const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      .toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    const sent: { name: string; email: string; source: string }[] = [];
    const failed: { name: string; email: string; message: string }[] = [];

    for (const provider of sendable) {
      const pdf = await generateHospitalReleasePdf({
        patientName: fullName,
        dateOfBirth: dob,
        phone: a.phone || '',
        address: a.address || '',
        providerName: provider.name,
        providerHint: provider.hint || '',
        recipientEmail: address,
        initials: (a.patientInitials || '').trim().slice(0, 12),
        ssnLast4: (a.ssnLast4 || '').replace(/\D/g, '').slice(-4),
        signaturePngDataUrl: signature,
        signedDate,
        expires,
      });
      const subject = `Medical records request — ${fullName}`;
      const text = [
        `Hello ${provider.name} medical records team,`,
        '',
        `I am requesting a copy of my complete medical history in your records, for my Social Security disability claim.`,
        '',
        `Patient: ${fullName}${dob ? `\nDate of birth: ${dob}` : ''}`,
        '',
        'Records requested: office and clinic notes, test and laboratory results, imaging reports, hospital and emergency records, and treatment plans, for all dates of treatment.',
        '',
        'My signed Patient Authorization for Disclosure of Protected Health Information is attached. Please reply to this email address with the records, or with instructions if you require your own authorization form, a witnessed or notarized signature, or a copy fee.',
        '',
        'Thank you,',
        fullName,
      ].join('\n');
      const result = await sendViaResend({
        apiKey,
        from,
        to: provider.email,
        subject,
        text,
        replyTo: address,
        attachments: [
          { filename: 'patient-authorization-release-of-information.pdf', content: Buffer.from(pdf).toString('base64') },
        ],
      });
      if (!result.ok) {
        failed.push({ name: provider.name, email: provider.email, message: result.message });
        continue;
      }
      await addComm(g.user.id, caseId, {
        direction: 'to_court',
        method: 'Email',
        subject,
        body: text,
        sentAt: new Date().toISOString().slice(0, 10),
        responseDeadline: null,
        status: `${APP_SENT_STATUS_PREFIX}${provider.email} from ${address} (medical records request, Resend ${result.id})`,
      });
      sent.push({ name: provider.name, email: provider.email, source: provider.source });
    }

    return NextResponse.json({ ok: failed.length === 0 && unresolved.length === 0, from: address, sent, failed, notFound: unresolved });
  } catch {
    return dbUnavailable();
  }
}
