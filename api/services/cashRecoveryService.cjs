'use strict'

const { getSupabase } = require('../db.cjs')
const { fetchAllRows } = require('./supabasePagination.cjs')

function cashShareKey(venteId, artisanId) {
  return `${venteId}:${artisanId}`
}

function isIdentifiedCashShare(vente, artisanId) {
  return vente.type_paiement === 'Espece' && artisanId != null
}

async function getCashRecoveryStatuses(groupes) {
  const venteIds = new Set()
  for (const { artisan_id, ventes } of groupes) {
    for (const vente of ventes) {
      if (isIdentifiedCashShare(vente, artisan_id)) venteIds.add(vente.id)
    }
  }

  const statuses = new Set()
  if (!venteIds.size) return statuses

  const supabase = getSupabase()
  const ids = [...venteIds]
  const batchSize = 200
  try {
    for (let offset = 0; offset < ids.length; offset += batchSize) {
      const batch = ids.slice(offset, offset + batchSize)
      const recoveries = await fetchAllRows(
        (selectOptions) =>
          supabase
            .from('vente_recuperations_especes')
            .select('vente_id, artisan_id', selectOptions)
            .in('vente_id', batch)
            .order('vente_id')
            .order('artisan_id'),
        { getRowId: ({ vente_id, artisan_id }) => cashShareKey(vente_id, artisan_id) },
      )

      for (const { vente_id, artisan_id } of recoveries) {
        statuses.add(cashShareKey(vente_id, artisan_id))
      }
    }
  } catch (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return null
    throw error
  }

  return statuses
}

function withCashRecoveryStatuses(ventes, artisanId, statuses) {
  return ventes.map((vente) => {
    if (!isIdentifiedCashShare(vente, artisanId)) return vente

    return {
      ...vente,
      artisan_id: artisanId,
      argent_recupere: statuses?.has(cashShareKey(vente.id, artisanId)) ?? null,
    }
  })
}

async function setCashRecoveryStatus(venteId, artisanId, recovered) {
  const { data, error } = await getSupabase().rpc('set_vente_argent_recupere', {
    p_vente_id: venteId,
    p_artisan_id: artisanId,
    p_recupere: recovered,
  })

  if (error) throw error
  if (typeof data !== 'boolean') throw new Error('Statut de récupération invalide')
  return data
}

module.exports = { getCashRecoveryStatuses, setCashRecoveryStatus, withCashRecoveryStatuses }
