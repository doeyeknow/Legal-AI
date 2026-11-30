import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import CaseDetail from '@/components/CaseDetail';
import { bundleFromDocuments } from '@/lib/business-bundles';
import { disabilityFromDocuments } from '@/lib/disability-case';
import { getCaseDetail } from '@/lib/cases';
import { pageAccount } from '@/lib/membership-page';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Formation case file | quikForm',
  robots: { index: false, follow: false, nocache: true },
};

// Signed-in formation case files (LLC / nonprofit bundles) are part
// of the paid documents, so they open from My documents without a
// membership. Court case management stays in the member dashboard.
export default async function FormationCasePage({ params }: { params: { id: string } }) {
  const user = await pageAccount();
  if (!user) {
    return (
      <section className="homepage accountpage">
        <p className="eyebrow">Case file</p>
        <h1>Sign in to see this case file</h1>
        <div className="acctcard">
          <p>Your formation documents live behind your account, so only you can see them.</p>
          <div className="choices">
            <Link className="btn primary" href="/account">Sign in / Create account</Link>
            <Link className="btn" href="/interview">Start the free interview</Link>
          </div>
        </div>
      </section>
    );
  }
  const detail = await getCaseDetail(user.id, params.id).catch(() => null);
  if (!detail) {
    return (
      <section className="homepage accountpage">
        <p className="eyebrow">Case file</p>
        <h1>That case file is not on your account</h1>
        <div className="acctcard">
          <p>It may have been deleted, or the link may belong to a different account.</p>
          <div className="choices">
            <Link className="btn primary" href="/my-documents">My documents</Link>
          </div>
        </div>
      </section>
    );
  }
  if (
    !bundleFromDocuments(detail.documents, detail.title, detail.state) &&
    !disabilityFromDocuments(detail.documents)
  ) {
    redirect('/membership');
  }
  return (
    <section className="homepage accountpage">
      <CaseDetail caseId={params.id} backHref="/my-documents" backLabel="← My documents" />
    </section>
  );
}
