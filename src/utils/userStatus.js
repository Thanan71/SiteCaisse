import { getTodayParisDate } from './formatters'

export function isDateFinExpired(dateFin, today = getTodayParisDate()) {
  return Boolean(dateFin && dateFin < today)
}

export function getUserStatus(user, today) {
  if (!user.est_actif) return 'inactive'
  if (isDateFinExpired(user.date_fin, today)) return 'expired'
  return 'active'
}
