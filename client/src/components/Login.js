import React, { useState } from "react";

const ACCOUNTS = [
  { id: "user_alex", name: "Alex Rivera", avatar: "AR" },
  { id: "user_sam", name: "Sam Chen", avatar: "SC" },
  { id: "user_demo", name: "Demo Account", avatar: "DA" },
];

const DEVICE_NAMES = ["Living Room", "Bedroom", "Kitchen", "Office", "Mobile", "Laptop"];

export default function Login({ onLogin }) {
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [deviceName, setDeviceName] = useState("Living Room");
  const [customDevice, setCustomDevice] = useState("");

  const handleLogin = () => {
    if (!selectedAccount) return;
    onLogin(selectedAccount.id, customDevice || deviceName);
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo">
          <span className="logo-icon">◈</span>
          <span className="logo-text">SyncWave</span>
        </div>
        <p className="login-tagline">Music. Everywhere. In sync.</p>

        <div className="login-section">
          <label className="section-label">Choose account</label>
          <div className="account-list">
            {ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                className={`account-item ${selectedAccount?.id === acc.id ? "selected" : ""}`}
                onClick={() => setSelectedAccount(acc)}
              >
                <span className="account-avatar">{acc.avatar}</span>
                <span className="account-name">{acc.name}</span>
                {selectedAccount?.id === acc.id && <span className="check">✓</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="login-section">
          <label className="section-label">This device</label>
          <div className="device-grid">
            {DEVICE_NAMES.map((d) => (
              <button
                key={d}
                className={`device-chip ${deviceName === d && !customDevice ? "selected" : ""}`}
                onClick={() => { setDeviceName(d); setCustomDevice(""); }}
              >
                {d}
              </button>
            ))}
          </div>
          <input
            className="device-input"
            placeholder="Or type a custom name…"
            value={customDevice}
            onChange={(e) => setCustomDevice(e.target.value)}
          />
        </div>

        <button
          className={`login-btn ${!selectedAccount ? "disabled" : ""}`}
          onClick={handleLogin}
          disabled={!selectedAccount}
        >
          Connect to SyncWave
        </button>

        <p className="login-hint">
          Open this app on multiple devices with the same account to sync playback instantly.
        </p>
      </div>
    </div>
  );
}
