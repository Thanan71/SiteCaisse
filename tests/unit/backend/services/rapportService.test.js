import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeSupabase } from '../../helpers/fakeSupabase'
import { loadCjsWithMocks } from '../../helpers/loadCjsWithMocks'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('rapportService', () => {
  function loadRapportService(models, parametres = {}, fake = createFakeSupabase()) {
    const recoveryService = loadCjsWithMocks('api/services/cashRecoveryService.cjs', {
      'api/db.cjs': { getSupabase: () => fake.client },
    })
    const reportService = loadCjsWithMocks('api/services/rapportService.cjs', {
      'api/models.cjs': models,
      'api/services/cashRecoveryService.cjs': recoveryService.loaded,
      'api/services/parametresService.cjs': {
        getAllParametres: vi.fn(async () => ({
          commission_cb_permanent: '1.5',
          commission_cb_temporaire: '2.5',
          ...parametres,
        })),
      },
    })
    return {
      loaded: reportService.loaded,
      restore() {
        reportService.restore()
        recoveryService.restore()
      },
    }
  }

  const groupedData = {
    groupes: [
      {
        artisan_id: 1,
        artisan_role: 'permanent',
        ventes: [
          { id: 21, type_paiement: 'CB', articles: [{ prix: 100, quantite: 1 }] },
          { id: 23, type_paiement: 'Espece', articles: [{ prix: 50, quantite: 1 }] },
          { id: 24, type_paiement: 'Cheque', articles: [{ prix: 50, quantite: 1 }] },
        ],
        summary: { total_articles: 3, total_montant: 200 },
      },
      {
        artisan_id: 2,
        artisan_role: 'temporaire',
        ventes: [
          { id: 22, type_paiement: 'CB', articles: [{ prix: 50, quantite: 2 }] },
          { id: 23, type_paiement: 'Espece', articles: [{ prix: 50, quantite: 1 }] },
          { id: 25, type_paiement: 'Cheque', articles: [{ prix: 50, quantite: 1 }] },
        ],
        summary: { total_articles: 4, total_montant: 200 },
      },
    ],
    total: { total_articles: 7, total_montant: 400 },
  }

  it('enrichit le rapport global avec les commissions', async () => {
    const { loaded, restore } = loadRapportService({
      getAllVentesGroupedByArtisan: vi.fn(async () => groupedData),
    })

    const result = await loaded.getRapportGlobal()

    expect(result.total).toEqual({
      total_articles: 7,
      total_montant: 400,
      total_cb: 200,
      total_commission: 6.5,
    })
    expect(result.groupes[0].summary.commission_cb).toBe(1.5)
    expect(result.groupes[1].summary.commission_cb).toBe(5)
    expect(result.groupes[1].summary.assiette_commission).toBe('tous_paiements')
    expect(result.parametres).toEqual({
      commission_cb_permanent: 1.5,
      commission_cb_temporaire: 2.5,
    })

    restore()
  })

  it('lit chaque part espèces séparément dans tous les rapports, même sur plusieurs pages', async () => {
    const fake = createFakeSupabase(
      {
        vente_recuperations_especes: [
          { vente_id: 23, artisan_id: 1 },
          { vente_id: 23, artisan_id: 3 },
        ],
      },
      { maxRows: 1 },
    )
    const unknownGroup = {
      artisan_id: null,
      ventes: [{ id: 26, type_paiement: 'Espece', articles: [{ prix: 3, quantite: 1 }] }],
      summary: { total_articles: 1, total_montant: 3 },
    }
    const data = { ...groupedData, groupes: [...groupedData.groupes, unknownGroup] }
    const { loaded, restore } = loadRapportService(
      {
        getAllVentesGroupedByArtisan: vi.fn(async () => data),
        getAllVentesGroupedByMonth: vi.fn(async () => ({ mois: [data], total: data.total })),
        getVentesByMonth: vi.fn(async () => data),
        getVentesByArtisan: vi.fn(async () => groupedData.groupes[1]),
        getAllArtisans: vi.fn(async () => []),
      },
      {},
      fake,
    )

    try {
      const reports = [
        await loaded.getRapportGlobal(),
        (await loaded.getRapportMensuel()).mois[0],
        await loaded.getRapportParMois('2026-07'),
      ]
      for (const { groupes } of reports) {
        expect(groupes[0].ventes[1]).toMatchObject({ id: 23, artisan_id: 1, argent_recupere: true })
        expect(groupes[1].ventes[1]).toMatchObject({
          id: 23,
          artisan_id: 2,
          argent_recupere: false,
        })
        expect(groupes[0].ventes[0]).not.toHaveProperty('argent_recupere')
        expect(groupes[2].ventes[0]).not.toHaveProperty('argent_recupere')
      }

      const individual = await loaded.getRapportArtisan(2)
      expect(individual.ventes[1]).toMatchObject({ id: 23, artisan_id: 2, argent_recupere: false })
      expect(fake.calls.filter(({ method }) => method === 'range')).toHaveLength(8)
    } finally {
      restore()
    }
  })

  it.each(['PGRST205', '42P01'])('conserve le rapport sans table de suivi (%s)', async (code) => {
    const fake = createFakeSupabase({}, { getQueryError: () => ({ code }) })
    const { loaded, restore } = loadRapportService(
      { getVentesByMonth: vi.fn(async () => groupedData) },
      {},
      fake,
    )
    try {
      const rapport = await loaded.getRapportParMois('2026-07')
      expect(rapport.groupes[0].ventes[1]).toMatchObject({ artisan_id: 1, argent_recupere: null })
      expect(rapport.groupes[0].ventes[0]).not.toHaveProperty('argent_recupere')
      expect(rapport.total.total_montant).toBe(400)
    } finally {
      restore()
    }
  })

  it('enrichit les rapports mensuels et par mois', async () => {
    const models = {
      getAllVentesGroupedByMonth: vi.fn(async () => ({
        mois: [{ mois: '2026-07', ...groupedData }],
        total: groupedData.total,
      })),
      getVentesByMonth: vi.fn(async () => groupedData),
    }
    const { loaded, restore } = loadRapportService(models)

    const mensuel = await loaded.getRapportMensuel()
    const juillet = await loaded.getRapportParMois('2026-07')

    expect(mensuel.mois[0].total).toMatchObject({
      total_cb: 200,
      total_commission: 6.5,
    })
    expect(juillet.total).toMatchObject({
      total_cb: 200,
      total_commission: 6.5,
    })
    expect(models.getVentesByMonth).toHaveBeenCalledWith('2026-07')

    restore()
  })

  it('accepte les taux avec une virgule autorisés par le schéma SQL', async () => {
    const { loaded, restore } = loadRapportService(
      { getAllVentesGroupedByArtisan: vi.fn(async () => groupedData) },
      { commission_cb_permanent: '1,70', commission_cb_temporaire: '2,50' },
    )

    try {
      const result = await loaded.getRapportGlobal()
      expect(result.parametres).toEqual({
        commission_cb_permanent: 1.7,
        commission_cb_temporaire: 2.5,
      })
      expect(result.total.total_commission).toBe(6.7)
    } finally {
      restore()
    }
  })

  it('applique la commission personnalisee sur un rapport artisan', async () => {
    const { loaded, restore } = loadRapportService({
      getVentesByArtisan: vi.fn(async () => ({
        ventes: groupedData.groupes[1].ventes,
        summary: groupedData.groupes[1].summary,
      })),
      getAllArtisans: vi.fn(async () => [
        {
          id: 2,
          role: 'temporaire',
          commission_cb_personnalisee: 3,
        },
      ]),
    })

    const result = await loaded.getRapportArtisan(2)

    expect(result.summary).toMatchObject({
      total_cb: 100,
      commission_cb: 6,
      taux_commission: 3,
      commission_personnalisee: true,
      assiette_commission: 'tous_paiements',
    })

    restore()
  })
})
