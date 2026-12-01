// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../../../src/services/api'
import {
  exportAllRapportsToExcel,
  exportMonthToExcel,
  exportVentesToExcel,
} from '../../../../src/services/excelService'
import RapportsView from '../../../../src/views/RapportsView.vue'
import { commonViewStubs, getCurrentDateParts, installViewTest } from './viewTestUtils'

vi.mock('../../../../src/services/api', () => ({
  default: {
    delete: vi.fn(),
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}))

vi.mock('../../../../src/services/excelService', () => ({
  exportAllRapportsToExcel: vi.fn(),
  exportMonthToExcel: vi.fn(),
  exportVentesToExcel: vi.fn(),
}))

beforeEach(() => {
  installViewTest()
})

const rapportsViewStubs = {
  ...commonViewStubs,
  GraphiquesRapports: {
    name: 'GraphiquesRapports',
    props: ['ventesData', 'isGlobal', 'groupesData'],
    template: '<section data-testid="graphiques-rapports">{{ ventesData.length }}</section>',
  },
  MonthSelector: {
    emits: ['change', 'update:modelValue'],
    props: ['modelValue'],
    template: `
      <section data-testid="month-selector">
        <button
          type="button"
          @click="$emit('update:modelValue', '2026-06'); $emit('change')"
        >
          changer mois
        </button>
        <slot name="actions" />
      </section>
    `,
  },
  RapportVentesTable: {
    name: 'RapportVentesTable',
    props: ['title', 'ventes', 'summary', 'totalLabel'],
    template: '<section data-testid="rapport-table">{{ title }} {{ ventes.length }}</section>',
  },
}

function setupApiResponses() {
  const { currentMonth } = getCurrentDateParts()
  const artisans = [
    { id: 1, nom: 'Alice', nom_boutique: 'Atelier Alice', role: 'permanent' },
    {
      est_actif: false,
      id: 2,
      nom: 'Bruno',
      nom_boutique: 'Boutique Bruno',
      role: 'temporaire',
    },
  ]
  const allRapports = [
    {
      artisan_id: 1,
      artisan_nom: 'Atelier Alice',
      summary: { total_articles: 1, total_cb: 24, commission_cb: 1, total_montant: 24 },
      ventes: [{ id: 10, total_montant: 24, type_paiement: 'CB' }],
    },
  ]
  const totalGlobal = {
    total_articles: 1,
    total_cb: 24,
    total_commission: 1,
    total_montant: 24,
  }
  const parametres = { commission_cb_permanent: 1.5, commission_cb_temporaire: 2.5 }
  const artisanVentes = [{ id: 20, total_montant: 30, type_paiement: 'Cheque' }]
  const artisanSummary = { total_articles: 2, total_montant: 30 }
  const monthlyRapport = {
    groupes: [
      {
        ...allRapports[0],
        summary: { ...allRapports[0].summary, total_articles: 2, total_montant: 34.5 },
        ventes: [
          ...allRapports[0].ventes,
          { id: 11, total_montant: 10.5, type_paiement: 'Espece' },
        ],
      },
      {
        artisan_id: 2,
        artisan_nom: 'Boutique Bruno',
        summary: {
          total_articles: 2,
          total_cb: 0,
          commission_cb: 0.75,
          total_montant: 30,
          taux_commission: 2.5,
          assiette_commission: 'tous_paiements',
          commission_personnalisee: false,
        },
        ventes: artisanVentes,
      },
    ],
    parametres,
    total: { total_articles: 4, total_cb: 24, total_commission: 1.75, total_montant: 64.5 },
  }

  api.get.mockImplementation((url) => {
    if (url === '/api/rapports/artisans') {
      return Promise.resolve({ data: artisans })
    }

    if (url === '/api/rapports') {
      return Promise.resolve({ data: { groupes: allRapports, parametres, total: totalGlobal } })
    }

    if (
      url === `/api/rapports/mensuel/${currentMonth}` ||
      url === '/api/rapports/mensuel/2026-06'
    ) {
      return Promise.resolve({ data: monthlyRapport })
    }

    if (url === '/api/rapports/2') {
      return Promise.resolve({ data: { summary: artisanSummary, ventes: artisanVentes } })
    }

    throw new Error(`URL API inattendue: ${url}`)
  })

  return {
    allRapports,
    artisanSummary,
    artisanVentes,
    artisans,
    currentMonth,
    monthlyRapport,
    parametres,
    totalGlobal,
  }
}

function mountRapportsView({
  user = { id: 99, nom: 'Admin', nom_boutique: 'Administration', role: 'admin' },
} = {}) {
  const fixtures = setupApiResponses()
  window.localStorage.setItem('token', 'test-token')
  window.localStorage.setItem('user', JSON.stringify(user))

  const wrapper = mount(RapportsView, {
    global: { stubs: rapportsViewStubs },
  })

  return { fixtures, wrapper }
}

function findButtonByText(wrapper, text) {
  const button = wrapper.findAll('button').find((candidate) => candidate.text().includes(text))

  if (!button) {
    throw new Error(`Bouton introuvable: ${text}`)
  }

  return button
}

describe('RapportsView', () => {
  it('charge les donnees globales et exporte tous les rapports', async () => {
    const { fixtures, wrapper } = mountRapportsView()
    await flushPromises()

    expect(api.get).toHaveBeenCalledWith('/api/rapports/artisans', {
      params: { include_inactive: 'true' },
    })
    expect(api.get).toHaveBeenCalledWith('/api/rapports')
    expect(wrapper.find('#artisan-select').text()).toContain('Atelier Alice')
    expect(wrapper.find('#artisan-select').text()).toContain('Boutique Bruno (archivé)')
    const card = wrapper.findComponent('[data-testid="summary-card"]')
    expect(card.props('totalEspece')).toBeUndefined()
    expect(card.props('totalCheque')).toBeUndefined()

    await findButtonByText(wrapper, 'Télécharger tout').trigger('click')

    expect(exportAllRapportsToExcel).toHaveBeenCalledWith(
      fixtures.allRapports,
      fixtures.totalGlobal,
      fixtures.parametres,
    )
  })

  it('charge un artisan specifique et delegue son export au store', async () => {
    const { fixtures, wrapper } = mountRapportsView()
    await flushPromises()

    await wrapper.find('#artisan-select').setValue('2')
    await flushPromises()

    expect(api.get).toHaveBeenCalledWith('/api/rapports/2')
    expect(wrapper.text()).toContain('Télécharger en Excel')

    await findButtonByText(wrapper, 'Télécharger en Excel').trigger('click')

    expect(exportVentesToExcel).toHaveBeenCalledWith(
      fixtures.artisanVentes,
      fixtures.artisans,
      2,
      fixtures.artisanSummary,
    )
  })

  it('verrouille un artisan sur son propre rapport', async () => {
    const { wrapper } = mountRapportsView({
      user: {
        id: 2,
        nom: 'Bruno',
        nom_boutique: 'Boutique Bruno',
        role: 'temporaire',
      },
    })
    await flushPromises()

    const artisanSelect = wrapper.find('#artisan-select')
    expect(artisanSelect.element.disabled).toBe(true)
    expect(artisanSelect.element.value).toBe('2')
    expect(artisanSelect.text()).toContain('Boutique Bruno')
    expect(artisanSelect.text()).not.toContain('Atelier Alice')
    expect(artisanSelect.text()).not.toContain('Tous les artisans')

    expect(api.get).toHaveBeenCalledWith('/api/rapports/2')
    expect(api.get).not.toHaveBeenCalledWith('/api/rapports')
    expect(wrapper.text()).toContain('Consultez votre rapport')
  })

  it('alimente les graphiques avec les ventes aplaties en vue globale', async () => {
    const { wrapper } = mountRapportsView()
    await flushPromises()

    await wrapper.find('[data-testid="tab-graphiques"]').trigger('click')
    await flushPromises()

    const graphiques = wrapper.findComponent({ name: 'GraphiquesRapports' })
    expect(graphiques.props('isGlobal')).toBe(true)
    expect(graphiques.props('ventesData')).toEqual([
      { id: 10, total_montant: 24, type_paiement: 'CB' },
    ])
  })

  it('exporte le rapport mensuel global puis celui de l artisan selectionne', async () => {
    const { fixtures, wrapper } = mountRapportsView()
    await flushPromises()

    await wrapper.find('[data-testid="tab-mensuel"]').trigger('click')
    await flushPromises()
    const card = wrapper.findComponent('[data-testid="summary-card"]')
    expect(card.props('totalEspece')).toBe(10.5)
    expect(card.props('totalCheque')).toBe(30)
    await findButtonByText(wrapper, 'Télécharger le rapport Excel').trigger('click')

    expect(exportMonthToExcel).toHaveBeenCalledWith(
      fixtures.monthlyRapport.groupes,
      fixtures.monthlyRapport.total,
      fixtures.parametres,
      fixtures.currentMonth,
    )

    await wrapper.find('#artisan-select').setValue('2')
    await flushPromises()
    await wrapper.find('[data-testid="tab-mensuel"]').trigger('click')
    await flushPromises()
    await findButtonByText(wrapper, 'Télécharger le rapport Excel').trigger('click')

    expect(exportMonthToExcel).toHaveBeenLastCalledWith(
      [fixtures.monthlyRapport.groupes[1]],
      { ...fixtures.monthlyRapport.groupes[1].summary, total_commission: 0.75 },
      fixtures.parametres,
      fixtures.currentMonth,
    )
  })

  it.each([
    {
      taux: 2.5,
      commission: 0.75,
      personnalise: false,
      detail: 'Taux général : 2.5% (tous paiements)',
    },
    {
      taux: 3,
      commission: 0.9,
      personnalise: true,
      detail: 'Taux personnalisé : 3% (tous paiements)',
    },
    { taux: 0, commission: 0, personnalise: true, detail: '' },
  ])('affiche la commission mensuelle invite au taux $taux', async (scenario) => {
    const { fixtures, wrapper } = mountRapportsView()
    const summary = fixtures.monthlyRapport.groupes[1].summary
    summary.taux_commission = scenario.taux
    summary.commission_cb = scenario.commission
    summary.commission_personnalisee = scenario.personnalise
    await flushPromises()

    await wrapper.find('#artisan-select').setValue('2')
    await flushPromises()
    await wrapper.find('[data-testid="tab-mensuel"]').trigger('click')
    await flushPromises()

    const card = wrapper.findComponent('[data-testid="summary-card"]')
    expect(card.props('totalCb')).toBe(0)
    expect(card.props('totalEspece')).toBe(0)
    expect(card.props('totalCheque')).toBe(30)
    expect(card.props('totalCommission')).toBe(scenario.commission)
    expect(card.props('commissionDetail')).toBe(scenario.detail)
  })
})
