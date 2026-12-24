import { useState } from 'react'
import { GameScreen } from './components/GameScreen'
import { PlayerSetup } from './components/PlayerSetup'
import { RulesModal } from './components/RulesModal'
import { SpotifyConnect } from './components/SpotifyConnect'
import { TopBar } from './components/TopBar'
import { useFullscreen } from './hooks/useFullscreen'
import { useGameState } from './hooks/useGameState'
import { useSpotifyAuth } from './hooks/useSpotifyAuth'
import { useSpotifyPlayer } from './hooks/useSpotifyPlayer'
import { useTheme } from './hooks/useTheme'
import { createInitialGameState, resolveStarterCards, withRecordingYear } from './lib/gameLogic'
import { findRecording } from './lib/spotifyApi'
import type { Genre, YearMode } from './types'

function App() {
  const { theme, toggleTheme } = useTheme()
  const { isFullscreen, toggleFullscreen } = useFullscreen()
  const {
    state,
    canUndo,
    undo,
    rememberSettings,
    startGame,
    draw,
    redraw,
    attachMeta,
    place,
    next,
    claimToken,
    reveal,
    bidStart,
    bidCancel,
    bidPlace,
    viewPlayer,
    resetGame,
    standings,
    resetStandings,
  } = useGameState()
  const spotifyAuth = useSpotifyAuth()
  const spotifyPlayer = useSpotifyPlayer(spotifyAuth.connected, spotifyAuth.getValidAccessToken)
  const [showRules, setShowRules] = useState(false)

  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  /** Deals a game and begins it. When playing by recording year, the starter
   * cards need their year from Spotify first. */
  async function launchGame(names: string[], minYear: number, genres: Genre[], yearMode: YearMode) {
    if (starting) return
    setStartError(null)
    const game = createInitialGameState(names, minYear, genres, yearMode)
    if (yearMode === 'original') {
      startGame(game)
      return
    }
    setStarting(true)
    try {
      const token = await spotifyAuth.getValidAccessToken()
      if (!token) throw new Error('Forbind til Spotify for at spille om indspilningens årstal.')
      const ready = await resolveStarterCards(game, async (song) => {
        const recording = await findRecording(token, song)
        if (!recording) return null
        return {
          ...withRecordingYear(song, recording.recordingYear, recording.recordingArtist),
          spotifyUri: recording.uri,
          albumImageUrl: recording.albumImageUrl,
        }
      })
      startGame(ready)
    } catch (e) {
      // A rematch starts from the winner screen; setup is where the error shows.
      resetGame()
      setStartError(e instanceof Error ? e.message : 'Spillet kunne ikke startes.')
    } finally {
      setStarting(false)
    }
  }

  function handleStart(names: string[], minYear: number, genres: Genre[], yearMode: YearMode) {
    rememberSettings(minYear, genres, yearMode)
    void launchGame(names, minYear, genres, yearMode)
  }

  function handleRematch() {
    void launchGame(
      state.players.map((p) => p.name),
      state.minYear,
      state.genres,
      state.yearMode,
    )
  }

  function handleNewGame() {
    // Only worth warning about while a game is actually in progress — once it
    // is won there is nothing left to lose.
    const inProgress = state.phase !== 'setup' && state.phase !== 'gameover'
    if (inProgress && !window.confirm('Start et nyt spil? Det nuværende spil bliver slettet.')) {
      return
    }
    resetGame()
  }

  return (
    <div className="app-shell">
      <TopBar
        theme={theme}
        onToggleTheme={toggleTheme}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onShowRules={() => setShowRules(true)}
        onNewGame={state.phase !== 'setup' && !starting ? handleNewGame : undefined}
        onUndo={state.phase !== 'setup' ? undo : undefined}
        canUndo={canUndo}
      />

      <main className="app-main">
        {state.phase === 'setup' ? (
          <PlayerSetup
            onStart={handleStart}
            starting={starting}
            startError={startError}
            spotifyConnected={spotifyAuth.connected}
            standings={standings}
            onResetStandings={resetStandings}
          >
            <SpotifyConnect
              clientId={spotifyAuth.clientId}
              connected={spotifyAuth.connected}
              busy={spotifyAuth.busy}
              error={spotifyAuth.error}
              onConnect={spotifyAuth.connect}
              onDisconnect={spotifyAuth.disconnect}
            />
          </PlayerSetup>
        ) : (
          <GameScreen
            state={state}
            onDraw={draw}
            onRedraw={redraw}
            onAttachMeta={attachMeta}
            onPlace={place}
            onNext={next}
            onViewPlayer={viewPlayer}
            onNewGame={handleNewGame}
            onRematch={handleRematch}
            onConnectSpotify={() => void spotifyAuth.connect()}
            standings={standings}
            onUndo={undo}
            canUndo={canUndo}
            onClaimToken={claimToken}
            onReveal={reveal}
            onStartBid={bidStart}
            onCancelBid={bidCancel}
            onPlaceBid={bidPlace}
            spotifyConnected={spotifyAuth.connected}
            getValidAccessToken={spotifyAuth.getValidAccessToken}
            spotifyDeviceId={spotifyPlayer.deviceId}
            spotifyReady={spotifyPlayer.ready}
            isPaused={spotifyPlayer.isPaused}
            playbackError={spotifyPlayer.playbackError}
            togglePlay={spotifyPlayer.togglePlay}
            activateElement={spotifyPlayer.activateElement}
          />
        )}
      </main>

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  )
}

export default App
