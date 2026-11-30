import { NextRequest, NextResponse } from 'next/server';
import { cleanStr, dbUnavailable, notFound, requireUser } from '@/lib/api-guard';
import { updateDocumentAnswers, updateDocumentsAnswers } from '@/lib/cases';
import { SSA_DOCUMENT_IDS } from '@/lib/disability-case';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST: the document Edit chatbot saves one changed answer.
// Disability release details (providers, initials, last 4 of the
// SSN, date of birth) sync across the case's SSA documents so
// every stage and the hospital release form stay current.
const SSA_SYNC_KEYS = new Set([
  'medicalProviderEmails',
  'medicalSources',
  'patientInitials',
  'ssnLast4',
  'dateOfBirth',
]);

export async function POST(req: NextRequest) {
  const g = await requireUser(req);
  if ('error' in g) return g.error;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const caseId = cleanStr(body?.caseId, 80);
  const docId = cleanStr(body?.docId, 80);
  const key = cleanStr(body?.key, 80);
  if (!caseId || !docId || !/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) {
    return NextResponse.json({ error: 'A document and a field are required.' }, { status: 400 });
  }
  let value = typeof body?.value === 'string' ? body.value.slice(0, 4000) : '';
  if (key === 'ssnLast4') value = value.replace(/\D/g, '').slice(-4);
  if (key === 'patientInitials') value = value.trim().slice(0, 12);
  try {
    const motionId = await updateDocumentAnswers(g.user.id, caseId, docId, { [key]: value });
    if (!motionId) return notFound();
    if (SSA_DOCUMENT_IDS.includes(motionId) && SSA_SYNC_KEYS.has(key)) {
      const patch: Record<string, string> = { [key]: value };
      if (key === 'medicalProviderEmails' || key === 'medicalSources') {
        patch.medicalProviderEmails = value;
        patch.medicalSources = value;
      }
      await updateDocumentsAnswers(g.user.id, caseId, SSA_DOCUMENT_IDS, patch);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return dbUnavailable();
  }
}
