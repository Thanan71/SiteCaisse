import { describe, expect, it, vi } from 'vitest'
import { loadCjsWithMocks } from '../../helpers/loadCjsWithMocks'

describe('cashRecoveryService', () => {
  it.each([
    true,
    false,
  ])('envoie le même statut demandé (%s) à chaque appel du RPC', async (recovered) => {
    const rpc = vi.fn(async () => ({ data: recovered, error: null }))
    const { loaded, restore } = loadCjsWithMocks('api/services/cashRecoveryService.cjs', {
      'api/db.cjs': { getSupabase: () => ({ rpc }) },
    })

    try {
      await expect(loaded.setCashRecoveryStatus(23, 2, recovered)).resolves.toBe(recovered)
      await expect(loaded.setCashRecoveryStatus(23, 2, recovered)).resolves.toBe(recovered)
      const call = [
        'set_vente_argent_recupere',
        {
          p_vente_id: 23,
          p_artisan_id: 2,
          p_recupere: recovered,
        },
      ]
      expect(rpc.mock.calls).toEqual([call, call])
    } finally {
      restore()
    }
  })
})
