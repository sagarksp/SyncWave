import React from "react";
import { useSocket } from "../context/SocketContext";

function formatTime(sec) {
  if (!sec) return "0:00";
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

export default function Queue() {
  const { state, emit } = useSocket();
  if (!state) return null;

  const { songs, queue, currentSongId } = state;
  const orderedSongs = queue.map((id) => songs?.find((s) => s.id === id)).filter(Boolean);

  const handleClick = (songId) => {
    emit("change_song", { songId });
  };

  const moveUp = (e, idx) => {
    e.stopPropagation();
    if (idx === 0) return;
    const newQueue = [...queue];
    [newQueue[idx - 1], newQueue[idx]] = [newQueue[idx], newQueue[idx - 1]];
    emit("reorder_queue", { queue: newQueue });
  };

  const moveDown = (e, idx) => {
    e.stopPropagation();
    if (idx === queue.length - 1) return;
    const newQueue = [...queue];
    [newQueue[idx], newQueue[idx + 1]] = [newQueue[idx + 1], newQueue[idx]];
    emit("reorder_queue", { queue: newQueue });
  };

  return (
    <div className="queue-panel">
      <div className="panel-header">
        <span className="panel-title">Queue</span>
        <span className="panel-badge">{queue.length} songs</span>
      </div>

      <div className="queue-list">
        {orderedSongs.map((song, idx) => {
          const isActive = song.id === currentSongId;
          return (
            <div
              key={song.id}
              className={`queue-item ${isActive ? "active" : ""}`}
              onClick={() => handleClick(song.id)}
            >
              <div className="queue-item-left">
                <div className="queue-cover-wrap">
                  <img src={song.cover} alt={song.title} className="queue-cover" />
                  {isActive && (
                    <div className="queue-playing-indicator">
                      <span /><span /><span />
                    </div>
                  )}
                </div>
                <div className="queue-meta">
                  <span className="queue-title">{song.title}</span>
                  <span className="queue-artist">{song.artist}</span>
                </div>
              </div>

              <div className="queue-item-right">
                <span className="queue-duration">{formatTime(song.duration)}</span>
                <div className="queue-reorder">
                  <button className="reorder-btn" onClick={(e) => moveUp(e, idx)}>↑</button>
                  <button className="reorder-btn" onClick={(e) => moveDown(e, idx)}>↓</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
