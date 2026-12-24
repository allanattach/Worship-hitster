import type { PlacedCard } from '../types'

/** Tells the recording's year from the song's own, or null when the card is
 * judged by the song's own year and there is nothing to tell apart. */
export function recordingNote(card: PlacedCard): string | null {
  if (card.originalYear === undefined) return null
  const by = card.recordingArtist ? ` med ${card.recordingArtist}` : ''
  return `Indspilningen${by} er fra ${card.year}. Sangen er oprindeligt fra ${card.originalYear}.`
}
