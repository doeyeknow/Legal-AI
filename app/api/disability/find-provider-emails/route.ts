import { NextRequest, NextResponse } from 'next/server';
import { dbUnavailable, notFound, requireUser } from '@/lib/api-guard';
import { getCaseDetail } from '@/lib/cases';
import { disabilityFromDocuments } from '@/lib/disability-case';
import { resolveProviderEmails } from '@/lib/provider-email-finder';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

// POST /api/disability/find-provider-emails — look up the
// medical-records email for each provider listed in the
// user's disability case, so the applicant can review the
// addresses before signing and sending. Body: { caseId }.
// The provider list comes from the SAVED disability
// document, never from the request. Providers whose email
// cannot be found come back with an empty email — no
// address is ever guessed.
export async function POST(req: NextRequest) {
  const g = await requireUser(req);
  if ('error' in g) return g.error;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const caseId = typeof body?.caseId === 'string' ? body.caseId : '';
  if (!caseId) return NextResponse.json({ error: 'A case is required.' }, { status: 400 });

  try {
    const detail = await getCaseDetail(g.user.id, caseId);
    if (!detail) return notFound();
    const info = disabilityFromDocuments(detail.documents);
    if (!info) {
      return NextResponse.json({ error: 'This case has no disability document yet.' }, { status: 400 });
    }
    const providers = await resolveProviderEmails(
      info.providers,
      info.latestAnswers.state || '',
    );
    return NextResponse.json({ ok: true, providers });
  } catch {
    return dbUnavailable();
  }
}
