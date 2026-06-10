import React, { useState, useEffect, useRef } from "react";
import { SocketProvider, useSocket } from "./context/SocketContext";
import Login from "./components/Login";
import Player from "./components/Player";
import Queue from "./components/Queue";
import Devices from "./components/Devices";
import "./App.css";

function SyncToast({ message }) {
  if (!message) return null;
  return <div className="sync-toast">{message}</div>;
}

function App() {
  const { state, connected } = useSocket();
  const [toastMsg, setToastMsg] = useState("");
  const prevStateRef = useRef(null);

  const song = state?.songs?.find((s) => s.id === state?.currentSongId);

  useEffect(() => {
    if (!state || !prevStateRef.current) {
      prevStateRef.current = state;
      return;
    }
    const prev = prevStateRef.current;

    let msg = "";
    if (prev.currentSongId !== state.currentSongId) {
      msg = `⟳ Synced to: ${song?.title}`;
    } else if (Math.abs(prev.position - state.position) > 2) {
      const m = Math.floor(state.position / 60);
      const s = String(Math.floor(state.position % 60)).padStart(2, "0");
      msg = `⟳ Seeked to ${m}:${s}`;
    } else if (prev.isPlaying !== state.isPlaying) {
      msg = state.isPlaying ? "▶ Playback started" : "⏸ Playback paused";
    } else if (JSON.stringify(prev.queue) !== JSON.stringify(state.queue)) {
      msg = "⟳ Queue updated";
    }

    if (msg) {
      setToastMsg(msg);
      const t = setTimeout(() => setToastMsg(""), 2500);
      return () => clearTimeout(t);
    }
    prevStateRef.current = state;
  }, [state]); // eslint-disable-line

  useEffect(() => {
    prevStateRef.current = state;
  }, [state]);

  return (
    <div className="app" style={{ "--accent": song?.color || "#6C63FF" }}>
      <header className="app-header">
        <div className="header-logo">
          <span className="logo-icon">◈</span>
          <span className="logo-text">SyncWave</span>
        </div>
        <div className="header-status">
          <span className={`conn-indicator ${connected ? "on" : "off"}`}>
            {connected ? "Connected" : "Reconnecting…"}
          </span>
        </div>
      </header>

      <main className="app-main">
        <aside className="sidebar left">
          <Devices />
        </aside>

        <section className="content">
          <NowPlaying song={song} state={state} />
        </section>

        <aside className="sidebar right">
          <Queue />
        </aside>
      </main>

      <footer className="app-footer">
        <Player />
      </footer>

      <SyncToast message={toastMsg} />
    </div>
  );
}

function NowPlaying({ song, state }) {
  if (!song) return <div className="now-playing-empty">Loading…</div>;

  return (
    <div className="now-playing">
      <div className="np-artwork-wrap">
        <img
          src={song.cover}
          alt={song.title}
          className={`np-artwork ${state?.isPlaying ? "spinning" : ""}`}
        />
        <div
          className="np-glow"
          style={{ background: `radial-gradient(circle, ${song.color}55 0%, transparent 70%)` }}
        />
      </div>
      <div className="np-info">
        <span className="np-title">{song.title}</span>
        <span className="np-artist">{song.artist}</span>
        <span className="np-album">{song.album}</span>
      </div>

      <div className="np-visualizer">
        {state?.isPlaying
          ? Array.from({ length: 28 }).map((_, i) => (
              <div
                key={i}
                className="viz-bar"
                style={{
                  animationDelay: `${(i * 73) % 600}ms`,
                  background: song.color,
                  height: `${20 + ((i * 37 + 11) % 60)}px`,
                }}
              />
            ))
          : Array.from({ length: 28 }).map((_, i) => (
              <div
                key={i}
                className="viz-bar paused"
                style={{
                  background: song.color + "55",
                  height: `${8 + ((i * 37 + 11) % 20)}px`,
                }}
              />
            ))}
      </div>
    </div>
  );
}

export default function Root() {
  const [auth, setAuth] = useState(null);

  if (!auth) return <Login onLogin={(accountId, deviceName) => setAuth({ accountId, deviceName })} />;

  return (
    <SocketProvider accountId={auth.accountId} deviceName={auth.deviceName}>
      <App />
    </SocketProvider>
  );
}
