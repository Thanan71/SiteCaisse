import { getPaymentLabel } from './formatters'

const paymentTotalFields = new Map([
  ['Carte Bancaire', 'total_cb'],
  ['Espèce', 'total_espece'],
  ['Espèces', 'total_espece'],
  ['Chèque', 'total_cheque'],
])

export function summarizePayments(ventes) {
  const cents = { total_cb: 0, total_espece: 0, total_cheque: 0 }

  for (const vente of ventes) {
    const field = paymentTotalFields.get(getPaymentLabel(vente.type_paiement))
    if (field) cents[field] += Math.round((Number(vente.total_montant) || 0) * 100)
  }

  return {
    total_cb: cents.total_cb / 100,
    total_espece: cents.total_espece / 100,
    total_cheque: cents.total_cheque / 100,
  }
}
