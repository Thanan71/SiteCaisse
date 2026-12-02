/**
 * @module rapportService
 * @description Orchestration des rapports et de leurs commissions.
 */
'use strict'

const {
  getAllArtisans,
  getAllVentesGroupedByArtisan,
  getAllVentesGroupedByMonth,
  getVentesByArtisan,
  getVentesByMonth,
} = require('../models.cjs')
const { getCashRecoveryStatuses, withCashRecoveryStatuses } = require('./cashRecoveryService.cjs')
const {
  ajouterCommissionsAuxGroupes,
  ajouterCommissionAUnArtisan,
} = require('./commissionService.cjs')
const { getAllParametres } = require('./parametresService.cjs')

function parseCommissionRate(value) {
  return parseFloat(String(value ?? '').replace(',', '.')) || 0
}

async function getCommissionRates() {
  const parametres = await getAllParametres()
  return {
    tauxPermanent: parseCommissionRate(parametres.commission_cb_permanent),
    tauxTemporaire: parseCommissionRate(parametres.commission_cb_temporaire),
    parametres: {
      commission_cb_permanent: parseCommissionRate(parametres.commission_cb_permanent),
      commission_cb_temporaire: parseCommissionRate(parametres.commission_cb_temporaire),
    },
  }
}

function withGroupCommissions(data, rates, cashStatuses) {
  const { groupesAvecCommissions, totalGlobalCB, totalGlobalCommission } =
    ajouterCommissionsAuxGroupes(data.groupes, rates.tauxPermanent, rates.tauxTemporaire)

  return {
    groupes: groupesAvecCommissions.map((groupe) => ({
      ...groupe,
      ventes: withCashRecoveryStatuses(groupe.ventes, groupe.artisan_id, cashStatuses),
    })),
    total: {
      ...data.total,
      total_cb: totalGlobalCB,
      total_commission: totalGlobalCommission,
    },
    parametres: rates.parametres,
  }
}

async function getRapportGlobal() {
  const [data, rates] = await Promise.all([getAllVentesGroupedByArtisan(), getCommissionRates()])
  const cashStatuses = await getCashRecoveryStatuses(data.groupes)
  return withGroupCommissions(data, rates, cashStatuses)
}

async function getRapportMensuel() {
  const [data, rates] = await Promise.all([getAllVentesGroupedByMonth(), getCommissionRates()])

  const cashStatuses = await getCashRecoveryStatuses(data.mois.flatMap((month) => month.groupes))
  const mois = data.mois.map((month) => {
    const { groupes, total } = withGroupCommissions(month, rates, cashStatuses)
    return { ...month, groupes, total }
  })

  return {
    mois,
    total: data.total,
    parametres: rates.parametres,
  }
}

async function getRapportParMois(mois) {
  const [data, rates] = await Promise.all([getVentesByMonth(mois), getCommissionRates()])
  const cashStatuses = await getCashRecoveryStatuses(data.groupes)
  return withGroupCommissions(data, rates, cashStatuses)
}

async function getRapportArtisan(artisanId) {
  const [data, rates, artisans] = await Promise.all([
    getVentesByArtisan(artisanId),
    getCommissionRates(),
    getAllArtisans({ includeInactive: true }),
  ])

  const artisan = artisans.find((item) => Number(item.id) === Number(artisanId))
  const cashStatuses = await getCashRecoveryStatuses([
    { artisan_id: artisanId, ventes: data.ventes },
  ])

  return ajouterCommissionAUnArtisan(
    { ...data, ventes: withCashRecoveryStatuses(data.ventes, artisanId, cashStatuses) },
    artisan?.role || 'permanent',
    rates.tauxPermanent,
    rates.tauxTemporaire,
    artisan?.commission_cb_personnalisee ?? null,
  )
}

module.exports = {
  getRapportArtisan,
  getRapportGlobal,
  getRapportMensuel,
  getRapportParMois,
}
