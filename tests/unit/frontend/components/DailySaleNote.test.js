// @vitest-environment happy-dom

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DailySaleNote from '../../../../src/components/DailySaleNote.vue'
import api from '../../../../src/services/api'

vi.mock('../../../../src/services/api', () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

const date = '2026-07-08'
const url = `/api/ventes/notes/${date}`

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DailySaleNote', () => {
  it('protège la note si le chargement échoue et le relance à la reconnexion', async () => {
    api.get
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { note: 'Remarque existante' } })
    const wrapper = mount(DailySaleNote, { props: { date } })
    await flushPromises()

    const textarea = wrapper.get('textarea')
    expect(textarea.element.disabled).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toBe('Impossible de charger la note.')
    window.dispatchEvent(new Event('online'))
    await flushPromises()

    expect(api.get).toHaveBeenLastCalledWith(url)
    expect(textarea.element.value).toBe('Remarque existante')
    expect(textarea.element.disabled).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('garde le brouillon en cas d’échec et confirme le nouvel enregistrement', async () => {
    const note = 'Vente réglée moitié CB, moitié espèces.\nTicket conservé.'
    api.get.mockResolvedValueOnce({ data: { note: '' } })
    api.put.mockRejectedValueOnce(new Error('Réseau')).mockResolvedValueOnce({ data: { note } })
    const wrapper = mount(DailySaleNote, { props: { date } })
    await flushPromises()

    const textarea = wrapper.get('textarea')
    await textarea.setValue('é'.repeat(2001))
    await vi.advanceTimersByTimeAsync(500)
    expect(wrapper.get('[role="alert"]').text()).toContain('2 000 caractères')
    expect(api.put).not.toHaveBeenCalled()

    await textarea.setValue(note)
    await vi.advanceTimersByTimeAsync(500)
    expect(textarea.element.value).toBe(note)
    expect(wrapper.get('[role="alert"]').text()).toBe('Impossible d’enregistrer la note.')

    window.dispatchEvent(new Event('online'))
    await flushPromises()
    expect(api.put).toHaveBeenLastCalledWith(url, { note })
    expect(wrapper.get('[role="status"]').text()).toBe('Note enregistrée.')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('temporise les saisies rapides et enregistre dans l’ordre pendant un PUT', async () => {
    const { promise: firstSave, resolve: resolveFirstSave } = Promise.withResolvers()
    api.get.mockResolvedValueOnce({ data: { note: '' } })
    api.put
      .mockReturnValueOnce(firstSave)
      .mockResolvedValueOnce({ data: { note: 'Troisième saisie' } })
    const wrapper = mount(DailySaleNote, { props: { date } })
    await flushPromises()

    const textarea = wrapper.get('textarea')
    await textarea.setValue('Première saisie')
    await vi.advanceTimersByTimeAsync(400)
    await textarea.setValue('Deuxième saisie')
    await vi.advanceTimersByTimeAsync(400)
    expect(api.put).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(100)
    expect(api.put).toHaveBeenCalledWith(url, { note: 'Deuxième saisie' })
    expect(textarea.element.disabled).toBe(false)

    await textarea.setValue('Troisième saisie')
    await vi.advanceTimersByTimeAsync(500)
    expect(api.put).toHaveBeenCalledTimes(1)

    resolveFirstSave({ data: { note: 'Deuxième saisie' } })
    await flushPromises()
    expect(api.put).toHaveBeenLastCalledWith(url, { note: 'Troisième saisie' })
    expect(textarea.element.value).toBe('Troisième saisie')
    expect(wrapper.get('[role="status"]').text()).toBe('Note enregistrée.')
  })
})
