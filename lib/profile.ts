// Shared account-profile shape: the basic info the court forms need.
// Client-safe (no server imports) — used by the account page, the
// interview prefill, and the auth API. Email lives on the account
// itself, not in this profile block.

export interface ProfileChild {
  name: string;
  dateOfBirth: string;
}

export interface SignificantOther {
  name: string;
  dateOfBirth: string;
  relationship: string;
}

export interface ProfileInfo {
  fullName: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  /** The account holder's birthday (YYYY-MM-DD), used to
   *  prefill date-of-birth questions. */
  dateOfBirth: string;
  /** Children with birthdays, used to prefill the
   *  interview's children questions. */
  children: ProfileChild[];
  significantOther: SignificantOther;
}

export const EMPTY_PROFILE: ProfileInfo = {
  fullName: '',
  street: '',
  city: '',
  state: '',
  zip: '',
  phone: '',
  dateOfBirth: '',
  children: [],
  significantOther: { name: '', dateOfBirth: '', relationship: '' },
};

export interface ProfileFieldDef {
  key: 'fullName' | 'street' | 'city' | 'state' | 'zip' | 'phone' | 'dateOfBirth';
  label: string;
  autoComplete?: string;
  full?: boolean;
  type?: 'date';
}

export const PROFILE_FIELDS: ProfileFieldDef[] = [
  { key: 'fullName', label: 'Full legal name', autoComplete: 'name', full: true },
  { key: 'street', label: 'Street address', autoComplete: 'street-address', full: true },
  { key: 'city', label: 'City', autoComplete: 'address-level2' },
  { key: 'state', label: 'State', autoComplete: 'address-level1' },
  { key: 'zip', label: 'ZIP code', autoComplete: 'postal-code' },
  { key: 'phone', label: 'Phone number', autoComplete: 'tel' },
  { key: 'dateOfBirth', label: 'Your birthday', autoComplete: 'bday', type: 'date' },
];

/** One-line mailing address for the PDF signature block, composed
 *  from the discrete profile parts: "123 Main St, Taos, NM 87571". */
export function composeAddress(p: {
  street: string;
  city: string;
  state: string;
  zip: string;
}): string {
  const stateZip = [p.state, p.zip]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(' ');
  return [p.street, p.city, stateZip]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(', ');
}
