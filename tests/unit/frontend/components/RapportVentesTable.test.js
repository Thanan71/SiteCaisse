// @vitest-environment happy-dom

import { enableAutoUnmount, flushPromises, mount, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RapportVentesTable from '../../../../src/components/RapportVentesTable.vue'
import api from '../../../../src/services/api'
import { useAuthStore } from '../../../../src/store/auth'
import { useRapportsStore } from '../../../../src/store/rapports'
import { ventesFixture } from '../../fixtures/salesFixtures'
import { installViewTest } from '../views/viewTestUtils'

vi.mock('../../../../src/services/api', () => ({
  default: { get: vi.fn(), patch: vi.fn() },
}))

const ventes = ventesFixture
const cashSale = {
  ...ventes[0],
  type_paiement: 'Espece',
  artisan_id: 2,
  argent_recupere: false,
}
const summary = { total_articles: 3, total_montant: 32, commission_cb: 0.8 }

enableAutoUnmount(afterEach)

beforeEach(() => {
  installViewTest()
  api.get.mockResolvedValue({ data: [] })
})

function mountReport(user, ...sales) {
  useAuthStore().user = user
  const store = useRapportsStore()
  store.ventesArtisan = sales.map((sale) => ({ ...sale }))

  return mount(RapportVentesTable, { props: { summary, ventes: store.ventesArtisan } })
}

describe('RapportVentesTable', () => {
  it('rend une table de rapport via VentesTable', () => {
    const wrapper = shallowMount(RapportVentesTable, {
      props: {
        summary: { total_articles: 3, total_montant: 32 },
        title: 'Atelier Alice',
        totalLabel: 'TOTAL ATELIER',
        ventes,
      },
    })

    expect(wrapper.text()).toContain('Atelier Alice')
    expect(wrapper.findComponent({ name: 'VentesTable' }).props()).toMatchObject({
      compactArticles: true,
      extraColumnLabel: 'Argent récupéré',
      quantityLabel: 'Total Qté',
      totalLabel: 'TOTAL ATELIER',
      ventes,
    })
  })

  it('réserve la confirmation aux parts en espèces de l’artisan connecté', () => {
    const wrapper = mountReport(
      { id: 2, role: 'permanent' },
      cashSale,
      { ...cashSale, id: 11, artisan_id: 3 },
      { ...cashSale, id: 12, type_paiement: 'CB' },
      { ...cashSale, id: 13, argent_recupere: null },
      { ...cashSale, id: 14, artisan_id: null },
    )
    const rows = wrapper.findAll('tbody tr')
    const receiptButton = (row) => row.find('.cash-recovery-action button')

    expect(wrapper.findAll('thead th').at(-1).text()).toBe('Argent récupéré')
    expect(receiptButton(rows[0]).text()).toBe('Argent récupéré')
    expect(rows[1].get('.cash-status-pending').text()).toBe('À récupérer')
    expect(receiptButton(rows[1]).exists()).toBe(false)
    expect(rows[2].findAll('td').at(-1).text()).toBe('—')
    expect(rows[3].get('.cash-status-unavailable').text()).toBe('Indisponible')
    expect(rows[4].findAll('td').at(-1).text()).toBe('—')
    expect(wrapper.findAll('.summary-row td').at(-1).attributes('colspan')).toBe('2')
    expect(wrapper.findAll('.commission-row td').at(-1).text()).toBe('')
  })

  it('garde le statut à récupérer après une erreur et permet de réessayer', async () => {
    const wrapper = mountReport({ id: 2, role: 'temporaire' }, cashSale)
    api.patch.mockRejectedValueOnce({ response: { data: { error: 'Échec de la confirmation' } } })

    await wrapper.get('.cash-recovery-action button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Échec de la confirmation')
    expect(wrapper.get('.cash-status-pending').text()).toBe('À récupérer')

    const { promise, resolve } = Promise.withResolvers()
    api.patch.mockReturnValueOnce(promise)
    await wrapper.get('.cash-recovery-action button').trigger('click')
    expect(wrapper.get('.cash-recovery-action button').element.disabled).toBe(true)
    expect(api.patch).toHaveBeenLastCalledWith(
      '/api/rapports/ventes/10/artisans/2/argent-recupere',
      {
        argent_recupere: true,
      },
    )
    resolve({ data: { argent_recupere: true } })
    await flushPromises()
    expect(wrapper.get('.cash-status-recovered').text()).toBe('Récupéré')
    expect(wrapper.find('.cash-recovery-action button').exists()).toBe(false)
  })

  it.each(['admin', 'dev'])('permet au rôle %s d’annuler une confirmation', async (role) => {
    const wrapper = mountReport({ id: 2, role }, cashSale, {
      ...cashSale,
      id: 11,
      artisan_id: 3,
      argent_recupere: true,
    })
    const buttons = wrapper.findAll('.cash-recovery-action button')
    expect(buttons.map((button) => button.text())).toEqual(['Annuler la confirmation'])

    api.patch.mockResolvedValueOnce({ data: { argent_recupere: false } })
    await buttons[0].trigger('click')
    await flushPromises()
    expect(api.patch).toHaveBeenLastCalledWith(
      '/api/rapports/ventes/11/artisans/3/argent-recupere',
      {
        argent_recupere: false,
      },
    )
    expect(wrapper.findAll('.cash-status-pending')).toHaveLength(2)
    expect(wrapper.find('.cash-recovery-action button').exists()).toBe(false)
  })
})
