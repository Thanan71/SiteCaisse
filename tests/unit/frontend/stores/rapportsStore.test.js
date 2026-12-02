import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../../../src/services/api'
import { installPiniaStoreTest } from './storeTestUtils'

vi.mock('../../../../src/services/api', () => ({
  default: {
    delete: vi.fn(),
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}))

beforeEach(() => {
  installPiniaStoreTest()
})

import { useRapportsStore } from '../../../../src/store/rapports'

describe('rapports store', () => {
  it('additionne les fragments de la même vente dans le résumé mensuel', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        groupes: [
          { ventes: [{ id: 1, total_montant: 10.1, type_paiement: 'Espece' }] },
          {
            ventes: [
              { id: 1, total_montant: 5.2, type_paiement: 'Espece' },
              { id: 2, total_montant: 4.5, type_paiement: 'Cheque' },
            ],
          },
        ],
      },
    })
    const store = useRapportsStore()

    expect(store.monthlyPaymentTotals).toEqual({ total_cb: 0, total_espece: 0, total_cheque: 0 })
    await store.fetchRapportByMonth('2026-07')
    expect(store.monthlyPaymentTotals).toEqual({
      total_cb: 0,
      total_espece: 15.3,
      total_cheque: 4.5,
    })
  })

  it('charge les rapports globaux, artisan et mensuel', async () => {
    api.get
      .mockResolvedValueOnce({
        data: {
          groupes: [{ artisan_id: 1 }],
          total: { total_articles: 2 },
          parametres: { commission_cb_permanent: 1.5 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          ventes: [{ id: 1 }],
          summary: { total_articles: 1, total_montant: 10 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          groupes: [{ artisan_id: 1 }],
          total: { total_articles: 1 },
        },
      })
    const store = useRapportsStore()

    await store.fetchAllRapports()
    await store.fetchVentesByArtisan(1)
    await store.fetchRapportByMonth('2026-07')

    expect(store.allRapports).toEqual([{ artisan_id: 1 }])
    expect(store.totalGlobal).toEqual({ total_articles: 2 })
    expect(store.totalAllParams).toEqual({ commission_cb_permanent: 1.5 })
    expect(store.selectedArtisanId).toBe(1)
    expect(store.ventesArtisan).toEqual([{ id: 1 }])
    expect(store.rapportMois.total).toEqual({ total_articles: 1 })
  })

  it('remonte une erreur de chargement de rapport', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { error: 'Rapport KO' } } })
    const store = useRapportsStore()

    await expect(store.fetchAllRapports()).rejects.toEqual({
      response: { data: { error: 'Rapport KO' } },
    })
    expect(store.error).toBe('Rapport KO')
  })

  it('met à jour uniquement la part visée dans les trois rapports', async () => {
    const store = useRapportsStore()
    const share = (artisan_id) => ({
      id: 10,
      artisan_id,
      type_paiement: 'Espece',
      argent_recupere: false,
    })
    const groups = () => [2, 3].map((id) => ({ artisan_id: id, ventes: [share(id)] }))
    store.allRapports = groups()
    store.rapportMois = { groupes: groups() }
    store.ventesArtisan = [share(2)]
    const { promise, resolve } = Promise.withResolvers()
    api.patch.mockReturnValueOnce(promise)

    const update = store.updateCashRecovery(10, 2, true)
    expect(store.isCashRecoveryPending(10, 2)).toBe(true)
    expect(store.isCashRecoveryPending(10, 3)).toBe(false)
    await store.updateCashRecovery(10, 2, true)
    expect(api.patch).toHaveBeenCalledOnce()

    resolve({ data: { argent_recupere: true } })
    await update
    expect(store.isCashRecoveryPending(10, 2)).toBe(false)
    expect(store.ventesArtisan[0].argent_recupere).toBe(true)
    for (const groupes of [store.allRapports, store.rapportMois.groupes]) {
      expect(groupes.map((groupe) => groupe.ventes[0].argent_recupere)).toEqual([true, false])
    }
  })

  it('relit un rapport dont la lecture a chevauché une confirmation', async () => {
    const store = useRapportsStore()
    const response = (recovered) => ({
      data: {
        ventes: [{ id: 10, artisan_id: 2, type_paiement: 'Espece', argent_recupere: recovered }],
        summary: { total_articles: 1 },
      },
    })
    const { promise, resolve } = Promise.withResolvers()
    api.get.mockReturnValueOnce(promise).mockResolvedValueOnce(response(true))
    api.patch.mockResolvedValueOnce({ data: { argent_recupere: true } })

    const load = store.fetchVentesByArtisan(2)
    await store.updateCashRecovery(10, 2, true)
    resolve(response(false))
    await load

    expect(api.get).toHaveBeenCalledTimes(2)
    expect(store.ventesArtisan[0].argent_recupere).toBe(true)
  })
})
