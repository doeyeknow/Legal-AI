'use client';

import type { ProfileInfo } from '@/lib/profile';

/** Profile family sections: children (name + birthday)
 *  and a significant other. Used on the account page and
 *  in the interview's subject card; the values prefill
 *  matching document questions. */
export default function ProfileFamily({
  value,
  onChange,
  idPrefix,
}: {
  value: ProfileInfo;
  onChange: (p: ProfileInfo) => void;
  idPrefix: string;
}) {
  const children = value.children || [];
  const so = value.significantOther || { name: '', dateOfBirth: '', relationship: '' };
  const setChild = (i: number, patch: Partial<{ name: string; dateOfBirth: string }>) =>
    onChange({ ...value, children: children.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  return (
    <>
      <h4>Children</h4>
      <p className="fineprint">
        Add each child and their birthday. Documents that ask about your children start with
        these filled in.
      </p>
      {children.map((c, i) => (
        <div className="formgrid" key={i}>
          <div className="field">
            <label htmlFor={`${idPrefix}-child-${i}-name`}>Child {i + 1} — full name</label>
            <input
              id={`${idPrefix}-child-${i}-name`}
              value={c.name}
              onChange={(e) => setChild(i, { name: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-child-${i}-dob`}>Birthday</label>
            <input
              id={`${idPrefix}-child-${i}-dob`}
              type="date"
              value={c.dateOfBirth}
              onChange={(e) => setChild(i, { dateOfBirth: e.target.value })}
            />
          </div>
          <div className="field">
            <button
              type="button"
              className="btn ghost"
              onClick={() => onChange({ ...value, children: children.filter((_, j) => j !== i) })}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <div className="choices">
        <button
          type="button"
          className="btn"
          disabled={children.length >= 10}
          onClick={() => onChange({ ...value, children: [...children, { name: '', dateOfBirth: '' }] })}
        >
          + Add a child
        </button>
      </div>

      <h4>Significant other</h4>
      <p className="fineprint">
        Optional. Family documents start with this name filled in where a spouse or partner is
        asked for — you can always change it.
      </p>
      <div className="formgrid">
        <div className="field">
          <label htmlFor={`${idPrefix}-so-name`}>Full name</label>
          <input
            id={`${idPrefix}-so-name`}
            value={so.name}
            onChange={(e) => onChange({ ...value, significantOther: { ...so, name: e.target.value } })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-so-rel`}>Relationship</label>
          <input
            id={`${idPrefix}-so-rel`}
            value={so.relationship}
            placeholder="Spouse, partner…"
            onChange={(e) => onChange({ ...value, significantOther: { ...so, relationship: e.target.value } })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-so-dob`}>Birthday</label>
          <input
            id={`${idPrefix}-so-dob`}
            type="date"
            value={so.dateOfBirth}
            onChange={(e) => onChange({ ...value, significantOther: { ...so, dateOfBirth: e.target.value } })}
          />
        </div>
      </div>
    </>
  );
}
