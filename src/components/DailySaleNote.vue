<template>
  <div class="daily-sale-note">
    <div class="form-group">
      <label for="daily-sale-note">Note de la journée</label>
      <textarea
        id="daily-sale-note"
        v-model="draft"
        rows="3"
        placeholder="Ex. Vente réglée moitié par carte, moitié en espèces."
        :disabled="!loaded"
        @input="scheduleSave"
        @blur="saveNote"
      ></textarea>
    </div>
    <p v-if="error" class="note-error" role="alert">{{ error }}</p>
    <p v-if="tooLong" class="note-error" role="alert">La note est limitée à 2 000 caractères.</p>
    <span class="note-feedback" role="status">{{ feedback }}</span>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { fetchDailySaleNote, saveDailySaleNote } from '../services/dailySaleNotes'

const props = defineProps({
  date: { type: String, required: true },
})

const draft = ref('')
const queuedNote = ref(null)
const loaded = ref(false)
const loading = ref(true)
const saving = ref(false)
const saved = ref(false)
const error = ref('')
let saveTimeout
let latestSave

const tooLong = computed(() => Array.from(draft.value).length > 2000)
const canSave = computed(() => loaded.value && !tooLong.value && draft.value !== queuedNote.value)
const feedback = computed(() => {
  if (loading.value) return 'Chargement de la note...'
  if (saving.value || (canSave.value && !error.value)) return 'Enregistrement automatique...'
  return saved.value ? 'Note enregistrée.' : ''
})

async function loadNote() {
  loading.value = true
  error.value = ''
  try {
    const note = await fetchDailySaleNote(props.date)
    queuedNote.value = note
    draft.value = note
    loaded.value = true
  } catch (err) {
    error.value = err.response?.data?.error || 'Impossible de charger la note.'
  } finally {
    loading.value = false
  }
}

function scheduleSave() {
  clearTimeout(saveTimeout)
  error.value = ''
  saved.value = false
  if (canSave.value) saveTimeout = setTimeout(saveNote, 500)
}

async function saveNote() {
  clearTimeout(saveTimeout)
  if (!canSave.value) return

  const note = draft.value
  queuedNote.value = note
  saving.value = true
  error.value = ''
  const request = saveDailySaleNote(props.date, note)
  latestSave = request
  try {
    const persistedNote = await request
    if (latestSave !== request) return
    queuedNote.value = persistedNote
    if (draft.value === note) draft.value = persistedNote
    saved.value = draft.value === persistedNote
  } catch (err) {
    if (latestSave !== request) return
    queuedNote.value = null
    error.value = err.response?.data?.error || 'Impossible d’enregistrer la note.'
  } finally {
    if (latestSave === request) saving.value = false
  }
}

function resumeSync() {
  if (loading.value) return
  if (loaded.value) void saveNote()
  else void loadNote()
}

onMounted(() => {
  window.addEventListener('online', resumeSync)
  void loadNote()
})

onBeforeUnmount(() => {
  window.removeEventListener('online', resumeSync)
  void saveNote()
})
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
