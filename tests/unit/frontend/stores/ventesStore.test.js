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

import { useVentesStore } from '../../../../src/store/ventes'

describe('ventes store', () => {
  it('charge les ventes avec pagination et filtres actifs', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        ventes: [{ id: 1 }],
        pagination: { page: 2, limit: 20, total: 41, totalPages: 3 },
      },
    })
    const store = useVentesStore()
    store.filters.type_paiement = 'CB'

    await store.fetchVentes({ page: 2, limit: 20, date_debut: '2026-07-01' })

    expect(api.get).toHaveBeenCalledWith('/api/ventes', {
      params: {
        page: 2,
        limit: 20,
        date_debut: '2026-07-01',
        type_paiement: 'CB',
      },
    })
    expect(store.ventes).toEqual([{ id: 1 }])
    expect(store.hasPrevPage).toBe(true)
    expect(store.hasNextPage).toBe(true)
    expect(store.hasActiveFilters).toBe(true)
  })

  it('applique, reinitialise les filtres et protege les pages invalides', async () => {
    api.get.mockResolvedValue({
      data: {
        ventes: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      },
    })
    const store = useVentesStore()

    await store.applyFilters({ type_paiement: 'Cheque' })
    expect(store.filters.type_paiement).toBe('Cheque')

    await store.resetFilters()
    expect(store.filters).toEqual({ date_debut: '', date_fin: '', type_paiement: '' })

    api.get.mockClear()
    store.pagination = { page: 1, limit: 10, total: 10, totalPages: 1 }
    await store.goToPage(2)
    await store.prevPage()
    await store.nextPage()
    expect(api.get).not.toHaveBeenCalled()
  })

  it('charge toutes les pages du journalier sans appliquer le filtre de paiement actif', async () => {
    const pagination = { page: 1, limit: 1, total: 2, totalPages: 2 }
    api.get
      .mockResolvedValueOnce({ data: { ventes: [{ id: 1 }], pagination } })
      .mockResolvedValueOnce({
        data: { ventes: [{ id: 2 }], pagination: { ...pagination, page: 2 } },
      })
    const store = useVentesStore()
    store.filters.type_paiement = 'CB'

    await store.fetchVentes({
      page: 1,
      limit: 1,
      allPages: true,
      date_debut: '2026-07-08',
      date_fin: '2026-07-08',
      type_paiement: '',
    })

    expect(api.get).toHaveBeenLastCalledWith('/api/ventes', {
      params: { page: 2, limit: 1, date_debut: '2026-07-08', date_fin: '2026-07-08' },
    })
    expect(store.ventes).toEqual([{ id: 1 }, { id: 2 }])
    expect(store.filters.type_paiement).toBe('CB')
  })

  it('conserve les ventes du dernier chargement si une ancienne journée finit après', async () => {
    const pagination = { page: 1, limit: 1, total: 2, totalPages: 2 }
    const { promise: nextPage, resolve: resolveNextPage } = Promise.withResolvers()
    api.get
      .mockResolvedValueOnce({ data: { ventes: [{ id: 1 }], pagination } })
      .mockReturnValueOnce(nextPage)
      .mockResolvedValueOnce({
        data: { ventes: [{ id: 3 }], pagination: { ...pagination, total: 1, totalPages: 1 } },
      })
    const store = useVentesStore()

    const previousRequest = store.fetchVentes({ page: 1, limit: 1, allPages: true })
    await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    await store.fetchVentes({ page: 1, limit: 1 })
    resolveNextPage({ data: { ventes: [{ id: 2 }], pagination: { ...pagination, page: 2 } } })
    await previousRequest

    expect(store.ventes).toEqual([{ id: 3 }])
    expect(store.loading).toBe(false)
  })

  it('ajoute, modifie et supprime une vente puis recharge la liste', async () => {
    api.post.mockResolvedValueOnce({ data: { id: 1 } })
    api.put.mockResolvedValueOnce({ data: { message: 'ok' } })
    api.delete.mockResolvedValueOnce({ data: { message: 'ok' } })
    api.get.mockResolvedValue({
      data: {
        ventes: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      },
    })
    const store = useVentesStore()

    await store.addVente({ articles: [] })
    await store.updateVente(1, { type_paiement: 'CB' })
    await store.deleteVente(1)

    expect(api.post).toHaveBeenCalledWith('/api/ventes', { articles: [] })
    expect(api.put).toHaveBeenCalledWith('/api/ventes/1', { type_paiement: 'CB' })
    expect(api.delete).toHaveBeenCalledWith('/api/ventes/1')
    expect(api.get).toHaveBeenCalledTimes(3)
  })

  it('expose le message API en cas d erreur', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { error: 'Boom ventes' } } })
    const store = useVentesStore()

    await expect(store.fetchVentes()).rejects.toEqual({
      response: { data: { error: 'Boom ventes' } },
    })
    expect(store.error).toBe('Boom ventes')
    expect(store.loading).toBe(false)
  })
})
