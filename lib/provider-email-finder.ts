// Automatic provider-email lookup for disability records
// requests (server-only). For each listed provider without
// a listed email, search the public web for the provider's
// medical-records contact; when no provider email is
// found, fall back to the hospital's medical-records /
// health-information email. Only addresses actually
// published on a fetched page are returned — an address
// is never guessed, because the request carries a signed
// health-information release.

import type { RecordsProvider } from './disability-case';

export interface ResolvedProvider {
  name: string;
  email: string;
  /** 'listed' = the applicant supplied it; 'found' = a
   *  provider email published on the web; 'records' = a
   *  hospital medical-records email found as the
   *  fallback; '' = not found. */
  source: 'listed' | 'found' | 'records' | '';
  /** The applicant's listed line (city, dates, condition), carried through for the release form. */
  hint?: string;
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const RECORDS_WORDS = /(medical.?records|records|health.?information|him|roi|release)/i;
const BAD_LOCAL = /^(noreply|no-reply|donotreply|example|test|webmaster|abuse|postmaster)$/i;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

async function fetchText(url: string, timeoutMs = 6000): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html,text/plain' },
      signal: ctl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return '';
    const text = await res.text();
    return text.slice(0, 400_000);
  } catch {
    return '';
  } finally {
    clearTimeout(t);
  }
}

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/** Result URLs + snippet text from web searches across
 *  several engines (any one may refuse datacenter
 *  requests). Bing result links are redirect-wrapped;
 *  the real URL rides in the u= parameter, base64. */
async function searchWeb(query: string): Promise<{ urls: string[]; text: string }> {
  const urls: string[] = [];
  let text = '';
  const push = (u: string) => {
    if (!u || /bing\.com|microsoft\.com|duckduckgo\.com|brave\.com|yandex\./.test(u)) return;
    if (!urls.includes(u)) urls.push(u);
  };
  const bing = await fetchText(
    `https://www.bing.com/search?cc=us&setlang=en-us&q=${encodeURIComponent(query)}`,
    5000,
  );
  if (bing) {
    text += bing;
    for (const m of bing.matchAll(/u=a1([A-Za-z0-9+/=_-]+)/g)) {
      try {
        push(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
      } catch {
        // skip malformed redirect links
      }
      if (urls.length >= 6) break;
    }
  }
  if (urls.length < 3) {
    const ddg = await fetchText(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      5000,
    );
    if (ddg) {
      text += ddg;
      for (const m of ddg.matchAll(/uddg=([^&"']+)/g)) {
        try {
          push(decodeURIComponent(m[1]));
        } catch {
          // skip malformed result links
        }
        if (urls.length >= 6) break;
      }
    }
  }
  if (urls.length < 3) {
    const brave = await fetchText(
      `https://search.brave.com/search?q=${encodeURIComponent(query)}`,
      5000,
    );
    if (brave) {
      text += brave;
      for (const m of brave.matchAll(/href="(https?:\/\/[^"]+)"/g)) {
        push(decodeHtml(m[1]));
        if (urls.length >= 6) break;
      }
    }
  }
  return { urls, text };
}

/** Likely records/contact pages on a result's own site. */
function sitePages(url: string): string[] {
  try {
    const u = new URL(url);
    const base = `${u.protocol}//${u.hostname}`;
    return [
      url,
      `${base}/medical-records`,
      `${base}/patients/medical-records`,
      `${base}/medical-records-request`,
      `${base}/contact`,
      `${base}/contact-us`,
    ];
  } catch {
    return [url];
  }
}

function emailsIn(text: string): string[] {
  const found = new Set<string>();
  const plain = text
    .replace(/\s*\[at\]\s*/gi, '@')
    .replace(/\s*\(at\)\s*/gi, '@')
    .replace(/\s+at\s+/gi, '@')
    .replace(/\s*\[dot\]\s*/gi, '.')
    .replace(/\s*\(dot\)\s*/gi, '.');
  for (const m of plain.matchAll(EMAIL_RE)) {
    const email = m[0].toLowerCase();
    const local = email.split('@')[0];
    if (BAD_LOCAL.test(local)) continue;
    if (/\.(png|jpg|jpeg|gif|svg|css|js)$/.test(email)) continue;
    found.add(email);
  }
  return [...found];
}

function scoreEmail(email: string, pageUrl: string): number {
  const [local, domain] = email.split('@');
  let score = 0;
  if (RECORDS_WORDS.test(local)) score += 10;
  if (/records|him|roi/.test(local)) score += 5;
  try {
    const host = new URL(pageUrl).hostname.replace(/^www\./, '');
    if (domain === host || domain.endsWith(`.${host}`) || host.endsWith(domain)) {
      score += 4;
    }
  } catch {
    // unparseable page URL: no domain bonus
  }
  if (/(info|contact|office|admin|support)/.test(local)) score += 1;
  return score;
}

/** Search one query, check the result text and the top
 *  pages, and return the best-scoring published email,
 *  or ''. Pages are fetched in parallel so one slow site
 *  cannot stall the lookup. */
async function findEmailForQuery(
  query: string,
  recordsOnly: boolean,
): Promise<string> {
  const { urls, text } = await searchWeb(query);
  let best = '';
  let bestScore = -1;
  const consider = (email: string, pageUrl: string) => {
    const local = email.split('@')[0];
    if (recordsOnly && !RECORDS_WORDS.test(local)) return;
    const score = scoreEmail(email, pageUrl);
    if (score > bestScore) {
      best = email;
      bestScore = score;
    }
  };
  for (const email of emailsIn(text)) consider(email, '');
  const targets = urls.slice(0, 3).flatMap(sitePages).slice(0, 10);
  const pages = await Promise.all(
    targets.map(async (url) => ({ url, page: await fetchText(url, 4500) })),
  );
  for (const { url, page } of pages) {
    if (!page) continue;
    for (const email of emailsIn(page)) consider(email, url);
  }
  return best;
}

/** Resolve one provider: listed email wins; otherwise a
 *  published provider email; otherwise the hospital
 *  medical-records email. '' when nothing is found. */
export async function resolveProviderEmail(
  provider: RecordsProvider,
  state: string,
): Promise<ResolvedProvider> {
  if (provider.email) {
    return { name: provider.name, email: provider.email, source: 'listed', hint: provider.hint };
  }
  const hint = (provider.hint || provider.name).slice(0, 120);
  const place = state ? ` ${state}` : '';
  const found = await findEmailForQuery(
    `${hint}${place} medical records contact email`,
    false,
  );
  if (found) return { name: provider.name, email: found, source: 'found', hint: provider.hint };
  const records = await findEmailForQuery(
    `${provider.name}${place} hospital medical records department email`,
    true,
  );
  if (records) {
    return { name: provider.name, email: records, source: 'records', hint: provider.hint };
  }
  return { name: provider.name, email: '', source: '', hint: provider.hint };
}

export async function resolveProviderEmails(
  providers: RecordsProvider[],
  state: string,
): Promise<ResolvedProvider[]> {
  const list = providers.slice(0, 20);
  const out: ResolvedProvider[] = new Array(list.length);
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const i = next++;
      out[i] = await resolveProviderEmail(list[i], state);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  return out;
}
