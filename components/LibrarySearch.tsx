'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { MotionDef } from '@/lib/motions/types';
import { categorySlug } from '@/lib/library-pages';
import DocIcon from './DocIcon';

/** Library search: matches documents across every category
 *  and links each result to its details page. */
export default function LibrarySearch({ motions }: { motions: MotionDef[] }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!q) return [];
    return motions
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.purpose.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.keywords.some((k) => k.toLowerCase().includes(q)) ||
          m.situations.some((s) => s.toLowerCase().includes(q)),
      )
      .slice(0, 30);
  }, [motions, q]);

  return (
    <div className="libsearch-wrap">
      <div className="field libsearch">
        <label htmlFor="lib-q">Search all documents</label>
        <input
          id="lib-q"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try “eviction”, “custody”, “LLC”, “disability”…"
          autoComplete="off"
        />
      </div>
      {q && (
        results.length ? (
          <ul className="libresults">
            {results.map((m) => (
              <li key={m.id}>
                <Link href={`/library/${categorySlug(m.category)}/${m.id}`}>
                  <DocIcon motion={m} size={30} />
                  <span className="libresult-name">{m.name}</span>
                  <span className="libresult-cat">{m.category}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="fineprint">
            Nothing matches “{query}”. Try a plainer word — or{' '}
            <Link href="/interview">describe your situation</Link> and let the interview match it.
          </p>
        )
      )}
    </div>
  );
}
