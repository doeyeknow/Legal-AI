'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from './icons';

/**
 * Homepage hero rotator: cycles the four headline features —
 * starting a business, court motions, the disability
 * manager, and automated records emails. Auto-advances only
 * when motion is welcome and the hero is on screen; picking
 * a feature stops the rotation. All copy is in the DOM.
 */

interface Feature {
  icon: IconName;
  tab: string;
  headline: string;
  body: string;
  points: string[];
  cta: string;
  href: string;
}

const FEATURES: Feature[] = [
  {
    icon: 'files',
    tab: 'Start a business',
    headline: 'Start a business or nonprofit, step by step.',
    body:
      'Articles of Organization, an Operating Agreement, and an EIN worksheet for an LLC — or nonprofit Articles with 501(c)(3) language, Bylaws, and the Form 1023 worksheet. Finish the Articles and a case file opens with the remaining documents and your state’s filing steps.',
    points: ['LLC Articles + Operating Agreement', 'Nonprofit Articles + Bylaws', 'EIN and Form 1023 worksheets', 'State filing steps in your case file'],
    cta: 'Start my business',
    href: '/interview?motion=llc-articles-of-organization',
  },
  {
    icon: 'gavel',
    tab: 'Court motions',
    headline: 'Court motions for the situation you are in.',
    body:
      'Continuances, custody and support changes, eviction stays, appeals, and hundreds more — matched from your plain-English description, answered one question at a time, and delivered as a filing-ready PDF with your court’s next steps.',
    points: ['365 documents in 20 categories', 'Plain-English matching interview', 'Free fee-waiver form', 'Your court’s filing steps included'],
    cta: 'Find my motion',
    href: '/interview',
  },
  {
    icon: 'folder',
    tab: 'Disability manager',
    headline: 'A disability manager that tracks every stage.',
    body:
      'The disability case file follows the Social Security steps — application, reconsideration, ALJ hearing, Appeals Council — with your 60-day appeal deadline computed from the denial date. No court features where they don’t belong.',
    points: ['Application worksheet & checklist', 'Appeal letters for every stage', '60-day deadlines computed for you', 'SSA steps, not court filing'],
    cta: 'Open my disability file',
    href: '/interview?motion=ssa-application-worksheet',
  },
  {
    icon: 'mail',
    tab: 'Automated emails',
    headline: 'Medical-records emails, sent for you.',
    body:
      'List your hospitals, clinics, and doctors. The disability manager finds each provider’s email — or the hospital’s medical-records email — attaches your signed release of information, and sends the request from your platform inbox address. Replies come back to your case.',
    points: ['Provider emails found automatically', 'Hospital records email as fallback', 'Your signed release attached', 'Replies land in your inbox'],
    cta: 'Request my records',
    href: '/interview?motion=ssa-application-worksheet',
  },
];

const AUTO_MS = 5200;

export default function HeroRotator() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useRef(true);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setAuto(true);
    const el = rootRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => { inView.current = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const t = window.setInterval(() => {
      if (!inView.current || document.hidden) return;
      setActive((a) => (a + 1) % FEATURES.length);
    }, AUTO_MS);
    return () => window.clearInterval(t);
  }, [auto]);

  const go = (i: number) => {
    setAuto(false);
    setActive((i + FEATURES.length) % FEATURES.length);
  };

  const f = FEATURES[active];

  return (
    <div className="herorot" ref={rootRef}>
      <div className="herorot-copy" key={`c${active}`}>
        <p className="herorot-kicker">
          <Icon name={f.icon} size={16} /> {f.tab}
        </p>
        <p className="herorot-head">{f.headline}</p>
        <p className="herorot-body">{f.body}</p>
        <div className="herobtns">
          <Link className="btn primary big" href={f.href}>{f.cta}</Link>
          <a className="btn ghost big" href="#pricing">See pricing and plans</a>
        </div>
      </div>
      <div className="herorot-card" aria-hidden="true">
        <span className="herorot-graphic" key={`g${active}`}>
          <Icon name={f.icon} size={150} />
        </span>
        <p className="herorot-cardtitle">
          <Icon name={f.icon} size={18} /> {f.tab}
        </p>
        <ul key={`p${active}`}>
          {f.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="herorot-cardfoot">Free interview · $5 per finished document</p>
      </div>
      <div className="herorot-tabs" role="tablist" aria-label="Featured tools">
        {FEATURES.map((s, i) => (
          <button
            key={s.tab}
            type="button"
            role="tab"
            aria-selected={i === active}
            className={`herorot-tab${i === active ? ' on' : ''}`}
            onClick={() => go(i)}
          >
            {s.tab}
            {i === active && auto && (
              <span className="herorot-timer" style={{ animationDuration: `${AUTO_MS}ms` }} key={active} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
