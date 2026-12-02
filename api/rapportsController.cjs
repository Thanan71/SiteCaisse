/**
 * @module rapportsController
 * @description Contrôleur de gestion des rapports.
 * Fournit les routes pour récupérer la liste des artisans
 * et les ventes détaillées d'un artisan spécifique.
 * Toutes les routes sont protégées par le middleware d'authentification JWT.
 */
const express = require('express')
const { getAllArtisans } = require('./models.cjs')
const { authMiddleware } = require('./authController.cjs')
const { setCashRecoveryStatus } = require('./services/cashRecoveryService.cjs')
const { isAdminRole } = require('./services/permissionService.cjs')
const {
  getRapportArtisan,
  getRapportGlobal,
  getRapportMensuel,
  getRapportParMois,
} = require('./services/rapportService.cjs')
const { logAction, logError } = require('./services/loggerService.cjs')

const router = express.Router()

router.use(authMiddleware)

function isAdmin(user) {
  return isAdminRole(user?.role)
}

function canAccessArtisan(user, artisanId) {
  return isAdmin(user) || Number(user?.id) === Number(artisanId)
}

function parseResourceId(value) {
  if (!/^\d+$/.test(value)) return null
  const id = Number(value)
  return id > 0 && id <= 2147483647 ? id : null
}

function filterRapportToArtisan(rapport, artisanId) {
  const groupe = (rapport.groupes || []).find(
    (item) => Number(item.artisan_id) === Number(artisanId),
  )

  return {
    ...rapport,
    groupes: groupe ? [groupe] : [],
    total: groupe?.summary || {
      total_articles: 0,
      total_montant: 0,
      total_cb: 0,
      total_commission: 0,
    },
  }
}

router.patch('/ventes/:venteId/artisans/:artisanId/argent-recupere', async (req, res) => {
  const venteId = parseResourceId(req.params.venteId)
  const artisanId = parseResourceId(req.params.artisanId)
  const recovered = req.body?.argent_recupere

  if (!venteId || !artisanId || typeof recovered !== 'boolean') {
    return res.status(400).json({ error: 'Identifiants ou statut de récupération invalides' })
  }

  const user = req.user
  const ownShare = ['permanent', 'temporaire'].includes(user.role) && Number(user.id) === artisanId
  if (recovered ? !ownShare : !isAdmin(user)) {
    const error = recovered
      ? 'Seul l’artisan concerné peut confirmer la récupération'
      : 'Seul un administrateur peut annuler la récupération'
    return res.status(403).json({ error })
  }

  try {
    const argent_recupere = await setCashRecoveryStatus(venteId, artisanId, recovered)
    await logAction({
      user,
      action: recovered ? 'vente.argent_recupere' : 'vente.argent_recupere_annule',
      cible_type: 'vente',
      cible_id: venteId,
      details: { artisan_id: artisanId },
      req,
    })
    res.json({ argent_recupere })
  } catch (err) {
    if (err.code === 'P0002') {
      return res.status(404).json({ error: 'Vente ou part de l’artisan introuvable' })
    }
    if (err.code === '22023') {
      return res.status(400).json({ error: 'La récupération concerne les ventes en espèces' })
    }
    if (['PGRST202', 'PGRST205', '42883', '42P01'].includes(err.code)) {
      return res.status(503).json({ error: 'Suivi des espèces indisponible' })
    }

    console.error('PATCH vente argent récupéré error:', err)
    await logError({
      user,
      err,
      context: 'rapports.ventes.argent_recupere',
      cible_type: 'vente',
      cible_id: venteId,
      details: { artisan_id: artisanId },
      req,
    })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

/**
 * Récupère les ventes de tous les artisans groupées par artisan.
 * @route GET /api/rapports
 * @returns {Object} Groupes de ventes par artisan avec résumé global et commissions CB.
 */
router.get('/', async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs' })
  }

  try {
    res.json(await getRapportGlobal())
  } catch (err) {
    console.error('GET all rapports error:', err)
    await logError({
      user: req.user,
      err,
      context: 'rapports.list',
      cible_type: 'rapport',
      req,
    })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

/**
 * Récupère les ventes groupées par mois puis par artisan.
 * @route GET /api/rapports/mensuel
 * @returns {Object} Ventes groupées par mois avec résumé global.
 */
router.get('/mensuel', async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs' })
  }

  try {
    res.json(await getRapportMensuel())
  } catch (err) {
    console.error('GET rapports mensuel error:', err)
    await logError({
      user: req.user,
      err,
      context: 'rapports.mensuel',
      cible_type: 'rapport',
      req,
    })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

/**
 * Récupère la liste des artisans pour les menus déroulants.
 * @route GET /api/rapports/artisans
 * @query {string} [include_inactive=false] - Inclut les comptes archivés pour les rapports.
 * @returns {Array<Object>} Liste des artisans (id, nom, nom_boutique, role).
 */
router.get('/artisans', async (req, res) => {
  try {
    const includeInactive = req.query.include_inactive === 'true'
    const artisans = await getAllArtisans({
      includeInactive: isAdmin(req.user) ? includeInactive : true,
    })

    if (isAdmin(req.user)) {
      return res.json(artisans)
    }

    res.json(artisans.filter((artisan) => Number(artisan.id) === Number(req.user.id)))
  } catch (err) {
    console.error('GET artisans error:', err)
    await logError({
      user: req.user,
      err,
      context: 'rapports.artisans',
      cible_type: 'rapport',
      req,
    })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

/**
 * Récupère les ventes pour un mois spécifique (format YYYY-MM), groupées par artisan.
 * @route GET /api/rapports/mensuel/:mois
 * @param {string} req.params.mois - Le mois au format "YYYY-MM".
 * @returns {Object} Ventes groupées par artisan pour le mois avec résumé et commissions CB.
 */
router.get('/mensuel/:mois', async (req, res) => {
  try {
    const { mois } = req.params

    if (!/^\d{4}-\d{2}$/.test(mois)) {
      return res.status(400).json({ error: 'Format de mois invalide. Utilisez YYYY-MM' })
    }

    const rapport = await getRapportParMois(mois)
    res.json(isAdmin(req.user) ? rapport : filterRapportToArtisan(rapport, req.user.id))
  } catch (err) {
    console.error('GET rapport mensuel par mois error:', err)
    await logError({
      user: req.user,
      err,
      context: 'rapports.mensuel.mois',
      cible_type: 'rapport',
      req,
    })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

/**
 * Récupère les ventes d'un artisan spécifique avec un résumé et les commissions CB.
 * @route GET /api/rapports/:artisan_id
 * @param {number} req.params.artisan_id - L'identifiant numérique de l'artisan.
 * @returns {Object} Données de ventes de l'artisan avec résumé et commission CB.
 * @throws {400} Si l'ID de l'artisan est invalide.
 */
router.get('/:artisan_id', async (req, res) => {
  try {
    const artisan_id = parseInt(req.params.artisan_id, 10)

    if (Number.isNaN(artisan_id)) {
      return res.status(400).json({ error: 'ID artisan invalide' })
    }

    if (!canAccessArtisan(req.user, artisan_id)) {
      return res.status(403).json({ error: 'Vous ne pouvez consulter que votre propre rapport' })
    }

    res.json(await getRapportArtisan(artisan_id))
  } catch (err) {
    console.error('GET rapport artisan error:', err)
    await logError({
      user: req.user,
      err,
      context: 'rapports.artisan',
      cible_type: 'rapport',
      cible_id: req.params.artisan_id,
      req,
    })
    res.status(500).json({ error: 'Erreur serveur' })
  }
})

module.exports = router
