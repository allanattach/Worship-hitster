import type { Genre, Song } from '../types'

export const GENRE_LABELS: Record<Genre, string> = {
  hymn: 'Salme',
  gospel: 'Gospel',
  ccm: 'CCM',
  worship: 'Lovsang',
  rock: 'Rock',
  pop: 'Pop',
  hits: 'Hit',
  christmas: 'Jul',
  'christmas-hits': 'Julehit',
}

/** Display order in the category picker, with plural names where Danish has them. */
export const GENRE_OPTIONS: { genre: Genre; label: string }[] = [
  { genre: 'hymn', label: 'Salmer' },
  { genre: 'gospel', label: 'Gospel' },
  { genre: 'worship', label: 'Lovsang' },
  { genre: 'ccm', label: 'CCM' },
  { genre: 'rock', label: 'Rock' },
  { genre: 'pop', label: 'Pop' },
  { genre: 'hits', label: 'Hits' },
  { genre: 'christmas', label: 'Jul' },
  { genre: 'christmas-hits', label: 'Julehits' },
]

/** Whether a song belongs to the chosen categories. An empty list means all. */
export function inGenres(song: Song, genres: Genre[]): boolean {
  if (genres.length === 0 || genres.includes(song.genre)) return true
  return song.charted === true && genres.includes('hits')
}

/** Adds or removes a category. An empty list means "all", so choosing every
 * category, or removing the last one, both land back on "all". */
export function toggleGenre(selected: Genre[], genre: Genre): Genre[] {
  const next = selected.includes(genre) ? selected.filter((g) => g !== genre) : [...selected, genre]
  return next.length === GENRE_OPTIONS.length ? [] : next
}
