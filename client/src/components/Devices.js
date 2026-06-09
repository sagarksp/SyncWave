import React from "react";
import { useSocket } from "../context/SocketContext";

const DEVICE_ICONS = {
  "Living Room": "📺",
  Bedroom: "🛏",
  Kitchen: "🍳",
  Office: "💻",
  Mobile: "📱",
  Laptop: "💻",
};

function getIcon(name) {
  for (const [key, icon] of Object.entries(DEVICE_ICONS)) {
    if (name?.toLowerCase().includes(key.toLowerCase())) return icon;
  }
  return "🔊";
}

function timeAgo(ts) {
  const secs = Math.floor((Date.now() - ts) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  return `${Math.floor(secs / 3600)}h ago`;
}

export default function Devices({ mySocketId }) {
  const { state, connected } = useSocket();
  const devices = state?.devices || [];

  return (
    <div className="devices-panel">
      <div className="panel-header">
        <span className="panel-title">Devices</span>
        <span className={`conn-dot ${connected ? "online" : "offline"}`} />
      </div>

      {devices.length === 0 ? (
        <div className="devices-empty">No devices connected</div>
      ) : (
        <div className="devices-list">
          {devices.map((device) => {
            const isMe = device.socketId === mySocketId;
            return (
              <div key={device.socketId} className={`device-item ${isMe ? "me" : ""}`}>
                <span className="device-icon">{getIcon(device.deviceName)}</span>
                <div className="device-info">
                  <span className="device-name">
                    {device.deviceName}
                    {isMe && <span className="you-badge">you</span>}
                  </span>
                  <span className="device-time">{timeAgo(device.joinedAt)}</span>
                </div>
                <span className="device-status-dot" />
              </div>
            );
          })}
        </div>
      )}

      {state?.syncEnabled && (
        <div className="sync-status-bar on">
          <span>●</span> Live sync active — all devices in sync
        </div>
      )}
      {state && !state.syncEnabled && (
        <div className="sync-status-bar off">
          <span>○</span> Sync paused — devices playing independently
        </div>
      )}
    </div>
  );
}
