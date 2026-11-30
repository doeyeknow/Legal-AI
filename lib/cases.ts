// Dashboard data access (server only). Every read and write is
// scoped to the owning user: case ids are never trusted on their own,
// each query joins or filters by user_id so one account can never see
// or touch another account's cases.

import { ensureSchema, query } from "./db";
import type {
  Appearance,
  CaseDetail,
  CaseEvent,
  CaseDocument,
  CaseSummary,
  CommEntry,
  Deadline,
  Relation,
  RemoteStatus,
  Watch,
  CalendarItem,
} from "./dashboard-types";
import type { Answers, MotionDef } from "./motions/types";
import { caseReplyState, utcToday } from "./reply-state";
import { bundleForMotion, entityNameFromAnswers } from "./business-bundles";

/** The in-progress interview snapshot stored on a draft case row.
 *  Everything the interview needs to resume where it left off —
 *  except the signature, which is never stored. */
export interface DraftData {
  motionId: string;
  answers: Answers;
  subject: Relation | null;
  feeWaiverAdded: boolean;
}

export interface DraftSnapshot extends DraftData {
  id: string;
  updatedAt: string;
}

export const DRAFT_STATUS = "Draft";

interface CaseRow {
  id: string;
  title: string;
  subject_name: string;
  relation: string;
  court_name: string;
  county: string;
  state: string;
  case_number: string | null;
  status: string;
  draft_data: DraftData | null;
  latest_motion_id?: string | null;
  created_at: string;
  updated_at: string;
  document_count?: string;
  next_deadline_id?: string | null;
  next_deadline_type?: string | null;
  next_deadline_label?: string | null;
  next_deadline_due?: string | null;
}

const CASE_COLS = `c.id, c.title, c.subject_name, c.relation, c.court_name,
  c.county, c.state, c.case_number, c.status, c.draft_data, c.created_at, c.updated_at`;

interface DeadlineRow {
  id: string; case_id: string; type: string; label: string;
  due_at: string; done: boolean; created_at: string; case_title?: string;
}
interface DocRow {
  id: string; motion_id: string; motion_name: string; fee_waiver: boolean;
  answers: Record<string, string>; created_at: string;
  case_facts: Record<string, string> | null; label: string | null;
}
interface CommRow {
  id: string; case_id: string; direction: "to_court" | "from_court";
  method: string; subject: string; body: string; sent_at: string;
  response_deadline: string | null; status: string; created_at: string;
}
interface WatchRow {
  id: string; case_id: string; portal_key: string; case_number: string;
  party_name: string; last_checked_at: string | null; last_note: string;
  created_at: string; case_title?: string;
}
interface AppearanceRow {
  id: string; case_id: string; hearing_at: string | null; platform: string;
  join_url: string; phone_backup: string; remote_status: string;
  meeting_id?: string; passcode?: string; dial_in?: string; instructions?: string;
}
const APPEARANCE_COLS =
  'id, case_id, hearing_at, platform, join_url, phone_backup, remote_status, meeting_id, passcode, dial_in, instructions';
function rowToAppearance(a: AppearanceRow): Appearance {
  return {
    id: a.id, caseId: a.case_id,
    hearingAt: a.hearing_at ? new Date(a.hearing_at).toISOString() : null,
    platform: a.platform, joinUrl: a.join_url, phoneBackup: a.phone_backup,
    remoteStatus: a.remote_status as RemoteStatus,
    meetingId: a.meeting_id || '', passcode: a.passcode || '',
    dialIn: a.dial_in || '', instructions: a.instructions || '',
  };
}

function rowToSummary(r: CaseRow): CaseSummary {
  return {
    id: r.id,
    title: r.title,
    subjectName: r.subject_name,
    relation: r.relation === "other" ? "other" : "self",
    courtName: r.court_name,
    county: r.county,
    state: r.state,
    caseNumber: r.case_number,
    status: r.status,
    draftMotionId:
      r.status === DRAFT_STATUS && r.draft_data?.motionId
        ? String(r.draft_data.motionId)
        : null,
    latestMotionId: r.latest_motion_id || null,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    documentCount: r.document_count ? parseInt(r.document_count, 10) : 0,
    nextDeadline: r.next_deadline_id
      ? {
          id: r.next_deadline_id,
          type: r.next_deadline_type || "",
          label: r.next_deadline_label || "",
          dueAt: String(r.next_deadline_due).slice(0, 10),
        }
      : null,
    // Filled in by listCases / getCaseDetail from the comms log;
    // a bare summary (a just-created case) has no comms at all.
    awaitingReply: false,
    replyOverdue: false,
    awaitingDeadline: null,
  };
}

export async function listCases(userId: string): Promise<CaseSummary[]> {
  await ensureSchema();
  const rows = await query<CaseRow>(
    `SELECT ${CASE_COLS},
       (SELECT count(*) FROM documents d WHERE d.case_id = c.id) AS document_count,
       (SELECT d.motion_id FROM documents d WHERE d.case_id = c.id ORDER BY d.created_at DESC LIMIT 1) AS latest_motion_id,
       nd.id AS next_deadline_id, nd.type AS next_deadline_type,
       nd.label AS next_deadline_label, nd.due_at AS next_deadline_due
     FROM cases c
     LEFT JOIN LATERAL (
       SELECT id, type, label, due_at FROM deadlines
       WHERE case_id = c.id AND done = false
       ORDER BY due_at ASC LIMIT 1
     ) nd ON true
     WHERE c.user_id = $1
     ORDER BY c.updated_at DESC`,
    [userId],
  );
  const summaries = rows.map(rowToSummary);
  if (summaries.length > 0) {
    // One lightweight pass over the listed cases' comm logs for the
    // unanswered-reply badges (see lib/reply-state for the rules).
    const commRows = await query<CommRow>(
      `SELECT id, case_id, direction, method, subject, body, sent_at,
              response_deadline, status, created_at
       FROM comms WHERE case_id = ANY($1::uuid[])`,
      [summaries.map((s) => s.id)],
    );
    const byCase = new Map<string, CommRow[]>();
    for (const c of commRows) {
      const list = byCase.get(c.case_id) || [];
      list.push(c);
      byCase.set(c.case_id, list);
    }
    const today = utcToday();
    for (const s of summaries) {
      const mine = (byCase.get(s.id) || []).map((c) => ({
        id: c.id,
        direction: c.direction,
        sentAt: String(c.sent_at).slice(0, 10),
        createdAt: new Date(c.created_at).toISOString(),
        responseDeadline: c.response_deadline
          ? String(c.response_deadline).slice(0, 10)
          : null,
      }));
      const st = caseReplyState(mine, today);
      s.awaitingReply = st.awaitingReply;
      s.replyOverdue = st.replyOverdue;
      s.awaitingDeadline = st.awaitingDeadline;
    }
  }
  return summaries;
}

/** Open deadlines across all of the user's cases, soonest first. */
export async function upcomingDeadlines(
  userId: string,
  limit = 10,
): Promise<(Deadline & { caseTitle: string })[]> {
  await ensureSchema();
  const rows = await query<DeadlineRow & { case_title: string }>(
    `SELECT d.id, d.case_id, d.type, d.label, d.due_at, d.done, d.created_at,
            c.title AS case_title
     FROM deadlines d
     JOIN cases c ON c.id = d.case_id
     WHERE c.user_id = $1 AND d.done = false
     ORDER BY d.due_at ASC
     LIMIT $2`,
    [userId, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    type: r.type,
    label: r.label,
    dueAt: String(r.due_at).slice(0, 10),
    done: r.done,
    createdAt: new Date(r.created_at).toISOString(),
    caseTitle: r.case_title,
  }));
}

async function getOwnedCaseRow(userId: string, caseId: string): Promise<CaseRow | null> {
  const rows = await query<CaseRow>(
    `SELECT ${CASE_COLS} FROM cases c WHERE c.id = $1 AND c.user_id = $2`,
    [caseId, userId],
  );
  return rows[0] ?? null;
}

export async function getCaseDetail(
  userId: string,
  caseId: string,
): Promise<CaseDetail | null> {
  await ensureSchema();
  const row = await getOwnedCaseRow(userId, caseId);
  if (!row) return null;
  const summary = rowToSummary(row);
  const docs = await query<DocRow>(
    `SELECT id, motion_id, motion_name, fee_waiver, answers, created_at, case_facts, label
     FROM documents WHERE case_id = $1 AND user_id = $2 ORDER BY created_at DESC`,
    [caseId, userId],
  );
  const mail = await query<{
    id: string; from_name: string; from_email: string; subject: string;
    doc_type: string; status: string; received_at: string; proposed_count: string;
  }>(
    `SELECT m.id, m.from_name, m.from_email, m.subject, m.doc_type, m.status,
            m.received_at,
            (SELECT count(*) FROM extracted_facts f
              WHERE f.message_id = m.id AND f.status = 'proposed') AS proposed_count
     FROM inbound_messages m
     WHERE m.case_id = $1 AND m.user_id = $2 AND m.deleted_at IS NULL
     ORDER BY m.received_at DESC`,
    [caseId, userId],
  );
  const dls = await query<DeadlineRow>(
    `SELECT id, case_id, type, label, due_at, done, created_at
     FROM deadlines WHERE case_id = $1 ORDER BY done ASC, due_at ASC`,
    [caseId],
  );
  const comms = await query<CommRow>(
    `SELECT id, case_id, direction, method, subject, body, sent_at,
            response_deadline, status, created_at
     FROM comms WHERE case_id = $1 ORDER BY sent_at DESC, created_at DESC`,
    [caseId],
  );
  const watches = await query<WatchRow>(
    `SELECT id, case_id, portal_key, case_number, party_name, last_checked_at,
            last_note, created_at
     FROM watches WHERE case_id = $1 ORDER BY created_at DESC`,
    [caseId],
  );
  const events = await query<EventRow>(
    `SELECT ${EVENT_COLS} FROM case_events
     WHERE case_id = $1 AND user_id = $2
     ORDER BY occurred_on ASC, occurred_time ASC NULLS FIRST, created_at ASC`,
    [caseId, userId],
  );
  const apps = await query<AppearanceRow>(
    `SELECT ${APPEARANCE_COLS}
     FROM appearances WHERE case_id = $1`,
    [caseId],
  );
  const reply = caseReplyState(
    comms.map((c) => ({
      id: c.id,
      direction: c.direction,
      sentAt: String(c.sent_at).slice(0, 10),
      createdAt: new Date(c.created_at).toISOString(),
      responseDeadline: c.response_deadline
        ? String(c.response_deadline).slice(0, 10)
        : null,
    })),
    utcToday(),
  );
  return {
    ...summary,
    awaitingReply: reply.awaitingReply,
    replyOverdue: reply.replyOverdue,
    awaitingDeadline: reply.awaitingDeadline,
    documentCount: docs.length,
    documents: docs.map((d) => ({
      id: d.id,
      motionId: d.motion_id,
      motionName: d.motion_name,
      feeWaiver: d.fee_waiver,
      label: d.label ?? null,
      createdAt: new Date(d.created_at).toISOString(),
      answers: d.answers || {},
    })),
    deadlines: dls.map((d) => ({
      id: d.id,
      caseId: d.case_id,
      type: d.type,
      label: d.label,
      dueAt: String(d.due_at).slice(0, 10),
      done: d.done,
      createdAt: new Date(d.created_at).toISOString(),
    })),
    comms: comms.map((c) => ({
      id: c.id,
      caseId: c.case_id,
      direction: c.direction,
      method: c.method,
      subject: c.subject,
      body: c.body,
      sentAt: String(c.sent_at).slice(0, 10),
      responseDeadline: c.response_deadline
        ? String(c.response_deadline).slice(0, 10)
        : null,
      status: c.status,
      createdAt: new Date(c.created_at).toISOString(),
    })),
    watches: watches.map((w) => ({
      id: w.id,
      caseId: w.case_id,
      portalKey: w.portal_key,
      caseNumber: w.case_number,
      partyName: w.party_name,
      lastCheckedAt: w.last_checked_at
        ? new Date(w.last_checked_at).toISOString()
        : null,
      lastNote: w.last_note,
      createdAt: new Date(w.created_at).toISOString(),
    })),
    appearance: apps[0]
      ? rowToAppearance(apps[0])
      : null,
    courtMail: mail.map((m) => ({
      id: m.id,
      fromName: m.from_name,
      fromEmail: m.from_email,
      subject: m.subject,
      docType: m.doc_type,
      status: m.status,
      receivedAt: String(m.received_at),
      proposedCount: Number(m.proposed_count) || 0,
    })),
    events: events.map(rowToEvent),
  };
}

/** Lightweight owned-case lookup for the inbox module (confirm
 *  flows need the case number/court without the full detail
 *  assembly). */
export async function getOwnedCaseLite(
  userId: string,
  caseId: string,
): Promise<{
  id: string; title: string; subjectName: string; courtName: string;
  county: string; state: string; caseNumber: string | null;
} | null> {
  await ensureSchema();
  const row = await getOwnedCaseRow(userId, caseId);
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    subjectName: row.subject_name,
    courtName: row.court_name,
    county: row.county,
    state: row.state,
    caseNumber: row.case_number,
  };
}

export interface NewCaseInput {
  title: string;
  subjectName: string;
  relation: Relation;
  courtName: string;
  county: string;
  state: string;
  caseNumber: string | null;
}

export async function createCase(
  userId: string,
  input: NewCaseInput,
): Promise<CaseSummary> {
  await ensureSchema();
  const rows = await query<CaseRow>(
    `INSERT INTO cases (user_id, title, subject_name, relation, court_name,
                        county, state, case_number)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${CASE_COLS.replaceAll("c.", "")}`,
    [
      userId,
      input.title,
      input.subjectName,
      input.relation,
      input.courtName,
      input.county,
      input.state,
      input.caseNumber,
    ],
  );
  return rowToSummary(rows[0]);
}

export async function updateCase(
  userId: string,
  caseId: string,
  patch: { title?: string; status?: string },
): Promise<CaseSummary | null> {
  await ensureSchema();
  const rows = await query<CaseRow>(
    `UPDATE cases SET
       title = COALESCE($3, title),
       status = COALESCE($4, status),
       updated_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING ${CASE_COLS.replaceAll("c.", "")}`,
    [caseId, userId, patch.title ?? null, patch.status ?? null],
  );
  return rows[0] ? rowToSummary(rows[0]) : null;
}

/** The case title an interview's answers imply — shared by draft
 *  rows and finished cases so a draft keeps its name on completion. */
function bundleEntityName(motion: MotionDef, a: Answers): string {
  const bundle = bundleForMotion(motion.id);
  return bundle ? entityNameFromAnswers(bundle, a) : "";
}

function titleFromAnswers(motion: MotionDef, a: Answers): string {
  const entity = bundleEntityName(motion, a);
  if (entity) return entity.slice(0, 300);
  const title =
    a.fullName && a.opposingParty
      ? `${a.fullName} v. ${a.opposingParty}`
      : `${motion.name}${a.fullName ? ` — ${a.fullName}` : ""}`;
  return title.slice(0, 300);
}

function subjectFromAnswers(motion: MotionDef, a: Answers): string {
  return (bundleEntityName(motion, a) || a.fullName || "").slice(0, 200);
}

function caseNumberFromAnswers(a: Answers): string | null {
  const raw = (a.caseNumber || "").trim();
  return raw && raw.toLowerCase() !== "none" ? raw : null;
}

/**
 * Create-or-update the draft case for an in-progress interview.
 * When `id` names one of the user's own still-draft cases it is
 * updated in place; anything else (no id, another user's id, a case
 * that already completed) starts a fresh draft row — the interview
 * autosave is best-effort and must never fail over identity. The
 * caption columns mirror whatever answers exist so far, so the
 * dashboard list reads sensibly mid-interview.
 */
export async function upsertDraft(
  userId: string,
  args: { id?: string | null; motion: MotionDef; data: DraftData },
): Promise<string> {
  await ensureSchema();
  const { motion, data } = args;
  const a = data.answers;
  const caption = {
    title: titleFromAnswers(motion, a),
    subjectName: subjectFromAnswers(motion, a),
    relation: (data.subject === "other" ? "other" : "self") as Relation,
    courtName: (a.courtName || "").slice(0, 200),
    county: (a.county || "").slice(0, 120),
    state: (a.state || "").slice(0, 120),
    caseNumber: caseNumberFromAnswers(a),
  };
  if (args.id) {
    const rows = await query<{ id: string }>(
      `UPDATE cases SET title = $3, subject_name = $4, relation = $5,
         court_name = $6, county = $7, state = $8, case_number = $9,
         draft_data = $10, updated_at = now()
       WHERE id = $1 AND user_id = $2 AND status = $11
       RETURNING id`,
      [
        args.id, userId, caption.title, caption.subjectName,
        caption.relation, caption.courtName, caption.county,
        caption.state, caption.caseNumber, JSON.stringify(data),
        DRAFT_STATUS,
      ],
    );
    if (rows[0]) return rows[0].id;
  }
  const rows = await query<{ id: string }>(
    `INSERT INTO cases (user_id, title, subject_name, relation, court_name,
                        county, state, case_number, status, draft_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      userId, caption.title, caption.subjectName, caption.relation,
      caption.courtName, caption.county, caption.state,
      caption.caseNumber, DRAFT_STATUS, JSON.stringify(data),
    ],
  );
  return rows[0].id;
}

/** One of the user's own in-progress drafts, or null — another
 *  user's draft, a completed case, and a missing row all read the
 *  same way: not a resumable draft. */
export async function getDraft(
  userId: string,
  draftId: string,
): Promise<DraftSnapshot | null> {
  await ensureSchema();
  const rows = await query<{ draft_data: DraftData | null; updated_at: string }>(
    `SELECT draft_data, updated_at FROM cases
     WHERE id = $1 AND user_id = $2 AND status = $3`,
    [draftId, userId, DRAFT_STATUS],
  );
  const row = rows[0];
  if (!row || !row.draft_data || !row.draft_data.motionId) return null;
  return {
    id: draftId,
    motionId: String(row.draft_data.motionId),
    answers: row.draft_data.answers || {},
    subject:
      row.draft_data.subject === "other" || row.draft_data.subject === "self"
        ? row.draft_data.subject
        : null,
    feeWaiverAdded: row.draft_data.feeWaiverAdded === true,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/**
 * Save a completed interview document for a signed-in user, creating
 * or attaching the case it belongs to. When the interview carries a
 * draftId for one of the user's own draft cases, THAT case is
 * completed in place — the document is filed onto it, its caption
 * refreshed, its status leaves 'Draft' and its snapshot cleared —
 * so finishing an interview never leaves a duplicate behind.
 * Otherwise the attach rule: when the caption carries a real case
 * number, the document joins the user's existing case with that
 * number; otherwise a new case is created from the caption.
 * Returns the case id.
 */
export async function saveDocumentForUser(
  userId: string,
  args: {
    motion: MotionDef;
    answers: Answers;
    feeWaiver: boolean;
    relation: Relation;
    draftId?: string | null;
    /** Explicit case the interview ran against (court-mail deep
     *  links). Takes precedence over the attach fallbacks below. */
    caseId?: string | null;
    /** The confirmed-facts bag the PDF was generated with, stored
     *  verbatim so re-downloads reproduce the same document. */
    caseFacts?: Record<string, string> | null;
  },
): Promise<string> {
  await ensureSchema();
  const { motion, answers: a, feeWaiver, relation } = args;
  const caseNumber = caseNumberFromAnswers(a);
  const bundle = bundleForMotion(motion.id);
  const entityName = bundle ? entityNameFromAnswers(bundle, a) : "";

  let caseId: string | null = null;
  if (args.caseId) {
    const owned = await getOwnedCaseRow(userId, args.caseId);
    if (owned) caseId = owned.id;
  }
  if (!caseId && args.draftId) {
    const rows = await query<{ id: string }>(
      `UPDATE cases SET title = $3, subject_name = $4, relation = $5,
         court_name = $6, county = $7, state = $8, case_number = $9,
         status = 'Active', draft_data = NULL, updated_at = now()
       WHERE id = $1 AND user_id = $2 AND status = $10
       RETURNING id`,
      [
        args.draftId, userId, titleFromAnswers(motion, a),
        subjectFromAnswers(motion, a), relation,
        (a.courtName || "").slice(0, 200), (a.county || "").slice(0, 120),
        (a.state || "").slice(0, 120), caseNumber, DRAFT_STATUS,
      ],
    );
    if (rows[0]) caseId = rows[0].id;
  }
  if (!caseId && bundle && entityName) {
    // Formation bundle: every bundle document for the same entity
    // files onto the one case file named for that entity, so the
    // case view can show the remaining documents to complete.
    const found = await query<{ id: string }>(
      `SELECT id FROM cases
       WHERE user_id = $1 AND status <> $3
         AND (lower(title) = lower($2) OR lower(subject_name) = lower($2))
       ORDER BY created_at ASC LIMIT 1`,
      [userId, entityName, DRAFT_STATUS],
    );
    caseId = found[0]?.id ?? null;
    if (caseId) {
      await query(
        `UPDATE cases SET title = $3, subject_name = $4, state = $5,
           updated_at = now()
         WHERE id = $1 AND user_id = $2`,
        [
          caseId, userId, entityName.slice(0, 300),
          entityName.slice(0, 200), (a.state || "").slice(0, 120),
        ],
      );
    }
  }
  if (!caseId && caseNumber) {
    const found = await query<{ id: string }>(
      `SELECT id FROM cases WHERE user_id = $1 AND lower(case_number) = lower($2)
       ORDER BY created_at ASC LIMIT 1`,
      [userId, caseNumber],
    );
    caseId = found[0]?.id ?? null;
  }
  if (!caseId) {
    const created = await createCase(userId, {
      title: titleFromAnswers(motion, a),
      subjectName: subjectFromAnswers(motion, a),
      relation,
      courtName: (a.courtName || "").slice(0, 200),
      county: (a.county || "").slice(0, 120),
      state: (a.state || "").slice(0, 120),
      caseNumber,
    });
    caseId = created.id;
  }
  await query(
    `INSERT INTO documents (case_id, user_id, motion_id, motion_name, answers, fee_waiver, case_facts)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      caseId, userId, motion.id, motion.name, JSON.stringify(a), feeWaiver,
      args.caseFacts ? JSON.stringify(args.caseFacts) : null,
    ],
  );
  await query(`UPDATE cases SET updated_at = now() WHERE id = $1`, [caseId]);
  return caseId;
}

/** Merge answer fields into one saved document of the user's
 *  case (the document Edit chatbot). Returns the document's
 *  motion id, or null when it is not the user's. */
export async function updateDocumentAnswers(
  userId: string,
  caseId: string,
  docId: string,
  patch: Record<string, string>,
): Promise<string | null> {
  await ensureSchema();
  const rows = await query<{ motion_id: string; answers: Answers }>(
    `SELECT motion_id, answers FROM documents
     WHERE id = $1 AND case_id = $2 AND user_id = $3`,
    [docId, caseId, userId],
  );
  if (!rows[0]) return null;
  const answers = { ...(rows[0].answers || {}), ...patch };
  await query(`UPDATE documents SET answers = $3 WHERE id = $1 AND user_id = $2`, [
    docId, userId, JSON.stringify(answers),
  ]);
  await query(`UPDATE cases SET updated_at = now() WHERE id = $1`, [caseId]);
  return rows[0].motion_id;
}

/** Merge answer fields into every saved document of the given
 *  motions on one of the user's cases (case-file editing: the
 *  disability file's provider list and release-form details live
 *  in the SSA documents' answers, so an edit applies to all of
 *  them and later stages inherit it). Returns how many documents
 *  were updated. */
export async function updateDocumentsAnswers(
  userId: string,
  caseId: string,
  motionIds: string[],
  patch: Record<string, string>,
): Promise<number> {
  await ensureSchema();
  const rows = await query<{ id: string; answers: Answers }>(
    `SELECT id, answers FROM documents
     WHERE case_id = $1 AND user_id = $2 AND motion_id = ANY($3)`,
    [caseId, userId, motionIds],
  );
  for (const row of rows) {
    const answers = { ...(row.answers || {}), ...patch };
    await query(`UPDATE documents SET answers = $3 WHERE id = $1 AND user_id = $2`, [
      row.id, userId, JSON.stringify(answers),
    ]);
  }
  if (rows.length) {
    await query(`UPDATE cases SET updated_at = now() WHERE id = $1`, [caseId]);
  }
  return rows.length;
}

export async function getDocument(
  userId: string,
  caseId: string,
  docId: string,
): Promise<(CaseDocument & {
  answers: Record<string, string>;
  /** Confirmed-facts bag this document was generated with, or null
   *  for documents saved before the inbox existed. Re-downloads
   *  render from this snapshot, never from live facts. */
  caseFacts: Record<string, string> | null;
}) | null> {
  await ensureSchema();
  const rows = await query<DocRow>(
    `SELECT id, motion_id, motion_name, fee_waiver, answers, created_at, case_facts, label
     FROM documents WHERE id = $1 AND case_id = $2 AND user_id = $3`,
    [docId, caseId, userId],
  );
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    motionId: rows[0].motion_id,
    motionName: rows[0].motion_name,
    feeWaiver: rows[0].fee_waiver,
    label: rows[0].label ?? null,
    createdAt: new Date(rows[0].created_at).toISOString(),
    answers: rows[0].answers || {},
    caseFacts: rows[0].case_facts || null,
  };
}

export async function addDeadline(
  userId: string,
  caseId: string,
  input: { type: string; label: string; dueAt: string },
): Promise<Deadline | null> {
  await ensureSchema();
  if (!(await getOwnedCaseRow(userId, caseId))) return null;
  const rows = await query<DeadlineRow>(
    `INSERT INTO deadlines (case_id, type, label, due_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id, case_id, type, label, due_at, done, created_at`,
    [caseId, input.type, input.label, input.dueAt],
  );
  const d = rows[0];
  return {
    id: d.id, caseId: d.case_id, type: d.type, label: d.label,
    dueAt: String(d.due_at).slice(0, 10), done: d.done,
    createdAt: new Date(d.created_at).toISOString(),
  };
}

export async function setDeadlineDone(
  userId: string,
  caseId: string,
  deadlineId: string,
  done: boolean,
): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `UPDATE deadlines d SET done = $4
     FROM cases c
     WHERE d.id = $1 AND d.case_id = $2 AND c.id = d.case_id AND c.user_id = $3
     RETURNING d.id`,
    [deadlineId, caseId, userId, done],
  );
  return rows.length > 0;
}

export async function deleteDeadline(
  userId: string,
  caseId: string,
  deadlineId: string,
): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `DELETE FROM deadlines d
     USING cases c
     WHERE d.id = $1 AND d.case_id = $2 AND c.id = d.case_id AND c.user_id = $3
     RETURNING d.id`,
    [deadlineId, caseId, userId],
  );
  return rows.length > 0;
}

export async function addComm(
  userId: string,
  caseId: string,
  input: {
    direction: "to_court" | "from_court";
    method: string;
    subject: string;
    body: string;
    sentAt: string;
    responseDeadline: string | null;
    status: string;
  },
): Promise<CommEntry | null> {
  await ensureSchema();
  if (!(await getOwnedCaseRow(userId, caseId))) return null;
  const rows = await query<CommRow>(
    `INSERT INTO comms (case_id, direction, method, subject, body, sent_at,
                        response_deadline, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, case_id, direction, method, subject, body, sent_at,
               response_deadline, status, created_at`,
    [
      caseId, input.direction, input.method, input.subject, input.body,
      input.sentAt, input.responseDeadline, input.status,
    ],
  );
  const c = rows[0];
  return {
    id: c.id, caseId: c.case_id, direction: c.direction, method: c.method,
    subject: c.subject, body: c.body, sentAt: String(c.sent_at).slice(0, 10),
    responseDeadline: c.response_deadline
      ? String(c.response_deadline).slice(0, 10)
      : null,
    status: c.status, createdAt: new Date(c.created_at).toISOString(),
  };
}

/** How the comm log marks an email this app actually sent (see
 *  /api/comms/send): the status starts with this prefix. Entries
 *  the user logs by hand never use it, so the send rate limit can
 *  count real sends only. */
export const APP_SENT_STATUS_PREFIX = 'Sent by email to ';

/** Count emails this app sent for the user in the last `minutes`
 *  minutes — the per-user send rate limit (counted from the comm
 *  log itself; a failed send is never logged, so it never counts). */
export async function countAppSentComms(
  userId: string,
  minutes: number,
): Promise<number> {
  await ensureSchema();
  const rows = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n
     FROM comms cm
     JOIN cases c ON c.id = cm.case_id
     WHERE c.user_id = $1 AND cm.direction = 'to_court'
       AND cm.status LIKE $2
       AND cm.created_at > now() - ($3 || ' minutes')::interval`,
    [userId, `${APP_SENT_STATUS_PREFIX}%`, String(Math.max(1, Math.floor(minutes)))],
  );
  return Number(rows[0]?.n || 0);
}

export async function addWatch(
  userId: string,
  caseId: string,
  input: { portalKey: string; caseNumber: string; partyName: string },
): Promise<Watch | null> {
  await ensureSchema();
  if (!(await getOwnedCaseRow(userId, caseId))) return null;
  const rows = await query<WatchRow>(
    `INSERT INTO watches (case_id, portal_key, case_number, party_name)
     VALUES ($1, $2, $3, $4)
     RETURNING id, case_id, portal_key, case_number, party_name,
               last_checked_at, last_note, created_at`,
    [caseId, input.portalKey, input.caseNumber, input.partyName],
  );
  const w = rows[0];
  return {
    id: w.id, caseId: w.case_id, portalKey: w.portal_key,
    caseNumber: w.case_number, partyName: w.party_name,
    lastCheckedAt: null, lastNote: w.last_note,
    createdAt: new Date(w.created_at).toISOString(),
  };
}

export async function deleteWatch(
  userId: string,
  caseId: string,
  watchId: string,
): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `DELETE FROM watches w
     USING cases c
     WHERE w.id = $1 AND w.case_id = $2 AND c.id = w.case_id AND c.user_id = $3
     RETURNING w.id`,
    [watchId, caseId, userId],
  );
  return rows.length > 0;
}

export async function upsertAppearance(
  userId: string,
  caseId: string,
  input: {
    hearingAt: string | null;
    platform: string;
    joinUrl: string;
    phoneBackup: string;
    remoteStatus: RemoteStatus;
    meetingId?: string;
    passcode?: string;
    dialIn?: string;
    instructions?: string;
  },
): Promise<Appearance | null> {
  await ensureSchema();
  if (!(await getOwnedCaseRow(userId, caseId))) return null;
  const rows = await query<AppearanceRow>(
    `INSERT INTO appearances (case_id, hearing_at, platform, join_url,
                              phone_backup, remote_status, meeting_id, passcode, dial_in, instructions)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, ''), COALESCE($8, ''), COALESCE($9, ''), COALESCE($10, ''))
     ON CONFLICT (case_id) DO UPDATE SET
       hearing_at = EXCLUDED.hearing_at,
       platform = EXCLUDED.platform,
       join_url = EXCLUDED.join_url,
       phone_backup = EXCLUDED.phone_backup,
       remote_status = EXCLUDED.remote_status,
       meeting_id = COALESCE($7, appearances.meeting_id),
       passcode = COALESCE($8, appearances.passcode),
       dial_in = COALESCE($9, appearances.dial_in),
       instructions = COALESCE($10, appearances.instructions),
       updated_at = now()
     RETURNING ${APPEARANCE_COLS}`,
    [
      caseId, input.hearingAt, input.platform, input.joinUrl,
      input.phoneBackup, input.remoteStatus,
      input.meetingId ?? null, input.passcode ?? null, input.dialIn ?? null,
      input.instructions ?? null,
    ],
  );
  return rowToAppearance(rows[0]);
}

/** The case's appearance row, if any (no ownership check — callers
 *  must have verified the case belongs to the user). */
export async function getAppearance(caseId: string): Promise<Appearance | null> {
  await ensureSchema();
  const rows = await query<AppearanceRow>(
    `SELECT ${APPEARANCE_COLS} FROM appearances WHERE case_id = $1`,
    [caseId],
  );
  return rows[0] ? rowToAppearance(rows[0]) : null;
}

/** All watches with their owning case — used ONLY by the cron check,
 *  which records what each check actually established. */
export async function allWatches(): Promise<
  (Watch & { caseTitle: string })[]
> {
  await ensureSchema();
  const rows = await query<WatchRow & { case_title: string }>(
    `SELECT w.id, w.case_id, w.portal_key, w.case_number, w.party_name,
            w.last_checked_at, w.last_note, w.created_at, c.title AS case_title
     FROM watches w JOIN cases c ON c.id = w.case_id
     WHERE EXISTS (SELECT 1 FROM membership_grants g WHERE g.user_id = c.user_id AND g.active
       AND (g.plan = 'lifetime' OR g.valid_until > now()))
     ORDER BY w.created_at ASC`,
  );
  return rows.map((w) => ({
    id: w.id, caseId: w.case_id, portalKey: w.portal_key,
    caseNumber: w.case_number, partyName: w.party_name,
    lastCheckedAt: w.last_checked_at
      ? new Date(w.last_checked_at).toISOString()
      : null,
    lastNote: w.last_note,
    createdAt: new Date(w.created_at).toISOString(),
    caseTitle: w.case_title,
  }));
}

export async function recordWatchCheck(
  watchId: string,
  note: string,
  stampCheckedAt: boolean,
): Promise<void> {
  await ensureSchema();
  if (stampCheckedAt) {
    await query(
      `UPDATE watches SET last_note = $2, last_checked_at = now() WHERE id = $1`,
      [watchId, note],
    );
  } else {
    await query(`UPDATE watches SET last_note = $2 WHERE id = $1`, [
      watchId,
      note,
    ]);
  }
}

/** Every saved document across the user's cases, newest first —
 *  the evidence locker's file list. */
export async function listDocuments(
  userId: string,
): Promise<
  {
    id: string; caseId: string; caseTitle: string; motionId: string;
    motionName: string; feeWaiver: boolean; label: string | null; createdAt: string;
  }[]
> {
  await ensureSchema();
  const rows = await query<{
    id: string; case_id: string; case_title: string; motion_id: string;
    motion_name: string; fee_waiver: boolean; created_at: string; label: string | null;
  }>(
    `SELECT d.id, d.case_id, c.title AS case_title, d.motion_id, d.motion_name,
            d.fee_waiver, d.created_at, d.label
     FROM documents d
     JOIN cases c ON c.id = d.case_id
     WHERE d.user_id = $1
     ORDER BY d.created_at DESC`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    caseTitle: r.case_title,
    motionId: r.motion_id,
    motionName: r.motion_name,
    feeWaiver: r.fee_waiver,
    label: r.label ?? null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

/** All deadlines — open and done — across the user's cases, for the
 *  calendar view. */
export async function allDeadlines(
  userId: string,
): Promise<(Deadline & { caseTitle: string })[]> {
  await ensureSchema();
  const rows = await query<DeadlineRow & { case_title: string }>(
    `SELECT d.id, d.case_id, d.type, d.label, d.due_at, d.done, d.created_at,
            c.title AS case_title
     FROM deadlines d
     JOIN cases c ON c.id = d.case_id
     WHERE c.user_id = $1
     ORDER BY d.due_at ASC`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    type: r.type,
    label: r.label,
    dueAt: String(r.due_at).slice(0, 10),
    done: r.done,
    createdAt: new Date(r.created_at).toISOString(),
    caseTitle: r.case_title,
  }));
}

/** Delete one of the user's own cases. Owned rows (documents,
 *  deadlines, comms, watches, appearances) cascade with it; court
 *  mail is never deleted — it is simply unassigned (ON DELETE
 *  SET NULL on inbound_messages.case_id). */
export async function deleteCase(userId: string, caseId: string): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `DELETE FROM cases WHERE id = $1 AND user_id = $2 RETURNING id`,
    [caseId, userId],
  );
  return rows.length > 0;
}

/** Delete one document from one of the user's own cases. */
export async function deleteDocument(
  userId: string,
  caseId: string,
  docId: string,
): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `DELETE FROM documents d
     USING cases c
     WHERE d.id = $1 AND d.case_id = c.id AND c.id = $2 AND c.user_id = $3
     RETURNING d.id`,
    [docId, caseId, userId],
  );
  return rows.length > 0;
}

/** Rename a document — its display label in the evidence locker
 *  and on the case page. */
export async function renameDocument(
  userId: string,
  caseId: string,
  docId: string,
  label: string,
): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `UPDATE documents d SET label = $4
     FROM cases c
     WHERE d.id = $1 AND d.case_id = c.id AND c.id = $2 AND c.user_id = $3
     RETURNING d.id`,
    [docId, caseId, userId, label],
  );
  return rows.length > 0;
}

// ---- Case timeline events -------------------------------------

interface EventRow {
  id: string; case_id: string; kind: string; title: string; details: string;
  occurred_on: string | Date; occurred_time: string | null; location: string; people: string;
  phone?: string; join_url?: string; source?: string; source_ref?: string | null; done?: boolean;
  created_at: string; updated_at: string;
}
const EVENT_COLS =
  'id, case_id, kind, title, details, occurred_on, occurred_time, location, people, phone, join_url, source, source_ref, done, created_at, updated_at';

function dateOnly(v: string | Date): string {
  if (v instanceof Date) {
    // DATE columns arrive as local-midnight Dates; format without a UTC shift.
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

function rowToEvent(r: EventRow): CaseEvent {
  return {
    id: r.id,
    caseId: r.case_id,
    kind: r.kind,
    title: r.title,
    details: r.details,
    occurredOn: dateOnly(r.occurred_on),
    occurredTime: r.occurred_time || null,
    location: r.location,
    people: r.people,
    phone: r.phone || '',
    joinUrl: r.join_url || '',
    source: r.source || 'user',
    sourceRef: r.source_ref ?? null,
    done: !!r.done,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export interface CaseEventInput {
  kind: string;
  title: string;
  details: string;
  occurredOn: string;
  occurredTime: string | null;
  location: string;
  people: string;
  phone?: string;
  joinUrl?: string;
  source?: string;
  sourceRef?: string | null;
}

export async function addCaseEvent(
  userId: string,
  caseId: string,
  input: CaseEventInput,
): Promise<CaseEvent | null> {
  await ensureSchema();
  if (!(await getOwnedCaseRow(userId, caseId))) return null;
  const rows = await query<EventRow>(
    `INSERT INTO case_events (case_id, user_id, kind, title, details, occurred_on, occurred_time,
                              location, people, phone, join_url, source, source_ref)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING ${EVENT_COLS}`,
    [caseId, userId, input.kind, input.title, input.details, input.occurredOn,
      input.occurredTime, input.location, input.people, input.phone || '',
      input.joinUrl || '', input.source || 'user', input.sourceRef ?? null],
  );
  await query(`UPDATE cases SET updated_at = now() WHERE id = $1`, [caseId]);
  return rows[0] ? rowToEvent(rows[0]) : null;
}

export async function updateCaseEvent(
  userId: string,
  caseId: string,
  eventId: string,
  input: CaseEventInput,
): Promise<CaseEvent | null> {
  await ensureSchema();
  const rows = await query<EventRow>(
    `UPDATE case_events SET kind = $4, title = $5, details = $6, occurred_on = $7,
            occurred_time = $8, location = $9, people = $10,
            phone = COALESCE($11, phone), join_url = COALESCE($12, join_url), updated_at = now()
     WHERE id = $1 AND case_id = $2 AND user_id = $3
     RETURNING ${EVENT_COLS}`,
    [eventId, caseId, userId, input.kind, input.title, input.details, input.occurredOn,
      input.occurredTime, input.location, input.people, input.phone ?? null,
      input.joinUrl ?? null],
  );
  return rows[0] ? rowToEvent(rows[0]) : null;
}

export async function deleteCaseEvent(
  userId: string,
  caseId: string,
  eventId: string,
): Promise<boolean> {
  await ensureSchema();
  const rows = await query<{ id: string }>(
    `DELETE FROM case_events WHERE id = $1 AND case_id = $2 AND user_id = $3 RETURNING id`,
    [eventId, caseId, userId],
  );
  return rows.length > 0;
}

/** Tick a timeline event off (e.g. a call that has been made). */
export async function setCaseEventDone(
  userId: string,
  eventId: string,
  done: boolean,
): Promise<CaseEvent | null> {
  await ensureSchema();
  const rows = await query<EventRow>(
    `UPDATE case_events SET done = $3, updated_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING ${EVENT_COLS}`,
    [eventId, userId, done],
  );
  return rows[0] ? rowToEvent(rows[0]) : null;
}

/** One event the user owns, with its case title. */
export async function getOwnedEvent(
  userId: string,
  eventId: string,
): Promise<(CaseEvent & { caseTitle: string }) | null> {
  await ensureSchema();
  const rows = await query<EventRow & { case_title: string }>(
    `SELECT ${EVENT_COLS.split(', ').map((c) => 'e.' + c).join(', ')}, c.title AS case_title
     FROM case_events e JOIN cases c ON c.id = e.case_id
     WHERE e.id = $1 AND e.user_id = $2`,
    [eventId, userId],
  );
  return rows[0] ? { ...rowToEvent(rows[0]), caseTitle: rows[0].case_title } : null;
}

function localParts(iso: string): { date: string; time: string | null } {
  // Hearing times are stored as timestamps; show them in the user's
  // court time zone is not knowable here, so use the server's local
  // reading of the stored value (the app stores local wall time).
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const time = hh === '00' && mm === '00' ? null : `${hh}:${mm}`;
  return { date: `${y}-${m}-${day}`, time };
}

/** Everything on the user's calendar: deadlines, each case's hearing
 *  (with its join link), and timeline events. */
export async function calendarFeed(userId: string): Promise<CalendarItem[]> {
  await ensureSchema();
  const [deadlines, apps, events] = await Promise.all([
    allDeadlines(userId),
    query<AppearanceRow & { case_title: string }>(
      `SELECT ${APPEARANCE_COLS.split(', ').map((c) => 'a.' + c).join(', ')}, c.title AS case_title
       FROM appearances a JOIN cases c ON c.id = a.case_id
       WHERE c.user_id = $1`,
      [userId],
    ),
    query<EventRow & { case_title: string }>(
      `SELECT ${EVENT_COLS.split(', ').map((c) => 'e.' + c).join(', ')}, c.title AS case_title
       FROM case_events e JOIN cases c ON c.id = e.case_id
       WHERE e.user_id = $1`,
      [userId],
    ),
  ]);
  const items: CalendarItem[] = [];
  const hearingKeys = new Set<string>();
  const appByCase = new Map<string, Appearance>();
  for (const a of apps) {
    const ap = rowToAppearance(a);
    appByCase.set(ap.caseId, ap);
    if (!ap.hearingAt) continue;
    const { date, time } = localParts(ap.hearingAt as string);
    hearingKeys.add(`${ap.caseId}|${date}`);
    items.push({
      id: `hearing-${ap.id}`, source: 'hearing', kind: 'hearing',
      caseId: ap.caseId, caseTitle: a.case_title, title: 'Hearing',
      date, time, done: false, details: ap.instructions,
      joinUrl: ap.joinUrl, platform: ap.platform, meetingId: ap.meetingId,
      passcode: ap.passcode, dialIn: ap.dialIn || ap.phoneBackup, phone: '',
      eventId: null, at: ap.hearingAt,
    });
  }
  for (const d of deadlines) {
    // The hearing itself is already on the calendar with its join link.
    if (d.type === 'hearing_date' && hearingKeys.has(`${d.caseId}|${d.dueAt}`)) continue;
    // A hearing without a time still carries the case's join details.
    const ap = d.type === 'hearing_date' ? appByCase.get(d.caseId) : undefined;
    if (ap) {
      items.push({
        id: `deadline-${d.id}`, source: 'deadline', kind: d.type,
        caseId: d.caseId, caseTitle: d.caseTitle, title: d.label || 'Hearing',
        date: d.dueAt, time: null, done: d.done, details: ap.instructions,
        joinUrl: ap.joinUrl, platform: ap.platform, meetingId: ap.meetingId,
        passcode: ap.passcode, dialIn: ap.dialIn || ap.phoneBackup, phone: '',
        eventId: null, at: null,
      });
      continue;
    }
    items.push({
      id: `deadline-${d.id}`, source: 'deadline', kind: d.type,
      caseId: d.caseId, caseTitle: d.caseTitle, title: d.label || d.type,
      date: d.dueAt, time: null, done: d.done, details: '',
      joinUrl: '', platform: '', meetingId: '', passcode: '', dialIn: '', phone: '',
      eventId: null, at: null,
    });
  }
  for (const r of events) {
    const e = rowToEvent(r);
    items.push({
      id: `event-${e.id}`, source: 'event', kind: e.kind,
      caseId: e.caseId, caseTitle: r.case_title, title: e.title,
      date: e.occurredOn, time: e.occurredTime ? e.occurredTime.slice(0, 5) : null,
      done: e.done, details: e.details, joinUrl: e.joinUrl, platform: '',
      meetingId: '', passcode: '', dialIn: '', phone: e.phone, eventId: e.id, at: null,
    });
  }
  items.sort((x, y) => (x.date + (x.time || '')).localeCompare(y.date + (y.time || '')));
  return items;
}
