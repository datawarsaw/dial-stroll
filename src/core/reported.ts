/**
 * Which rows of Overture Maps Places are a shop of a watch brand itself. A name search also finds
 * Tudor pubs, repair benches and dealers that merely list the brand. Used by scripts/build-reported.ts.
 */
const BRANDS: Record<string, string> = {
  'Audemars Piguet': 'audemars piguet',
  'Grand Seiko': 'grand seiko',
  'Hublot': 'hublot',
  'IWC': 'iwc',
  'Jaeger-LeCoultre': 'jaeger[- ]le ?coultre',
  'Panerai': '(officine )?panerai',
  'Patek Philippe': 'patek philippe',
  'Richard Mille': 'richard mille',
  'Rolex': 'rolex',
  'Tudor': 'tudor',
  'Vacheron Constantin': 'vacheron constantin',
}

const SHOP = new Set(['watch_store', 'jewelry_store', 'luxury_store', 'boutique', 'accessories_store', 'fashion_accessories_store'])
const OWN = String.raw`( ?(sa|watches?|boutique|flagship|store|shop|salons?|house|schaffhausen|gen[eè]ve)\b| ?[-–|,@(]|$)`
const NOT_A_SHOP = /service|repair|corporate|office|headquarters|museum|pre-?owned|second ?hand/i

/** Scores are relative, not a probability. At this one most reports matched a known shop when tested. */
const CONFIDENCE = 0.77

export function reportedBrand(row: Record<string, string>): string | null {
  const name = row.name ?? ''
  if (!SHOP.has(row.category_primary) || !(Number(row.confidence) >= CONFIDENCE) || NOT_A_SHOP.test(name)) return null
  if (/closed/.test(row.operating_status ?? '') || !(row.licenses ?? '').split('|').every((l) => l === 'CDLA-Permissive-2.0')) return null
  for (const [brand, spelling] of Object.entries(BRANDS)) {
    if (new RegExp(`^(boutique |the )?(${spelling})${OWN}`, 'i').test(name) || new RegExp(`\\b(${spelling}) boutique\\b`, 'i').test(name)) return brand
  }
  return null
}
