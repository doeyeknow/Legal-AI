import { Icon, CATEGORY_ICONS, type IconName } from './icons';
import type { MotionDef } from '@/lib/motions/types';

/**
 * A unique icon for one specific document: the motif is
 * chosen from what the document does, and its color and
 * dot pattern are seeded from the document id, so every
 * document carries its own mark. The same icon appears in
 * the library, on the document's details page, and on its
 * dashboard folder and file rows.
 */

const MOTIFS: [RegExp, IconName][] = [
  // Specific document types first, so the icon names the
  // document itself (copyright gets the ©, a patent gets
  // the bulb, a deed gets the sealed deed).
  [/copyright|dmca|takedown/, 'copyright'],
  [/patent|invention|provisional/, 'bulb'],
  [/trademark/, 'trademark'],
  [/license|licensing|permit|notary|cosmetolog|barber|real estate license|food truck|seller/, 'badge'],
  [/deed|title.*transfer|quitclaim|warranty deed/, 'deed'],
  [/disability|ssa|social security|medical|hipaa|healthcare|health care/, 'medical'],
  [/nonprofit|501/, 'heart'],
  [/llc|business|articles|operating|bylaws|ein|incorporat|dba/, 'briefcase'],
  [/will|codicil|estate|probate|guardian|power of attorney/, 'scroll'],
  [/vehicle|car title|title.*vehicle|traffic|ticket|driving/, 'car'],
  [/lease|roommate|rent|landlord|tenant|evict|deposit/, 'key'],
  [/house|home|property|foreclos/, 'house'],
  [/custody|visitation|parent|child|support|divorce|family/, 'people'],
  [/debt|collect|garnish|judgment|enforc|lien|money|fee waiver|payment|settlement|credit/, 'wallet'],
  [/protect|restrain|harass|abuse|safety/, 'shieldCheck'],
  [/criminal|suppress|dismiss.*charge|sentence|convict|probation|bail/, 'shield'],
  [/summary judgment|verdict|trial/, 'gavel'],
  [/appeal|review|reconsider/, 'arrowUpCircle'],
  [/letter|notice|demand|validation|dispute|cease/, 'mail'],
  [/continu|postpone|extend|deadline|stay|emergency/, 'clock'],
  [/discovery|subpoena|evidence|records|search/, 'search'],
  [/amend|correct|modify|change/, 'pencil'],
  [/contract|agreement|nda|partnership|promissory|bill of sale/, 'deed'],
  [/small claims|complaint|initiat|petition/, 'filePlus'],
  [/admin|agency|board/, 'flag'],
];

function hashOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function docMotif(motion: Pick<MotionDef, 'id' | 'name' | 'category' | 'keywords'>): IconName {
  const hay = `${motion.id} ${motion.name} ${motion.keywords.join(' ')}`.toLowerCase();
  for (const [re, icon] of MOTIFS) {
    if (re.test(hay)) return icon;
  }
  return CATEGORY_ICONS[motion.category] || 'doc';
}

export default function DocIcon({
  motion,
  size = 34,
}: {
  motion: Pick<MotionDef, 'id' | 'name' | 'category' | 'keywords'>;
  size?: number;
}) {
  const h = hashOf(motion.id);
  const hue = h % 360;
  const dots = [0, 1, 2].map((i) => ((h >> (i * 5)) % 3) + 1);
  return (
    <span
      className="docicon"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background: `hsl(${hue} 42% 20%)`,
        borderColor: `hsl(${hue} 55% 45%)`,
        color: `hsl(${hue} 80% 78%)`,
      }}
    >
      <Icon name={docMotif(motion)} size={Math.round(size * 0.58)} />
      <span className="docicon-dots">
        {dots.map((d, i) => (
          <span key={i} style={{ opacity: 0.35 + d * 0.2 }} />
        ))}
      </span>
    </span>
  );
}
