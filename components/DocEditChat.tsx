'use client';

import { useMemo, useRef, useState } from 'react';
import { getMotion } from '@/lib/motions/match';
import type { MotionField } from '@/lib/motions/types';

interface EditField {
  key: string;
  label: string;
  type: string;
  options?: string[];
}

interface Msg {
  who: 'bot' | 'user';
  text: string;
}

const LABEL_OVERRIDES: Record<string, string> = {
  medicalProviderEmails: 'Hospitals and providers',
  medicalSources: 'Medical sources',
  patientInitials: 'Your initials',
  ssnLast4: 'Last 4 of SSN',
  dateOfBirth: 'Date of birth',
  fullName: 'Full name',
  street: 'Street address',
  city: 'City',
  state: 'State',
  zip: 'ZIP code',
  phone: 'Phone',
  email: 'Email',
};

function humanize(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

function shortLabel(f: MotionField): string {
  if (LABEL_OVERRIDES[f.key]) return LABEL_OVERRIDES[f.key];
  const label = f.label.replace(/\s+/g, ' ').trim();
  return label.length > 42 ? `${label.slice(0, 42)}…` : label;
}

/**
 * The document Edit chatbot: it asks what the person wants to
 * change, takes the new answer, saves it to the document, and
 * asks if anything else should change.
 */
export default function DocEditChat({
  caseId,
  docId,
  motionId,
  docName,
  answers,
  onDone,
}: {
  caseId: string;
  docId: string;
  motionId: string;
  docName: string;
  answers: Record<string, string>;
  onDone: () => void;
}) {
  const fields = useMemo<EditField[]>(() => {
    const motion = getMotion(motionId);
    const out: EditField[] = [];
    const seen = new Set<string>();
    for (const f of motion?.fields || []) {
      seen.add(f.key);
      out.push({ key: f.key, label: shortLabel(f), type: f.type || 'text', options: f.options });
    }
    for (const key of Object.keys(answers)) {
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, label: LABEL_OVERRIDES[key] || humanize(key), type: 'text' });
    }
    return out;
  }, [motionId, answers]);

  const [msgs, setMsgs] = useState<Msg[]>([
    { who: 'bot', text: `What do you want to change in ${docName}?` },
  ]);
  const [current, setCurrent] = useState<Record<string, string>>({ ...answers });
  const [picking, setPicking] = useState<EditField | null>(null);
  const [draft, setDraft] = useState('');
  const [lines, setLines] = useState<string[]>(['']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  function push(m: Msg) {
    setMsgs((prev) => [...prev, m]);
    requestAnimationFrame(() => {
      threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight });
    });
  }

  function pickField(f: EditField) {
    setPicking(f);
    setError(null);
    push({ who: 'user', text: f.label });
    const now = (current[f.key] || '').trim();
    push({
      who: 'bot',
      text: now
        ? `It says: ${now.length > 220 ? `${now.slice(0, 220)}…` : now} — what should it say instead?`
        : 'That is blank right now. What should it say?',
    });
    if (f.type === 'list') {
      const existing = (current[f.key] || '').split(/\r?\n/).filter((l) => l.trim());
      setLines(existing.length ? existing : ['']);
    } else {
      setDraft(current[f.key] || '');
    }
  }

  async function save(value: string) {
    if (!picking) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/documents/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId, docId, key: picking.key, value }),
      });
      const out = await res.json().catch(() => null);
      if (!res.ok) {
        setError(out?.message || out?.error || 'That change could not be saved.');
        return;
      }
      push({ who: 'user', text: value || '(blank)' });
      setCurrent({ ...current, [picking.key]: value });
      setPicking(null);
      push({ who: 'bot', text: 'Saved. Anything else you want to change?' });
    } catch {
      setError('That change could not be saved — check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="editchat" ref={threadRef}>
        {msgs.map((m, i) => (
          <p key={i} className={m.who === 'bot' ? 'qbubble' : 'edituser'}>
            {m.text}
          </p>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {!picking ? (
        <>
          <div className="badgerail" role="group" aria-label="What to change">
            {fields.map((f) => (
              <button key={f.key} type="button" className="badge" onClick={() => pickField(f)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="choices">
            <button type="button" className="btn primary" onClick={onDone}>
              Done
            </button>
          </div>
        </>
      ) : picking.type === 'list' ? (
        <>
          {lines.map((line, i) => (
            <div className="field" key={i}>
              <input
                type="text"
                value={line}
                placeholder="One per line"
                onChange={(e) => setLines(lines.map((l, j) => (j === i ? e.target.value : l)))}
              />
            </div>
          ))}
          <div className="choices">
            <button type="button" className="btn" onClick={() => setLines([...lines, ''])}>
              + Add another
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={saving}
              onClick={() => save(lines.map((l) => l.trim()).filter(Boolean).join('\n'))}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setPicking(null)}>
              Cancel
            </button>
          </div>
        </>
      ) : picking.options && picking.options.length ? (
        <div className="badgerail" role="group" aria-label="Choose the new answer">
          {picking.options.map((o) => (
            <button key={o} type="button" className="badge" disabled={saving} onClick={() => save(o)}>
              {o}
            </button>
          ))}
          <button type="button" className="btn ghost" onClick={() => setPicking(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <div className="field">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save(draft.trim());
              }}
            />
          </div>
          <div className="choices">
            <button type="button" className="btn primary" disabled={saving} onClick={() => save(draft.trim())}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setPicking(null)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}
