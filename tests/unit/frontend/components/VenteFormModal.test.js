// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VenteFormModal from '../../../../src/components/VenteFormModal.vue'
import { artisansFixture, ventesFixture } from '../../fixtures/salesFixtures'

const artisansStoreMock = vi.hoisted(() => ({
  fetchSaleArtisans: vi.fn(async () => []),
}))

const ventesStoreMock = vi.hoisted(() => ({
  addVente: vi.fn(async () => ({ id: 1 })),
  updateVente: vi.fn(async () => true),
}))

vi.mock('../../../../src/store/artisans', () => ({
  useArtisansStore: () => artisansStoreMock,
}))

vi.mock('../../../../src/store/ventes', () => ({
  useVentesStore: () => ventesStoreMock,
}))

const artisans = artisansFixture
const ventes = ventesFixture

beforeEach(() => {
  artisansStoreMock.fetchSaleArtisans.mockClear()
  artisansStoreMock.fetchSaleArtisans.mockResolvedValue(artisans)

  ventesStoreMock.addVente.mockClear()
  ventesStoreMock.addVente.mockResolvedValue({ id: 1 })
  ventesStoreMock.updateVente.mockClear()
  ventesStoreMock.updateVente.mockResolvedValue(true)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('VenteFormModal', () => {
  it('propose seulement les artisans disponibles au jour courant à Paris', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-07-08T22:30:00Z'))
    artisansStoreMock.fetchSaleArtisans.mockResolvedValueOnce([
      ...artisans,
      { id: 4, nom: 'Camille', role: 'temporaire', est_actif: true, date_fin: '2026-07-08' },
      { id: 5, nom: 'Diane', role: 'temporaire', est_actif: true, date_fin: '2026-07-09' },
      { id: 6, nom: 'Émile', role: 'permanent', est_actif: true, date_fin: '2026-07-08' },
    ])
    const wrapper = mount(VenteFormModal, {
      props: { mode: 'create', show: true },
    })
    await flushPromises()

    const select = wrapper.find('#create-vente-article-artisan-0')
    const optionLabels = select.findAll('option').map((option) => option.text())
    const groupLabels = select.findAll('optgroup').map((group) => group.attributes('label'))

    expect(artisansStoreMock.fetchSaleArtisans).toHaveBeenCalledOnce()
    expect(groupLabels).toEqual(['Artisans permanents', 'Invités'])
    expect(optionLabels).toEqual(['Choisir un artisan...', 'Atelier Alice', 'Diane (Invité)'])

    await select.setValue('5')
    expect(select.element.value).toBe('5')
    expect(wrapper.find('.artisan-select-hint').text()).toContain('(Invité)')
  })

  it('cree et modifie une vente depuis la modale', async () => {
    const createWrapper = mount(VenteFormModal, {
      props: { mode: 'create', show: true },
    })
    await flushPromises()

    await createWrapper.find('#create-vente-date').setValue('2026-07-08')
    await createWrapper.find('#create-vente-paiement').setValue('CB')
    await createWrapper.find('#create-vente-article-name-0').setValue('Bol')
    await createWrapper.find('#create-vente-article-qty-0').setValue(2)
    await createWrapper.find('#create-vente-article-artisan-0').setValue('2')
    await createWrapper.find('#create-vente-article-price-0').setValue(12)
    await createWrapper.find('form').trigger('submit')
    await flushPromises()

    expect(ventesStoreMock.addVente).toHaveBeenCalledWith({
      articles: [{ article: 'Bol', artisan_id: 2, prix: 12, quantite: 2 }],
      date_vente: '2026-07-08',
      type_paiement: 'CB',
    })
    expect(createWrapper.emitted('saved')).toHaveLength(1)
    expect(createWrapper.emitted('close')).toHaveLength(1)

    const editWrapper = mount(VenteFormModal, {
      props: {
        mode: 'edit',
        show: true,
        vente: ventes[0],
      },
    })
    await flushPromises()
    expect(editWrapper.text()).toContain('Modifier la vente')

    expect(editWrapper.find('#edit-vente-article-artisan-0 option[value="3"]').exists()).toBe(false)
    const historicalSelect = editWrapper.get('#edit-vente-article-artisan-1')
    expect(historicalSelect.element.value).toBe('3')
    const historicalOption = historicalSelect.get('option[value="3"]')
    expect(historicalOption.text()).toBe('Conserver l’artisan actuel')
    expect(historicalOption.element.disabled).toBe(true)

    await editWrapper.find('form').trigger('submit')
    await flushPromises()
    expect(ventesStoreMock.updateVente).toHaveBeenCalledWith(10, {
      articles: [
        { article: 'Bol', artisan_id: 2, prix: 12, quantite: 2 },
        { article: 'Tasse', artisan_id: 3, prix: 8, quantite: 1 },
      ],
      date_vente: '2026-07-08',
      type_paiement: 'CB',
    })
    expect(editWrapper.emitted('saved')).toHaveLength(1)
  })

  it('affiche le total et place le focus sur un nouvel article', async () => {
    const wrapper = mount(VenteFormModal, {
      attachTo: document.body,
      props: { mode: 'create', show: true },
    })
    await flushPromises()

    await wrapper.find('#create-vente-article-name-0').setValue('Bol')
    await wrapper.find('#create-vente-article-qty-0').setValue(2)
    await wrapper.find('#create-vente-article-price-0').setValue(12)

    expect(wrapper.find('.sale-summary').text()).toContain('2 articles')
    expect(wrapper.find('.sale-summary').text()).toMatch(/24,00\s*€/)

    await wrapper.find('.section-title .btn').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('.article-row')).toHaveLength(2)
    expect(wrapper.find('.sale-summary').text()).toContain('2 lignes')
    expect(document.activeElement?.id).toBe('create-vente-article-name-1')

    wrapper.unmount()
  })
})
