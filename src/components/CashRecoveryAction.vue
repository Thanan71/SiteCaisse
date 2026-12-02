<template>
  <span v-if="!isCashShare">—</span>
  <span v-else-if="typeof vente.argent_recupere !== 'boolean'" class="cash-status-unavailable">
    Indisponible
  </span>
  <div v-else class="cash-recovery-action" :aria-busy="pending">
    <span :class="vente.argent_recupere ? 'cash-status-recovered' : 'cash-status-pending'">
      {{ vente.argent_recupere ? 'Récupéré' : 'À récupérer' }}
    </span>
    <button
      v-if="canConfirm"
      type="button"
      class="btn btn-primary"
      :disabled="pending"
      @click="updateRecovery(true)"
    >
      Argent récupéré
    </button>
    <button
      v-if="canCancel"
      type="button"
      class="btn btn-secondary"
      :disabled="pending"
      @click="updateRecovery(false)"
    >
      Annuler la confirmation
    </button>
    <span v-if="error" class="cash-recovery-error" role="alert">{{ error }}</span>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useAuthStore } from '../store/auth'
import { useRapportsStore } from '../store/rapports'

const props = defineProps({
  vente: { type: Object, required: true },
})

const authStore = useAuthStore()
const rapportsStore = useRapportsStore()
const error = ref('')

const artisanId = computed(() => Number(props.vente.artisan_id))
const isCashShare = computed(
  () =>
    props.vente.type_paiement === 'Espece' &&
    Number.isSafeInteger(artisanId.value) &&
    artisanId.value > 0,
)
const canConfirm = computed(
  () =>
    props.vente.argent_recupere === false &&
    ['permanent', 'temporaire'].includes(authStore.user?.role) &&
    Number(authStore.user?.id) === artisanId.value,
)
const canCancel = computed(() => props.vente.argent_recupere === true && authStore.isAdmin)
const pending = computed(() => rapportsStore.isCashRecoveryPending(props.vente.id, artisanId.value))

async function updateRecovery(recovered) {
  error.value = ''
  try {
    await rapportsStore.updateCashRecovery(props.vente.id, artisanId.value, recovered)
  } catch (err) {
    error.value = err.response?.data?.error || 'Impossible de modifier la confirmation.'
  }
}
</script>

<style scoped>
.cash-recovery-action {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.cash-recovery-action .btn {
  padding: 6px 10px;
  font-size: 0.8rem;
  white-space: nowrap;
}

.cash-status-recovered {
  color: #047857;
  font-weight: 600;
}

.cash-status-pending {
  color: #92400e;
}

.cash-status-unavailable {
  color: var(--text-secondary);
}

.cash-recovery-error {
  color: #b91c1c;
  font-size: 0.8rem;
}
</style>
