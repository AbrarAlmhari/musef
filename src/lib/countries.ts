/**
 * Numbers that reach an ambulance, checked on 24 December 2026.
 * Only countries confirmed by an official national source are listed.
 */
export interface Country {
  code: string;
  ambulance: string;
  /** A second official number that also reaches an ambulance. */
  other?: string;
  source: string;
}

export const COUNTRIES: Country[] = [
  { code: 'SA', ambulance: '997', other: '911', source: 'https://www.srca.org.sa/ar/ContactUs' },
  { code: 'AE', ambulance: '998', source: 'https://u.ae/en/information-and-services/justice-safety-and-the-law' },
  { code: 'KW', ambulance: '112', source: 'http://www.moi.gov.kw/main/' },
  { code: 'QA', ambulance: '999', source: 'https://www.hamad.qa/EN/Hospitals-and-services/Ambulance-Service' },
  { code: 'BH', ambulance: '999', source: 'https://www.bahrain.bh/new/en/emergency-med_en.html' },
  { code: 'IN', ambulance: '112', other: '108', source: 'https://www.mha.gov.in/emergency-response-support-system-erss' },
  { code: 'GB', ambulance: '999', other: '112', source: 'https://www.londonambulance.nhs.uk/calling-us/calling-999/' },
  { code: 'FR', ambulance: '15', other: '112', source: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F33954?lang=en' },
  { code: 'DE', ambulance: '112', source: 'https://gesund.bund.de/en/erste-hilfe' },
  { code: 'US', ambulance: '911', source: 'https://www.911.gov/calling-911/' },
  { code: 'CA', ambulance: '911', source: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/settle-canada/driving.html' },
  { code: 'AU', ambulance: '000', source: 'https://www.healthdirect.gov.au/calling-triple-zero' },
];

/** 112 works on many mobile networks, but not everywhere. The screen says so. */
export const OTHER: Country = { code: 'XX', ambulance: '112', source: 'https://digital-strategy.ec.europa.eu/en/policies/112' };

export const findCountry = (code: string): Country => COUNTRIES.find((c) => c.code === code) ?? OTHER;

export const countryName = (code: string, lang: 'ar' | 'en', other: string): string =>
  code === 'XX' ? other : (new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code);
