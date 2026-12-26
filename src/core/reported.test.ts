import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reportedBrand } from './reported.ts'

test('a reported place is kept only when it is a shop of the brand itself', () => {
  const row = { name: 'IWC Schaffhausen Boutique', category_primary: 'watch_store', confidence: '0.9', operating_status: 'open', licenses: 'CDLA-Permissive-2.0' }
  assert.equal(reportedBrand(row), 'IWC')
  assert.equal(reportedBrand({ ...row, name: 'Corner Jeweller - Hublot Boutique' }), 'Hublot')
  assert.equal(reportedBrand({ ...row, name: 'Corner Jeweller, Hublot dealer' }), null)
  assert.equal(reportedBrand({ ...row, name: 'IWC Service Centre' }), null)
  assert.equal(reportedBrand({ ...row, name: 'Tudor Rose' }), null)
  assert.equal(reportedBrand({ ...row, category_primary: 'pub' }), null)
  assert.equal(reportedBrand({ ...row, confidence: '0.5' }), null)
  assert.equal(reportedBrand({ ...row, confidence: '' }), null)
  assert.equal(reportedBrand({ ...row, operating_status: 'permanently_closed' }), null)
  assert.equal(reportedBrand({ ...row, licenses: 'Apache-2.0|CDLA-Permissive-2.0' }), null)
})
