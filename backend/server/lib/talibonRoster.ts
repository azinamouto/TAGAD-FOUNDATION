// PSA PSGC directory, retrieved 2026-12-06. No statistical values are imported.
export const TALIBON_PSGC_SOURCE = 'https://psa.gov.ph/classification/psgc/barangays/0701243000';
export const TALIBON_ROSTER = [
  { name: 'Bagacay', code: '0701243001', correspondenceCode: '071243001' },
  { name: 'Balintawak', code: '0701243002', correspondenceCode: '071243002' },
  { name: 'Burgos', code: '0701243006', correspondenceCode: '071243006' },
  { name: 'Busalian', code: '0701243007', correspondenceCode: '071243007' },
  { name: 'Calituban', code: '0701243008', correspondenceCode: '071243008' },
  { name: 'Cataban', code: '0701243009', correspondenceCode: '071243009' },
  { name: 'Guindacpan', code: '0701243010', correspondenceCode: '071243010' },
  { name: 'Magsaysay', code: '0701243013', correspondenceCode: '071243013' },
  { name: 'Mahanay', code: '0701243014', correspondenceCode: '071243014' },
  { name: 'Nocnocan', code: '0701243017', correspondenceCode: '071243017' },
  { name: 'Poblacion', code: '0701243021', correspondenceCode: '071243021' },
  { name: 'Rizal', code: '0701243023', correspondenceCode: '071243023' },
  { name: 'Sag', code: '0701243024', correspondenceCode: '071243024' },
  { name: 'San Agustin', code: '0701243026', correspondenceCode: '071243026' },
  { name: 'San Carlos', code: '0701243027', correspondenceCode: '071243027' },
  { name: 'San Francisco', code: '0701243028', correspondenceCode: '071243028' },
  { name: 'San Isidro', code: '0701243029', correspondenceCode: '071243029' },
  { name: 'San Jose', code: '0701243030', correspondenceCode: '071243030' },
  { name: 'San Pedro', code: '0701243031', correspondenceCode: '071243031' },
  { name: 'San Roque', code: '0701243032', correspondenceCode: '071243032' },
  { name: 'Santo Niño', code: '0701243033', correspondenceCode: '071243033' },
  { name: 'Sikatuna', code: '0701243034', correspondenceCode: '071243034' },
  { name: 'Suba', code: '0701243035', correspondenceCode: '071243035' },
  { name: 'Tanghaligue', code: '0701243036', correspondenceCode: '071243036' },
  { name: 'Zamora', code: '0701243038', correspondenceCode: '071243038' },
];
export const rosterName = (name: string) => name.normalize('NFC').trim().toLocaleLowerCase();

// The original SQL fixtures contained these two identities. Neither name is
// evidence of an alias. Preserve their IDs and never transfer records to a
// different place when the administrator activates the current roster.
type Place = { code: string; name: string };
export function legacySeedPlace(b: Place) {
  return (b.code === 'TLB-TAN' && b.name === 'Tanghaligi') ||
    (b.code === 'TLB-TIL' && b.name === 'Tilmobo');
}

export function currentDirectory<T extends Place>(directory: T[], retain?: (place: T) => boolean) {
  const complete = TALIBON_ROSTER.every(r => directory.some(b =>
    b.code === r.code && rosterName(b.name) === rosterName(r.name)));
  return complete ? directory.filter(b => !legacySeedPlace(b) || retain?.(b)) : directory;
}
