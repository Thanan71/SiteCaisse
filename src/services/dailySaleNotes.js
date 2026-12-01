import api from './api'

const pendingSaves = new Map()

function noteUrl(date) {
  return `/api/ventes/notes/${encodeURIComponent(date)}`
}

function readNote(data) {
  if (typeof data?.note !== 'string') throw new TypeError('Réponse de note invalide')
  return data.note
}

export async function fetchDailySaleNote(date) {
  await pendingSaves.get(date)?.catch(() => {})
  const { data } = await api.get(noteUrl(date))
  return readNote(data)
}

export async function saveDailySaleNote(date, note) {
  async function persist() {
    const { data } = await api.put(noteUrl(date), { note })
    return readNote(data)
  }

  const previous = pendingSaves.get(date)
  const pending = previous ? previous.then(persist, persist) : persist()
  pendingSaves.set(date, pending)

  try {
    return await pending
  } finally {
    if (pendingSaves.get(date) === pending) pendingSaves.delete(date)
  }
}
