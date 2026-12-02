/**
 * @module store/rapports
 * @description Store Pinia de gestion des rapports.
 * Charge les ventes d'un artisan spécifique et délègue l'export Excel
 * au service utilitaire excelService.
 */
import { defineStore } from 'pinia'
import api from '../services/api'
import { exportVentesToExcel } from '../services/excelService'
import { summarizePayments } from '../utils/sales'

function cashRecoveryKey(venteId, artisanId) {
  return `${Number(venteId)}:${Number(artisanId)}`
}

async function loadReportData(store, url, apply) {
  // Une lecture commencée avant une écriture peut encore contenir l’ancien statut.
  let version
  let response
  do {
    version = store.cashRecoveryVersion
    response = await api.get(url)
  } while (version !== store.cashRecoveryVersion)
  apply(response.data)
}

export const useRapportsStore = defineStore('rapports', {
  state: () => ({
    /** @property {number|null} selectedArtisanId - ID de l'artisan sélectionné. */
    selectedArtisanId: null,
    /** @property {Array} ventesArtisan - Ventes de l'artisan sélectionné. */
    ventesArtisan: [],
    /** @property {Object} summary - Résumé des ventes (total_articles, total_montant). */
    summary: { total_articles: 0, total_montant: 0 },
    /** @property {boolean} loading - Indicateur de chargement. */
    loading: false,
    /** @property {string|null} error - Message d'erreur éventuel. */
    error: null,
    /** @property {Array} allRapports - Tous les rapports groupés par artisan (quand aucun filtre). */
    allRapports: [],
    /** @property {Object} totalGlobal - Résumé global de tous les artisans. */
    totalGlobal: { total_articles: 0, total_montant: 0 },
    /** @property {boolean} loadingAll - Indicateur de chargement pour tous les rapports. */
    loadingAll: false,
    /** @property {Object|null} totalAllParams - Paramètres des commissions. */
    totalAllParams: null,
    /** @property {Object|null} rapportMois - Données du mois sélectionné (groupes + total). */
    rapportMois: null,
    /** @property {boolean} loadingMois - Indicateur de chargement pour un mois spécifique. */
    loadingMois: false,
    pendingCashRecoveries: {},
    cashRecoveryVersion: 0,
  }),

  getters: {
    monthlyPaymentTotals: (state) =>
      summarizePayments((state.rapportMois?.groupes ?? []).flatMap((groupe) => groupe.ventes)),
    isCashRecoveryPending: (state) => (venteId, artisanId) =>
      Boolean(state.pendingCashRecoveries[cashRecoveryKey(venteId, artisanId)]),
  },

  actions: {
    async updateCashRecovery(venteId, artisanId, recovered) {
      const key = cashRecoveryKey(venteId, artisanId)
      if (this.pendingCashRecoveries[key]) return

      this.pendingCashRecoveries[key] = true
      try {
        const { data } = await api.patch(
          `/api/rapports/ventes/${Number(venteId)}/artisans/${Number(artisanId)}/argent-recupere`,
          { argent_recupere: recovered },
        )
        if (typeof data?.argent_recupere !== 'boolean') {
          throw new TypeError('Réponse de confirmation invalide')
        }

        this.cashRecoveryVersion += 1
        const updateShare = (ventes) => {
          const share = ventes?.find(
            (vente) =>
              vente.type_paiement === 'Espece' &&
              cashRecoveryKey(vente.id, vente.artisan_id) === key,
          )
          if (share) share.argent_recupere = data.argent_recupere
        }

        updateShare(this.ventesArtisan)
        for (const groupes of [this.allRapports, this.rapportMois?.groupes ?? []]) {
          const groupe = groupes.find((group) => Number(group.artisan_id) === Number(artisanId))
          updateShare(groupe?.ventes)
        }
      } finally {
        delete this.pendingCashRecoveries[key]
      }
    },

    /**
     * Récupère les ventes de tous les artisans groupées par artisan.
     * @returns {Promise<void>}
     */
    async fetchAllRapports() {
      this.loadingAll = true
      this.error = null
      try {
        await loadReportData(this, '/api/rapports', (data) => {
          this.allRapports = data.groupes
          this.totalGlobal = data.total
          this.totalAllParams = data.parametres || null
        })
      } catch (error) {
        this.error = error.response?.data?.error || 'Erreur lors du chargement des rapports'
        throw error
      } finally {
        this.loadingAll = false
      }
    },

    /**
     * Récupère les ventes d'un artisan spécifique et met à jour le résumé.
     * @param {number} id - ID de l'artisan dont on veut les ventes.
     * @returns {Promise<void>}
     */
    async fetchVentesByArtisan(id) {
      this.loading = true
      this.error = null
      this.selectedArtisanId = id
      try {
        await loadReportData(this, `/api/rapports/${id}`, (data) => {
          this.ventesArtisan = data.ventes
          this.summary = data.summary
        })
      } catch (error) {
        this.error = error.response?.data?.error || 'Erreur lors du chargement du rapport'
        throw error
      } finally {
        this.loading = false
      }
    },

    /**
     * Exporte les ventes de l'artisan sélectionné au format Excel.
     * Délègue la logique d'export au service utilitaire excelService.
     * @param {Array} artisans - Liste des artisans (passée depuis le composant pour résoudre le nom).
     * @returns {void}
     */
    exportToExcel(artisans) {
      exportVentesToExcel(this.ventesArtisan, artisans || [], this.selectedArtisanId, this.summary)
    },

    /**
     * Récupère les ventes groupées par artisan pour un mois spécifique.
     * @param {string} mois - Le mois au format "YYYY-MM".
     * @returns {Promise<void>}
     */
    async fetchRapportByMonth(mois) {
      this.loadingMois = true
      this.error = null
      try {
        await loadReportData(this, `/api/rapports/mensuel/${mois}`, (data) => {
          this.rapportMois = data
        })
      } catch (error) {
        this.error = error.response?.data?.error || 'Erreur lors du chargement du rapport mensuel'
        throw error
      } finally {
        this.loadingMois = false
      }
    },
  },
})
