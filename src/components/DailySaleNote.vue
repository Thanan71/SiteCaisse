<template>
  <form class="daily-sale-note" @submit.prevent="saveNote">
    <div class="form-group">
      <label for="daily-sale-note">Note de la journée</label>
      <textarea
        id="daily-sale-note"
        v-model="draft"
        rows="3"
        placeholder="Ex. Vente réglée moitié par carte, moitié en espèces."
        :disabled="savedNote === null || saving"
        @input="saved = false"
      ></textarea>
    </div>
    <p v-if="error" class="note-error" role="alert">{{ error }}</p>
    <p v-if="tooLong" class="note-error" role="alert">La note est limitée à 2 000 caractères.</p>
    <div class="note-actions">
      <button
        v-if="!loading && savedNote === null"
        type="button"
        class="btn btn-secondary"
        @click="loadNote"
      >
        Réessayer de charger la note
      </button>
      <button
        v-else
        type="submit"
        class="btn btn-primary"
        :disabled="!canSave"
      >
        {{ saving ? 'Enregistrement...' : 'Enregistrer la note' }}
      </button>
      <span class="note-feedback" role="status">{{ feedback }}</span>
    </div>
  </form>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import api from '../services/api'

const props = defineProps({
  date: { type: String, required: true },
})

const draft = ref('')
const savedNote = ref(null)
const loading = ref(true)
const saving = ref(false)
const saved = ref(false)
const error = ref('')
const url = computed(() => `/api/ventes/notes/${encodeURIComponent(props.date)}`)

const tooLong = computed(() => Array.from(draft.value).length > 2000)
const canSave = computed(
  () =>
    savedNote.value !== null && !saving.value && !tooLong.value && draft.value !== savedNote.value,
)
const feedback = computed(() => {
  if (loading.value) return 'Chargement de la note...'
  return saved.value ? 'Note enregistrée.' : ''
})

function receiveNote(note) {
  if (typeof note !== 'string') throw new TypeError('Réponse de note invalide')
  savedNote.value = note
  draft.value = note
}

async function loadNote() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get(url.value)
    receiveNote(data?.note)
  } catch (err) {
    error.value = err.response?.data?.error || 'Impossible de charger la note.'
  } finally {
    loading.value = false
  }
}

async function saveNote() {
  if (!canSave.value) return

  saving.value = true
  error.value = ''
  try {
    const { data } = await api.put(url.value, { note: draft.value })
    receiveNote(data?.note)
    saved.value = true
  } catch (err) {
    error.value = err.response?.data?.error || 'Impossible d’enregistrer la note.'
  } finally {
    saving.value = false
  }
}

onMounted(loadNote)
</script>

<style scoped>
.daily-sale-note {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

textarea {
  min-height: 88px;
  font: inherit;
  resize: vertical;
}

.note-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.note-error,
.note-feedback {
  font-size: 0.875rem;
}

.note-error {
  color: var(--danger-hover);
}

.note-feedback {
  color: var(--text-secondary);
}
</style>
