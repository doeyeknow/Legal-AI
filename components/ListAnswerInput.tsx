'use client';

import { useEffect, useRef } from 'react';
import { Icon } from './icons';

/** Multi-item answer entry: one single-line input per item, with
 *  a plus button to add another line. The parent stores the
 *  items joined by newlines, so documents and saved answers keep
 *  the same shape the old textarea produced. */
export default function ListAnswerInput({
  items,
  onChange,
  ariaLabel,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  ariaLabel: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focusIdx = useRef<number | null>(null);
  const safe = items.length ? items : [''];

  useEffect(() => {
    if (focusIdx.current !== null) {
      refs.current[focusIdx.current]?.focus();
      focusIdx.current = null;
    }
  });

  function update(i: number, value: string) {
    const next = [...safe];
    next[i] = value;
    onChange(next);
  }

  function add() {
    const last = safe.length - 1;
    if (!safe[last].trim()) {
      refs.current[last]?.focus();
      return;
    }
    focusIdx.current = safe.length;
    onChange([...safe, '']);
  }

  function remove(i: number) {
    const next = safe.filter((_, j) => j !== i);
    onChange(next.length ? next : ['']);
  }

  return (
    <div className="listanswer">
      {safe.map((item, i) => (
        <div className="listanswer-row" key={i}>
          <input
            ref={(el) => { refs.current[i] = el; }}
            value={item}
            onChange={(e) => update(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder={i === 0 ? 'Type the first item…' : 'Type another item…'}
            aria-label={`${ariaLabel}, item ${i + 1}`}
          />
          {safe.length > 1 && (
            <button
              type="button"
              className="listanswer-remove"
              aria-label={`Remove item ${i + 1}`}
              title="Remove this item"
              onClick={() => remove(i)}
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
      ))}
      <button type="button" className="listanswer-add" onClick={add}>
        <span aria-hidden="true">+</span> Add another
      </button>
    </div>
  );
}
