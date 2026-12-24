import { loadTrackCache, saveTrackCacheEntry, type CachedTrack } from './storage'
import type { Song } from '../types'

const API_BASE = 'https://api.spotify.com/v1'

interface SpotifyTrack {
  id: string
  uri: string
  name: string
  duration_ms: number
  external_ids?: { isrc?: string }
  artists: { name: string }[]
  album?: { release_date?: string; images?: { url: string; width: number; height: number }[] }
}

/** Spotify returns images largest-first. Prefer a mid-size one: big enough for
 * the reveal card, small enough not to waste bandwidth on the timeline. */
function pickAlbumImage(track: SpotifyTrack): string | undefined {
  const images = track.album?.images
  if (!images?.length) return undefined
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
  return (sorted.find((i) => (i.width ?? 0) >= 300) ?? sorted[sorted.length - 1]).url
}

/**
 * Search terms to try in order, stopping at the first hit.
 *
 * Hymns and other traditional songs are credited to whoever wrote them, and no
 * recording artist is called "John Newton" — so an artist-scoped search finds
 * nothing. For those the title alone is what locates a recording, and any
 * recording will do, since the point is to hear the song and guess its year.
 */
function buildQueries(song: Song): string[] {
  const byTitle = `track:${song.title}`
  const byBoth = `${byTitle} artist:${song.artist}`
  if (song.traditional) return [byTitle, byBoth]
  // Field-scoped first for precision, then loose text, which tolerates small
  // differences in how Spotify spells a title or credits a collaboration.
  return [byBoth, `${song.title} ${song.artist}`, byTitle]
}

async function apiGet<T>(accessToken: string, path: string): Promise<T | null> {
  const res = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${accessToken}` } })
  return res.ok ? ((await res.json()) as T) : null
}

/** Null means the request failed, as opposed to an empty list of hits. */
async function searchTracks(accessToken: string, query: string, limit: number): Promise<SpotifyTrack[] | null> {
  const path = `/search?q=${encodeURIComponent(query)}&type=track&limit=${limit}`
  const data = await apiGet<{ tracks?: { items?: SpotifyTrack[] } }>(accessToken, path)
  return data && (data.tracks?.items ?? []).filter(Boolean)
}

/** Shares a lookup already under way for a song instead of repeating it, since
 * playing a card and dating it both need the track. */
function sharePending<T>(lookUp: (accessToken: string, song: Song) => Promise<T>) {
  const pending = new Map<string, Promise<T>>()
  return (accessToken: string, song: Song): Promise<T> => {
    const existing = pending.get(song.id)
    if (existing) return existing
    const lookup = lookUp(accessToken, song).finally(() => pending.delete(song.id))
    pending.set(song.id, lookup)
    return lookup
  }
}

export const findTrack = sharePending(lookUpTrack)

async function lookUpTrack(accessToken: string, song: Song): Promise<CachedTrack | null> {
  const cached = loadTrackCache()[song.id]
  if (cached) return cached

  for (const query of buildQueries(song)) {
    const track = (await searchTracks(accessToken, query, 1))?.[0]
    if (!track) continue
    const entry: CachedTrack = { uri: track.uri, albumImageUrl: pickAlbumImage(track) }
    saveTrackCacheEntry(song.id, entry)
    return entry
  }
  return null
}

function releaseYear(track: SpotifyTrack): number | null {
  const year = Number.parseInt(track.album?.release_date ?? '', 10)
  return year > 1900 ? year : null
}

function plainTitle(name: string): string {
  return name
    .replace(/\s*[-([][^-([]*remaster[^)\]]*[)\]]?/i, '')
    .trim()
    .toLowerCase()
}

/** The same ISRC is the same recording. Reissues sometimes get a new code, so
 * the same artist, title and length counts too. */
function isSameRecording(a: SpotifyTrack, b: SpotifyTrack): boolean {
  const isrc = a.external_ids?.isrc
  if (isrc && isrc === b.external_ids?.isrc) return true
  return (
    a.artists[0]?.name === b.artists[0]?.name &&
    plainTitle(a.name) === plainTitle(b.name) &&
    Math.abs(a.duration_ms - b.duration_ms) <= 1500
  )
}

/**
 * The track along with the year its recording came out.
 *
 * The album a search happens to hit is often a later compilation with its own
 * date, so every release of the same recording is considered and the earliest
 * one counts. Returns null if the year cannot be settled; a failed request is
 * never cached, as that would fix a wrong year for good.
 */
export const findRecording = sharePending(lookUpRecording)

async function lookUpRecording(
  accessToken: string,
  song: Song,
): Promise<(CachedTrack & { recordingYear: number }) | null> {
  const found = await findTrack(accessToken, song)
  if (!found) return null
  if (found.recordingYear !== undefined) return { ...found, recordingYear: found.recordingYear }

  const track = await apiGet<SpotifyTrack>(accessToken, `/tracks/${found.uri.split(':').pop()}`)
  if (!track) return null
  const artist = track.artists[0]?.name ?? ''
  const queries = [`track:${plainTitle(track.name)} artist:${artist}`]
  if (track.external_ids?.isrc) queries.push(`isrc:${track.external_ids.isrc}`)
  const results = await Promise.all(queries.map((query) => searchTracks(accessToken, query, 10)))

  const releases = [track]
  for (const hits of results) {
    if (!hits) return null
    releases.push(...hits.filter((hit) => isSameRecording(track, hit)))
  }
  const years = releases.map(releaseYear).filter((year) => year !== null)
  if (years.length === 0) return null

  const entry = { ...found, recordingYear: Math.min(...years), recordingArtist: artist || undefined }
  saveTrackCacheEntry(song.id, entry)
  return entry
}

export async function playTrackUri(accessToken: string, deviceId: string, uri: string): Promise<void> {
  const res = await fetch(`${API_BASE}/me/player/play?device_id=${deviceId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uris: [uri] }),
  })
  if (!res.ok && res.status !== 204) {
    const body = await res.text()
    throw new Error(`Spotify afspilning fejlede (${res.status}): ${body}`)
  }
}

export async function pausePlayback(accessToken: string, deviceId: string): Promise<void> {
  await fetch(`${API_BASE}/me/player/pause?device_id=${deviceId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
}

export async function resumePlayback(accessToken: string, deviceId: string): Promise<void> {
  await fetch(`${API_BASE}/me/player/play?device_id=${deviceId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
}
