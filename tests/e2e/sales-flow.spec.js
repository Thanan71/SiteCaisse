import { expect, test } from '@playwright/test'
import { installApiMock, loginThroughUi } from './helpers/mockApi'

const artisans = [
  { id: 1, nom_boutique: 'Atelier Marcel', role: 'permanent', est_actif: true },
  {
    id: 2,
    nom_boutique: 'Atelier Emma',
    role: 'temporaire',
    est_actif: true,
    date_fin: '2026-07-08',
  },
  { id: 3, nom_boutique: 'Atelier archivé', role: 'permanent', est_actif: false },
  {
    id: 4,
    nom_boutique: 'Atelier expiré',
    role: 'temporaire',
    est_actif: true,
    date_fin: '2026-07-07',
  },
  {
    id: 5,
    nom_boutique: 'Atelier permanent expiré',
    role: 'permanent',
    est_actif: true,
    date_fin: '2026-07-07',
  },
]

test('accède à la caisse et crée une vente avec une réponse de connexion héritée', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-08T10:00:00Z'))
  await installApiMock(page, { artisans, legacyPasswordChangeRequired: true })

  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)

  await loginThroughUi(page)

  await expect(page.getByRole('heading', { name: 'Ventes' })).toBeVisible()
  await expect(page.getByText("Aucune vente aujourd'hui")).toBeVisible()

  await page.getByRole('button', { name: '+ Ajouter une vente' }).click()
  const modal = page.locator('.modal-card')
  await expect(modal.getByRole('heading', { name: 'Ajouter une vente' })).toBeVisible()
  await expect(modal.getByLabel('Artisan').locator('option[value]:not([value=""])')).toHaveText([
    'Atelier Marcel',
    'Atelier Emma (Invité)',
  ])

  await modal.getByLabel('Type de paiement').selectOption('CB')
  await modal.getByLabel("Nom de l'article").fill('Bol test E2E')
  await modal.getByLabel('Qté').fill('2')
  await modal.getByLabel('Artisan').selectOption('1')
  await modal.getByLabel('Prix (€)').fill('12')
  await modal.getByRole('button', { name: '+ Ajouter un article' }).click()
  await modal.getByLabel("Nom de l'article").nth(1).fill('Tasse test E2E')
  await modal.getByLabel('Qté').nth(1).fill('1')
  await modal.getByLabel('Artisan').nth(1).selectOption('2')
  await modal.getByLabel('Prix (€)').nth(1).fill('8')
  await modal.getByRole('button', { name: 'Ajouter la vente' }).click()

  const saleRow = page.getByRole('row', { name: /Bol test E2E/ })
  await expect(saleRow).toContainText('Atelier Marcel, Atelier Emma')
  await expect(saleRow).toContainText('Carte Bancaire')
  await expect(saleRow).toContainText(/32,00\s*€/)
})

test('filtre, modifie puis supprime une vente', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-09T10:00:00Z'))
  await installApiMock(page, {
    artisans,
    ventes: [
      {
        id: 10,
        type_paiement: 'CB',
        vendeur_nom: 'Admin E2E',
        date_vente: '2026-07-08',
        created_at: '2026-07-08T11:00:00.000Z',
        articles: [{ id: 1, article: 'Bol filtre', quantite: 1, prix: 20, artisan_id: 1 }],
      },
      {
        id: 11,
        type_paiement: 'Cheque',
        vendeur_nom: 'Admin E2E',
        date_vente: '2026-07-08',
        created_at: '2026-07-08T10:00:00.000Z',
        articles: [
          { id: 2, article: 'Carnet filtre', quantite: 1, prix: 15, artisan_id: 3 },
          { id: 3, article: 'Crayon historique', quantite: 1, prix: 5, artisan_id: 4 },
        ],
      },
    ],
  })
  await loginThroughUi(page)

  await page.getByRole('button', { name: /Toutes les ventes/ }).click()
  await page.locator('#filter-type-paiement').selectOption('Cheque')
  await page.getByRole('button', { name: /Filtrer/ }).click()

  await expect(page.getByText('Carnet filtre')).toBeVisible()
  await expect(page.getByText('Bol filtre')).toBeHidden()

  const filteredRow = page.getByRole('row', { name: /Carnet filtre/ })
  await expect(filteredRow).toContainText('Atelier archivé, Atelier expiré')
  await filteredRow.getByTitle('Modifier').click()

  const editModal = page.locator('.modal-card')
  const artisanSelects = editModal.getByLabel('Artisan')
  const archivedArtisanSelect = artisanSelects.nth(0)
  const expiredArtisanSelect = artisanSelects.nth(1)
  await expect(archivedArtisanSelect).toHaveValue('3')
  await expect(archivedArtisanSelect.locator('option[value="3"]')).toHaveText(
    'Conserver l’artisan actuel',
  )
  await expect(expiredArtisanSelect).toHaveValue('4')
  const expiredArtisanOption = expiredArtisanSelect.locator('option[value="4"]')
  await expect(expiredArtisanOption).toHaveText('Conserver l’artisan actuel')
  await expect(expiredArtisanOption).toBeDisabled()
  await editModal.getByRole('button', { name: '+ Ajouter un article' }).click()
  await expect(artisanSelects.nth(2).locator('option[value="3"], option[value="4"]')).toHaveCount(0)
  await editModal.getByRole('button', { name: "Supprimer l'article n°3" }).click()
  await editModal.getByLabel("Nom de l'article").first().fill('Carnet modifie')
  await editModal.getByLabel('Prix (€)').first().fill('18')
  await editModal.getByRole('button', { name: 'Enregistrer' }).click()

  const updatedRow = page.getByRole('row', { name: /Carnet modifie/ })
  await expect(updatedRow).toContainText('Atelier archivé, Atelier expiré')
  await expect(updatedRow).toContainText('Chèque')
  await expect(updatedRow).toContainText(/23,00\s*€/)

  await updatedRow.getByTitle('Supprimer').click()
  await expect(page.getByRole('heading', { name: 'Supprimer la vente' })).toBeVisible()
  await page.getByRole('button', { name: 'Supprimer' }).click()

  await expect(page.getByText('Carnet modifie')).toBeHidden()
  await expect(page.getByText('Aucune vente')).toBeVisible()
})

test('affiche les totaux par moyen de paiement du jour et du mois', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-08T10:00:00Z'))
  const ventes = [
    { type: 'CB', date: '2026-07-08', article: 'Bol payé par carte', prices: [10.25] },
    {
      type: 'Espece',
      date: '2026-07-08',
      article: 'Tasse payée en espèces',
      prices: [12.25, 8.25],
    },
    { type: 'Cheque', date: '2026-07-08', article: 'Vase payé par chèque', prices: [30.75] },
    { type: 'Espece', date: '2026-07-07', article: 'Soucoupe payée en espèces', prices: [4.25] },
  ].map(({ type, date, article, prices }, index) => ({
    id: index + 1,
    type_paiement: type,
    date_vente: date,
    created_at: `${date}T10:00:00Z`,
    vendeur_nom: 'Admin E2E',
    articles: prices.map((prix, artisanIndex) => ({
      id: index * 2 + artisanIndex + 1,
      article,
      quantite: 1,
      prix,
      artisan_id: artisanIndex + 1,
    })),
  }))
  await installApiMock(page, { ventes })
  await loginThroughUi(page)

  const dailySummary = page.locator('.global-summary-card').filter({ hasText: 'Résumé du jour' })
  const monthlySummary = page.locator('.global-summary-card').filter({ hasText: 'Résumé du mois' })

  const expectPaymentTotals = async (card, cashAmount) => {
    await expect(card).toContainText('Total Espèces')
    await expect(card).toContainText('Total Chèque')
    await expect(card.locator('.stat-value-cb')).toHaveText(/^10,25\s*€$/)
    await expect(card.locator('.stat-value-espece')).toHaveText(cashAmount)
    await expect(card.locator('.stat-value-cheque')).toHaveText(/^30,75\s*€$/)
  }

  await expectPaymentTotals(dailySummary, /^20,50\s*€$/)
  await expect(dailySummary.locator('.stat-value-cb')).toHaveCSS('color', 'rgb(37, 99, 235)')
  await expect(dailySummary.locator('.stat-value-espece')).toHaveCSS('color', 'rgb(5, 150, 105)')
  await expect(dailySummary.locator('.stat-value-cheque')).toHaveCSS('color', 'rgb(217, 119, 6)')

  await page.getByRole('button', { name: /Par mois/ }).click()
  await expectPaymentTotals(monthlySummary, /^24,75\s*€$/)

  await page.getByRole('button', { name: /Toutes les ventes/ }).click()
  await expect(page.getByText('Soucoupe payée en espèces')).toBeVisible()
  await page.getByLabel('Type de paiement').selectOption('CB')
  await page.getByRole('button', { name: /Filtrer/ }).click()
  await expect(page.getByText('Bol payé par carte')).toBeVisible()
  await expect(page.getByText('Soucoupe payée en espèces')).toBeHidden()
  await expect(page.getByText('Vase payé par chèque')).toBeHidden()

  await page.getByRole('button', { name: /Journalier/ }).click()
  await expectPaymentTotals(dailySummary, /^20,50\s*€$/)
})

test('enregistre automatiquement la note de chaque journée sans vente', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-08T10:00:00Z'))
  const { dailyNotes } = await installApiMock(page)
  await loginThroughUi(page)

  const noteField = page.getByRole('textbox', { name: 'Note de la journée' })
  const savedMessage = page.getByText('Note enregistrée.', { exact: true })
  const note = 'Prévoir de la monnaie pour demain.'
  const updatedNote = `${note}\nVérifier le fond de caisse.`

  await expect(page.getByRole('heading', { name: "Aucune vente aujourd'hui" })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enregistrer la note' })).toHaveCount(0)
  await expect(noteField).toHaveValue('')
  await noteField.fill(note)
  await expect(savedMessage).toBeVisible()

  await noteField.fill(updatedNote)
  await page.getByRole('button', { name: 'Afficher le jour précédent' }).click()
  await expect(page.getByLabel('Journée affichée')).toHaveValue('2026-07-07')
  await expect(page.getByRole('heading', { name: 'Aucune vente le 07/07/2026' })).toBeVisible()
  await expect(noteField).toBeEditable()
  await expect(noteField).toHaveValue('')
  await expect.poll(() => dailyNotes.get('2026-07-08')).toBe(updatedNote)

  await page.getByRole('button', { name: "Aujourd'hui", exact: true }).click()
  await expect(noteField).toHaveValue(updatedNote)
  await page.reload()
  await expect(noteField).toHaveValue(updatedNote)

  await noteField.fill('')
  await expect(savedMessage).toBeVisible()
  await page.reload()
  await expect(noteField).toBeEditable()
  await expect(noteField).toHaveValue('')
})

test('affiche le message renvoye par l API quand la connexion echoue', async ({ page }) => {
  await installApiMock(page, { loginSucceeds: false })

  await page.goto('/login')
  await page.getByLabel('Artisan').fill('Administration')
  await page.getByLabel('Mot de passe').fill('mauvais-secret')
  await page.getByRole('button', { name: 'Se connecter' }).click()

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('Nom de boutique ou mot de passe incorrect')).toBeVisible()
})
