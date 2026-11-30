'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from './icons';

interface Slide {
  title: string;
  line: string;
  href: string;
  cta: string;
  icon: IconName;
  image: string;
}

const SLIDES: Slide[] = [
  {
    title: 'Start a business',
    line: 'Pick a business type — every document lands in one case file.',
    href: '/library/business-and-nonprofit',
    cta: 'Start a business',
    icon: 'briefcase',
    image: '/library/hero?title=Start%20a%20business&category=Business%20%26%20Nonprofit&v=3',
  },
  {
    title: 'Help with court matters',
    line: 'Motions and filings, prepared from plain-English answers.',
    href: '/library/general-civil',
    cta: 'See court documents',
    icon: 'gavel',
    image: '/library/hero?title=Court%20matters&category=General%20Civil&v=3',
  },
  {
    title: 'Apply for a license',
    line: 'Licensing packets prepared and ready to submit.',
    href: '/library/licensing-packets',
    cta: 'See licensing packets',
    icon: 'badge',
    image: '/library/hero?title=Licensing%20packets&category=Licensing%20Packets&v=3',
  },
  {
    title: 'Disability Case Management',
    line: 'SSA documents, deadlines, and medical-records requests handled.',
    href: '/library/disability-ssa',
    cta: 'See disability case management',
    icon: 'medical',
    image: '/library/hero?title=Disability%20Case%20Management&category=Disability%20(SSA)&v=3',
  },
  {
    title: 'Case manager',
    line: 'Documents, deadlines, court mail, and next steps in one place.',
    href: '/dashboard',
    cta: 'Open case manager',
    icon: 'folder',
    image: '/library/hero?title=Case%20manager&category=quikForm&v=3',
  },
];

export default function HeroSlides() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setActive((a) => (a + 1) % SLIDES.length), 5200);
    return () => clearInterval(t);
  }, []);
  const slide = SLIDES[active];
  return (
    <div className="heroslides">
      <Link href={slide.href} className="heroslide" data-ripple key={active}>
        <img src={slide.image} alt={slide.title} width={1200} height={630} loading="eager" decoding="async" />
        <span className="heroslide-copy">
          <span className="heroslide-title">
            <Icon name={slide.icon} size={18} /> {slide.title}
          </span>
          <span className="heroslide-line">{slide.line}</span>
          <span className="heroslide-cta">{slide.cta} →</span>
        </span>
      </Link>
      <div className="herodots" role="tablist" aria-label="Featured topics">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-label={s.title}
            className={i === active ? 'on' : ''}
            onClick={() => setActive(i)}
          />
        ))}
      </div>
    </div>
  );
}
