import React, { useState, useEffect, useRef } from "react";
import { useSocket } from "../context/SocketContext";

function formatTime(sec) {
  if (!sec || isNaN(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function Player() {
  const { state, emit } = useSocket();
  const [localPosition, setLocalPosition] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const intervalRef = useRef(null);
  const lastSyncRef = useRef(0);

  const song = state?.songs?.find((s) => s.id === state.currentSongId);

  // Tick local position forward when playing
  useEffect(() => {
    if (!state) return;
    if (!isDragging) setLocalPosition(state.position);

    clearInterval(intervalRef.current);
    if (state.isPlaying) {
      intervalRef.current = setInterval(() => {
        setLocalPosition((p) => {
          const next = p + 0.25;
          return song ? Math.min(next, song.duration) : next;
        });
      }, 250);
    }
    return () => clearInterval(intervalRef.current);
  }, [state?.isPlaying, state?.position, state?.currentSongId]); // eslint-disable-line

  const handlePlayPause = () => {
    emit("play_pause", { isPlaying: !state.isPlaying });
  };

  const handleNext = () => emit("next_song");
  const handlePrev = () => emit("prev_song");

  const handleSeekStart = () => setIsDragging(true);

  const handleSeekChange = (e) => {
    setLocalPosition(Number(e.target.value));
  };

  const handleSeekEnd = (e) => {
    setIsDragging(false);
    const pos = Number(e.target.value);
    setLocalPosition(pos);
    emit("seek", { position: pos });
    lastSyncRef.current = Date.now();
  };

  const handleVolume = (e) => {
    emit("volume_change", { volume: Number(e.target.value) });
  };

  const handleSyncToggle = () => {
    emit("toggle_sync", { syncEnabled: !state.syncEnabled });
  };

  if (!state || !song) return null;

  const progress = song.duration ? (localPosition / song.duration) * 100 : 0;

  return (
    <div className="player">
      {/* Song Info */}
      <div className="player-info">
        <img src={song.cover} alt={song.title} className="player-cover" />
        <div className="player-meta">
          <span className="player-title">{song.title}</span>
          <span className="player-artist">{song.artist}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="player-center">
        <div className="player-controls">
          <button className="ctrl-btn" onClick={handlePrev} title="Previous">
            <PrevIcon />
          </button>
          <button className="ctrl-btn play-btn" onClick={handlePlayPause}>
            {state.isPlaying ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button className="ctrl-btn" onClick={handleNext} title="Next">
            <NextIcon />
          </button>
        </div>

        <div className="player-progress">
          <span className="time-label">{formatTime(localPosition)}</span>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%`, background: song.color }} />
            <input
              type="range"
              min={0}
              max={song.duration}
              step={0.1}
              value={localPosition}
              onMouseDown={handleSeekStart}
              onTouchStart={handleSeekStart}
              onChange={handleSeekChange}
              onMouseUp={handleSeekEnd}
              onTouchEnd={handleSeekEnd}
              className="progress-input"
            />
          </div>
          <span className="time-label">{formatTime(song.duration)}</span>
        </div>
      </div>

      {/* Right side */}
      <div className="player-right">
        <button
          className={`sync-btn ${state.syncEnabled ? "sync-on" : "sync-off"}`}
          onClick={handleSyncToggle}
          title={state.syncEnabled ? "Sync ON — click to disable" : "Sync OFF — click to enable"}
        >
          <SyncIcon />
          <span>{state.syncEnabled ? "Live Sync" : "Sync Off"}</span>
        </button>

        <div className="volume-control">
          <VolumeIcon />
          <input
            type="range"
            min={0}
            max={100}
            value={state.volume}
            onChange={handleVolume}
            className="volume-input"
          />
        </div>
      </div>
    </div>
  );
}

const PlayIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
    <path d="M8 5v14l11-7z" />
  </svg>
);
const PauseIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
  </svg>
);
const NextIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
  </svg>
);
const PrevIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
  </svg>
);
const SyncIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z" />
  </svg>
);
const VolumeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
  </svg>
);
