// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SummaryCard from '../../../../src/components/SummaryCard.vue'

describe('SummaryCard', () => {
  it('affiche les totaux, commissions et variante visuelle', () => {
    const summary = mount(SummaryCard, {
      props: {
        commissionDetail: 'Taux personnalise',
        commissionLabelSuffix: ' artisan',
        title: 'Synthese',
        totalArticles: 3,
        totalCb: 24,
        totalCheque: 0,
        totalCommission: 1.2,
        totalEspece: 8,
        totalMontant: 32,
        variant: 'success',
      },
    })

    expect(summary.text()).toContain('Synthese')
    expect(summary.text()).toContain('32,00')
    expect(summary.get('.stat-value-espece').text()).toMatch(/8,00\s*€/)
    expect(summary.get('.stat-value-cheque').text()).toMatch(/0,00\s*€/)
    expect(summary.text()).toContain('Commission artisan')
    expect(summary.classes()).toContain('summary-success')
  })
})
