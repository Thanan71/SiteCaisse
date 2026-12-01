// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DailySaleNote from '../../../../src/components/DailySaleNote.vue'
import api from '../../../../src/services/api'

vi.mock('../../../../src/services/api', () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

const date = '2026-07-08'
const url = `/api/ventes/notes/${date}`

beforeEach(() => {
  vi.resetAllMocks()
})

describe('DailySaleNote', () => {
  it('protège la note si le chargement échoue et permet de réessayer', async () => {
    api.get
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { note: 'Remarque existante' } })
    const wrapper = mount(DailySaleNote, { props: { date } })
    await flushPromises()

    const textarea = wrapper.get('textarea')
    expect(textarea.element.disabled).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toBe('Impossible de charger la note.')
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(api.get).toHaveBeenLastCalledWith(url)
    expect(textarea.element.value).toBe('Remarque existante')
    expect(textarea.element.disabled).toBe(false)
    expect(wrapper.get('button').element.disabled).toBe(true)
  })

  it('garde le brouillon en cas d’échec et confirme le nouvel enregistrement', async () => {
    const note = 'Vente réglée moitié CB, moitié espèces.\nTicket conservé.'
    api.get.mockResolvedValueOnce({ data: { note: '' } })
    api.put.mockRejectedValueOnce(new Error('Réseau')).mockResolvedValueOnce({ data: { note } })
    const wrapper = mount(DailySaleNote, { props: { date } })
    await flushPromises()

    const textarea = wrapper.get('textarea')
    await textarea.setValue('é'.repeat(2001))
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain('2 000 caractères')
    expect(api.put).not.toHaveBeenCalled()

    await textarea.setValue(note)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(textarea.element.value).toBe(note)
    expect(wrapper.get('[role="alert"]').text()).toBe('Impossible d’enregistrer la note.')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.put).toHaveBeenLastCalledWith(url, { note })
    expect(wrapper.get('[role="status"]').text()).toBe('Note enregistrée.')
    expect(wrapper.get('button').element.disabled).toBe(true)
  })
})
