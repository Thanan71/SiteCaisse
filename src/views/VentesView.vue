<template>
  <div class="ventes-page">
    <div class="page-header">
      <div>
        <h1>Ventes</h1>
        <p class="page-subtitle">Liste des ventes enregistrées</p>
      </div>
      <button class="btn btn-primary" @click="showModal = true">
        + Ajouter une vente
      </button>
    </div>

    <!-- Filtres avancés -->
    <div class="filters-card">
      <div class="filters-row">
        <div class="filter-group">
          <label for="filter-date-debut">Date début</label>
          <input
            id="filter-date-debut"
            type="date"
            v-model="localFilters.date_debut"
            class="filter-input"
          />
        </div>
        <div class="filter-group">
          <label for="filter-date-fin">Date fin</label>
          <input
            id="filter-date-fin"
            type="date"
            v-model="localFilters.date_fin"
            class="filter-input"
          />
        </div>
        <div class="filter-group">
          <label for="filter-type-paiement">Type de paiement</label>
          <select
            id="filter-type-paiement"
            v-model="localFilters.type_paiement"
            class="filter-input"
          >
            <option value="">Tous</option>
            <option value="CB">Carte Bancaire</option>
            <option value="Espece">Espèce</option>
            <option value="Cheque">Chèque</option>
          </select>
        </div>
        <div class="filter-actions">
          <button class="btn btn-sm btn-primary" @click="applyFilters">
            🔍 Filtrer
          </button>
          <button
            v-if="ventesStore.hasActiveFilters"
            class="btn btn-sm btn-secondary"
            @click="resetFilters"
          >
            ✕ Réinitialiser
          </button>
        </div>
      </div>
      <div v-if="ventesStore.hasActiveFilters" class="active-filters-info">
        <span class="badge badge-info">
          Filtres actifs
        </span>
        <span v-if="localFilters.date_debut" class="filter-chip">
          Du {{ formatDate(localFilters.date_debut) }}
        </span>
        <span v-if="localFilters.date_fin" class="filter-chip">
          Au {{ formatDate(localFilters.date_fin) }}
        </span>
        <span v-if="localFilters.type_paiement" class="filter-chip">
          {{ getPaymentLabel(localFilters.type_paiement) }}
        </span>
      </div>
    </div>

    <!-- Sous-navigation -->
    <TabNav
      v-model="activeTab"
      :tabs="[
        { key: 'journalier', label: 'Journalier', icon: '📆' },
        { key: 'mensuel', label: 'Par mois', icon: '📅' },
        { key: 'toutes', label: 'Toutes les ventes', icon: '📋' },
      ]"
      @change="setActiveTab"
    />

    <!-- Onglet : Toutes les ventes -->
    <div v-if="activeTab === 'toutes'">
      <div v-if="ventesStore.loading && !ventesStore.ventes.length" class="loading-state">
        <div class="spinner"></div>
        <p>Chargement des ventes...</p>
      </div>

      <div v-else-if="ventesStore.error" class="error-state">
        <p>{{ ventesStore.error }}</p>
        <button class="btn btn-secondary" @click="ventesStore.fetchVentes()">Réessayer</button>
      </div>

      <div v-else-if="!ventesStore.ventes.length" class="empty-state">
        <div class="empty-icon">📋</div>
        <h3>Aucune vente</h3>
        <p>Commencez par ajouter une vente</p>
      </div>

      <div v-else>
        <VentesTable
          :ventes="ventesStore.ventes"
          show-artisan
          show-vendeur
          show-actions
          @edit="openEdit"
          @delete="handleDelete"
        />

        <!-- Pagination -->
        <div v-if="ventesStore.pagination.totalPages > 1" class="pagination-bar">
          <div class="pagination-info">
            Page {{ ventesStore.pagination.page }} / {{ ventesStore.pagination.totalPages }}
            ({{ ventesStore.pagination.total }} ventes)
          </div>
          <div class="pagination-controls">
            <button
              class="btn btn-pagination"
              :disabled="!ventesStore.hasPrevPage"
              @click="ventesStore.prevPage()"
            >
              ◀ Précédent
            </button>
            <button
              v-for="p in displayedPages"
              :key="p"
              class="btn btn-pagination"
              :class="{ active: p === ventesStore.pagination.page }"
              @click="ventesStore.goToPage(p)"
            >
              {{ p }}
            </button>
            <button
              class="btn btn-pagination"
              :disabled="!ventesStore.hasNextPage"
              @click="ventesStore.nextPage()"
            >
              Suivant ▶
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Onglet : Par mois -->
    <!-- Onglet : Journalier -->
    <div v-if="activeTab === 'journalier'">
      <div class="day-navigation" aria-label="Navigation entre les journées de vente">
        <button
          type="button"
          class="btn btn-secondary day-navigation-button"
          data-testid="day-prev"
          aria-label="Afficher le jour précédent"
          @click="goToPreviousDay"
        >
          ◀ Précédent
        </button>

        <div class="day-navigation-current">
          <label for="daily-date-picker">Journée affichée</label>
          <input
            id="daily-date-picker"
            v-model="selectedDailyDate"
            type="date"
            :max="currentDateISO"
            class="day-date-input"
            @change="onDailyDateChange"
          />
          <strong class="day-date-label">{{ dailyDateLabel }}</strong>
        </div>

        <div class="day-navigation-actions">
          <button
            v-if="!isViewingToday"
            type="button"
            class="btn btn-secondary"
            data-testid="day-today"
            @click="goToToday"
          >
            Aujourd'hui
          </button>
          <button
            type="button"
            class="btn btn-secondary day-navigation-button"
            data-testid="day-next"
            :disabled="isViewingToday"
            aria-label="Afficher le jour suivant"
            @click="goToNextDay"
          >
            Suivant ▶
          </button>
        </div>
      </div>

      <div v-if="ventesStore.loading && !ventesStore.ventes.length" class="loading-state">
        <div class="spinner"></div>
        <p>Chargement des ventes de la journée...</p>
      </div>

      <div v-else-if="ventesStore.error" class="error-state">
        <p>{{ ventesStore.error }}</p>
        <button class="btn btn-secondary" @click="fetchJournalier()">Réessayer</button>
      </div>

      <div v-else-if="!dailyVentes.length" class="empty-state">
        <div class="empty-icon">📆</div>
        <h3>{{ dailyEmptyTitle }}</h3>
        <p>Aucune vente n'a été enregistrée pour cette journée</p>
      </div>

      <VentesTable
        v-else
        :ventes="dailyVentes"
        :summary="dailySummary"
        totalLabel="Total journée"
        show-artisan
        show-vendeur
        show-actions
        @edit="openEdit"
        @delete="handleDelete"
      />

      <SummaryCard
        :title="dailySummaryTitle"
        :show-stats="!ventesStore.loading && !ventesStore.error"
        :total-articles="dailySummary.total_articles"
        :total-montant="dailySummary.total_montant"
        :total-cb="dailySummary.total_cb"
        :total-espece="dailySummary.total_espece"
        :total-cheque="dailySummary.total_cheque"
        :total-commission="dailySummary.commission_cb"
        :commission-detail="dailySummary.commission_cb > 0 ? `Taux : Permanent ${dailySummary.taux_commission}%` : ''"
        variant="warning"
      >
        <DailySaleNote :key="selectedDailyDate" :date="selectedDailyDate" />
      </SummaryCard>
    </div>
    <div v-if="activeTab === 'mensuel'">
      <!-- Sélecteur de mois avec mois courant par défaut -->
      <MonthSelector v-model="selectedMonth" @change="onMonthChange" />

      <DataState
        :loading="rapportsStore.loadingMois && !rapportsStore.rapportMois"
        :empty="!rapportsStore.loadingMois && !rapportsStore.rapportMois"
        empty-icon="📅"
        empty-title="Sélectionnez un mois"
        empty-message="Choisissez un mois dans le sélecteur ci-dessus"
        loading-text="Chargement des ventes du mois..."
      >
        <div class="month-block">
          <h2 class="month-title">{{ formatMonthLabel(selectedMonth) }}</h2>

          <DataState
            :empty="!rapportsStore.rapportMois.groupes.length"
            empty-icon="📭"
            empty-title=""
            empty-message="Aucune vente pour ce mois"
          >
            <div class="month-table-container">
              <VentesTable
                :ventes="monthlyVentes"
                row-key-prefix="mens-"
                show-artisan
                show-vendeur
                show-actions
                @edit="openEdit"
                @delete="handleDelete"
              />
            </div>
          </DataState>

          <!-- Résumé du mois -->
          <SummaryCard
            title="Résumé du mois"
            :total-articles="rapportsStore.rapportMois.total.total_articles"
            :total-montant="rapportsStore.rapportMois.total.total_montant"
            :total-cb="rapportsStore.rapportMois.total.total_cb"
            :total-espece="rapportsStore.monthlyPaymentTotals.total_espece"
            :total-cheque="rapportsStore.monthlyPaymentTotals.total_cheque"
            :total-commission="rapportsStore.rapportMois.total.total_commission"
            :commission-detail="rapportsStore.rapportMois.total.total_commission > 0 && rapportsStore.rapportMois.parametres
              ? `Taux généraux : Permanent (CB) ${rapportsStore.rapportMois.parametres.commission_cb_permanent}% / Invité (tous paiements) ${rapportsStore.rapportMois.parametres.commission_cb_temporaire}%`
              : ''"
            variant="warning"
          />
        </div>
      </DataState>
    </div>

    <!-- Modal d'ajout -->
    <VenteFormModal mode="create" :show="showModal" @close="showModal = false" @saved="handleVenteSaved" />

    <!-- Modal de modification -->
    <VenteFormModal
      v-if="editingVente"
      mode="edit"
      :show="!!editingVente"
      :vente="editingVente"
      @close="editingVente = null"
      @saved="handleVenteSaved"
    />

    <!-- Modal de confirmation de suppression -->
    <ConfirmModal
      :show="showDeleteModal"
      title="Supprimer la vente"
      message="Êtes-vous sûr de vouloir supprimer cette vente ?"
      warning="Cette action est irréversible."
      confirmText="Supprimer"
      variant="danger"
      :loading="deleting"
      loadingText="Suppression en cours..."
      @confirm="confirmDelete"
      @cancel="closeDeleteModal"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import ConfirmModal from '../components/ConfirmModal.vue'
import DailySaleNote from '../components/DailySaleNote.vue'
import DataState from '../components/DataState.vue'
import MonthSelector from '../components/MonthSelector.vue'
import SummaryCard from '../components/SummaryCard.vue'
import TabNav from '../components/TabNav.vue'
import VenteFormModal from '../components/VenteFormModal.vue'
import VentesTable from '../components/VentesTable.vue'
import { useRapportsStore } from '../store/rapports'
import { useVentesStore } from '../store/ventes'
import { formatDate, formatMonthLabel, formatPrice, getPaymentLabel } from '../utils/formatters'
import { summarizePayments } from '../utils/sales'

const ventesStore = useVentesStore()
const rapportsStore = useRapportsStore()
const showModal = ref(false)
const editingVente = ref(null)
const activeTab = ref('journalier')

// État de la suppression
const showDeleteModal = ref(false)
const deletingId = ref(null)
const deleting = ref(false)

// État local pour les filtres (copie avant application)
const localFilters = ref({
  date_debut: '',
  date_fin: '',
  type_paiement: '',
})

// Mois courant au format YYYY-MM
const now = new Date()
const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
const selectedMonth = ref(currentMonth)
// Date courante ISO (YYYY-MM-DD)
const currentDateISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const selectedDailyDate = ref(currentDateISO)

const isViewingToday = computed(() => selectedDailyDate.value === currentDateISO)

const dailyDateLabel = computed(() => {
  const date = parseIsoDate(selectedDailyDate.value)
  if (!date) return ''
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
})

const dailyEmptyTitle = computed(() =>
  isViewingToday.value
    ? "Aucune vente aujourd'hui"
    : `Aucune vente le ${formatDate(selectedDailyDate.value)}`,
)

const dailySummaryTitle = computed(() =>
  isViewingToday.value ? 'Résumé du jour' : `Résumé du ${formatDate(selectedDailyDate.value)}`,
)

onMounted(() => {
  // Par défaut on charge les ventes du jour et le rapport du mois courant
  fetchJournalier()
  rapportsStore.fetchRapportByMonth(currentMonth)
})

function onMonthChange() {
  if (selectedMonth.value) {
    rapportsStore.fetchRapportByMonth(selectedMonth.value)
  }
}

function setActiveTab(tab) {
  activeTab.value = tab
  if (tab === 'journalier') {
    fetchJournalier()
  } else if (tab === 'toutes') {
    ventesStore.fetchVentes({ page: 1 })
  } else if (tab === 'mensuel') {
    if (selectedMonth.value) rapportsStore.fetchRapportByMonth(selectedMonth.value)
  }
}

function parseIsoDate(dateISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO || '')) return null
  const [year, month, day] = dateISO.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function shiftIsoDate(dateISO, days) {
  const date = parseIsoDate(dateISO)
  if (!date) return currentDateISO
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

async function onDailyDateChange() {
  if (!selectedDailyDate.value) {
    selectedDailyDate.value = currentDateISO
  } else if (selectedDailyDate.value > currentDateISO) {
    selectedDailyDate.value = currentDateISO
  }
  await fetchJournalier()
}

async function goToPreviousDay() {
  selectedDailyDate.value = shiftIsoDate(selectedDailyDate.value, -1)
  await fetchJournalier()
}

async function goToNextDay() {
  if (isViewingToday.value) return
  const nextDate = shiftIsoDate(selectedDailyDate.value, 1)
  selectedDailyDate.value = nextDate > currentDateISO ? currentDateISO : nextDate
  await fetchJournalier()
}

async function goToToday() {
  selectedDailyDate.value = currentDateISO
  await fetchJournalier()
}

async function fetchJournalier() {
  await ventesStore.fetchVentes({
    page: 1,
    limit: 1000,
    allPages: true,
    date_debut: selectedDailyDate.value,
    date_fin: selectedDailyDate.value,
    type_paiement: '',
  })
}

/**
 * Calcule les pages à afficher dans la pagination.
 * Affiche max 5 pages autour de la page courante.
 */
const displayedPages = computed(() => {
  const { page, totalPages } = ventesStore.pagination
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  let start = Math.max(1, page - 2)
  let end = Math.min(totalPages, page + 2)
  if (start === 1) end = Math.min(5, totalPages)
  if (end === totalPages) start = Math.max(1, totalPages - 4)
  return Array.from({ length: end - start + 1 }, (_, i) => start + i)
})

const monthlyVentes = computed(() => flattenGroupVentes(rapportsStore.rapportMois?.groupes || []))

function applyFilters() {
  ventesStore.applyFilters({ ...localFilters.value })
}

function resetFilters() {
  localFilters.value = { date_debut: '', date_fin: '', type_paiement: '' }
  ventesStore.resetFilters()
}

async function handleVenteSaved() {
  editingVente.value = null
  if (activeTab.value === 'mensuel' && selectedMonth.value) {
    await rapportsStore.fetchRapportByMonth(selectedMonth.value)
  }
  if (activeTab.value === 'journalier') {
    await fetchJournalier()
  }
}

function openEdit(vente) {
  editingVente.value = { ...vente }
}

function handleDelete(id) {
  deletingId.value = id
  showDeleteModal.value = true
}

function closeDeleteModal() {
  showDeleteModal.value = false
  deletingId.value = null
}

function flattenGroupVentes(groupes) {
  const ventesById = new Map()

  for (const groupe of groupes) {
    for (const vente of groupe.ventes) {
      const existing = ventesById.get(vente.id)
      if (!existing) {
        ventesById.set(vente.id, {
          ...vente,
          artisan_nom: groupe.artisan_nom,
          articles: [...(vente.articles || [])],
        })
        continue
      }

      existing.articles.push(...(vente.articles || []))
      existing.artisan_nom = mergeArtisanNames(existing.artisan_nom, groupe.artisan_nom)
    }
  }

  const ventes = Array.from(ventesById.values()).map((vente) => ({
    ...vente,
    total_articles: vente.articles.reduce(
      (total, article) => total + (Number(article.quantite) || 0),
      0,
    ),
    total_montant: vente.articles.reduce(
      (total, article) => total + (Number(article.prix) || 0) * (Number(article.quantite) || 0),
      0,
    ),
  }))

  // Trier par created_at (plus récent en premier)
  return ventes.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

function mergeArtisanNames(current, next) {
  return [...new Set([...(current ? current.split(', ') : []), next].filter(Boolean))].join(', ')
}

const dailyVentes = computed(() => {
  const ventes = ventesStore.ventes || []
  const filtered = ventes.filter((v) => {
    const dateStr = v.date_vente
      ? String(v.date_vente).slice(0, 10)
      : v.created_at
        ? new Date(v.created_at).toISOString().slice(0, 10)
        : ''
    return dateStr === selectedDailyDate.value
  })
  return filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
})

const dailySummary = computed(() => {
  const ventes = dailyVentes.value || []
  const total_articles = ventes.reduce((s, v) => s + (Number(v.total_articles) || 0), 0)
  const total_montant = ventes.reduce((s, v) => s + (Number(v.total_montant) || 0), 0)
  const taux_commission = rapportsStore.rapportMois?.parametres?.commission_cb_permanent || 0
  const commission_cb = 0 // calcul de commission non disponible ici sans règles serveur
  return {
    total_articles,
    total_montant,
    ...summarizePayments(ventes),
    commission_cb,
    taux_commission,
  }
})

async function confirmDelete() {
  if (!deletingId.value) return

  deleting.value = true

  try {
    await ventesStore.deleteVente(deletingId.value)
    closeDeleteModal()
    if (activeTab.value === 'mensuel' && selectedMonth.value) {
      await rapportsStore.fetchRapportByMonth(selectedMonth.value)
    }
    if (activeTab.value === 'journalier') {
      await fetchJournalier()
    }
  } catch (err) {
    closeDeleteModal()
    alert('Erreur lors de la suppression')
  } finally {
    deleting.value = false
  }
}
</script>

<style scoped>
.ventes-page {
  padding: 24px;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

/* Filtres */
.filters-card {
  background: white;
  border-radius: 12px;
  padding: 20px 24px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  margin-bottom: 24px;
}

.filters-row {
  display: flex;
  gap: 16px;
  align-items: flex-end;
  flex-wrap: wrap;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 160px;
}

.filter-group label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #374151;
}

.filter-input {
  padding: 8px 12px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 0.85rem;
  background: white;
  transition: border-color 0.2s;
}

.filter-input:focus {
  outline: none;
  border-color: #4f46e5;
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1);
}

.filter-actions {
  display: flex;
  gap: 8px;
  align-items: flex-end;
  padding-bottom: 1px;
}

.btn-sm {
  padding: 8px 14px;
  font-size: 0.85rem;
}

.active-filters-info {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e2e8f0;
  flex-wrap: wrap;
}

.badge-info {
  background: #dbeafe;
  color: #2563eb;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
}

.filter-chip {
  background: #f1f5f9;
  color: #475569;
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 0.8rem;
}

.day-navigation {
  display: grid;
  grid-template-columns: auto minmax(220px, 1fr) auto;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
  padding: 16px 20px;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.day-navigation-current {
  display: grid;
  justify-items: center;
  gap: 4px;
  min-width: 0;
}

.day-navigation-current label {
  color: #64748b;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.day-date-input {
  width: min(220px, 100%);
  padding: 7px 10px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: white;
  color: #1e293b;
  font: inherit;
  font-size: 0.9rem;
  text-align: center;
}

.day-date-input:focus {
  outline: none;
  border-color: #4f46e5;
  box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1);
}

.day-date-label {
  color: #1e293b;
  font-size: 0.95rem;
  text-align: center;
  text-transform: capitalize;
}

.day-navigation-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.day-navigation-button {
  white-space: nowrap;
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.empty-icon {
  font-size: 3rem;
  margin-bottom: 16px;
}

.empty-state h3 {
  margin: 0 0 8px;
  color: #1e293b;
}

.empty-state p {
  color: #64748b;
  margin: 0;
}

/* Bloc mensuel */
.month-block {
  margin-bottom: 48px;
  padding-bottom: 32px;
  border-bottom: 3px solid #e2e8f0;
}

.month-block:last-of-type {
  border-bottom: none;
  margin-bottom: 32px;
}

.month-title {
  font-size: 1.4rem;
  color: #4f46e5;
  margin: 0 0 24px;
  padding-bottom: 12px;
  border-bottom: 2px solid #4f46e5;
  display: flex;
  align-items: center;
  gap: 8px;
}

.month-title::before {
  content: '📅';
  font-size: 1.3rem;
}

.month-table-container {
  margin-bottom: 24px;
}

.month-table-container .actions-cell {
  white-space: nowrap;
}

/* Pagination */
.pagination-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-top: 1px solid #e2e8f0;
  flex-wrap: wrap;
  gap: 12px;
}

.pagination-info {
  font-size: 0.85rem;
  color: #64748b;
}

.pagination-controls {
  display: flex;
  gap: 6px;
  align-items: center;
}

.btn-pagination {
  padding: 6px 12px;
  font-size: 0.8rem;
  background: #f8fafc;
  color: #475569;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-weight: 500;
}

.btn-pagination:hover:not(:disabled) {
  background: #e2e8f0;
  border-color: #cbd5e1;
}

.btn-pagination.active {
  background: #4f46e5;
  color: white;
  border-color: #4f46e5;
}

.btn-pagination:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 900px) {
  .day-navigation {
    grid-template-columns: 1fr 1fr;
  }

  .day-navigation-current {
    grid-column: 1 / -1;
    grid-row: 1;
  }

  .day-navigation-actions {
    justify-content: flex-end;
  }
}

@media (max-width: 600px) {
  .ventes-page {
    padding: 16px;
  }

  .day-navigation {
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding: 14px;
  }

  .day-navigation-button,
  .day-navigation-actions,
  .day-navigation-actions .btn {
    width: 100%;
  }

  .day-navigation-actions {
    flex-direction: column-reverse;
  }

  .day-navigation-button {
    justify-content: center;
  }
}
</style>
