const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const fetch = require("node-fetch");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

const SAAVN_BASE = "https://saavn.sumit.co";

// ─── JioSaavn Proxy Routes ───────────────────────────────────────────────────

// Search songs
app.get("/api/search", async (req, res) => {
  try {
    const { q, limit = 20, page = 0 } = req.query;
    if (!q) return res.status(400).json({ error: "query required" });

    const url = `${SAAVN_BASE}/api/search/songs?query=${encodeURIComponent(q)}&limit=${limit}&page=${page}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "SyncWave/1.0" },
    });
    const data = await response.json();

    if (!data.data || !data.data.results) {
      return res.json({ results: [] });
    }

    const songs = data.data.results.map(formatSong).filter(Boolean);
    res.json({ results: songs, total: data.data.total });
  } catch (err) {
    console.error("Search error:", err.message);
    res.status(500).json({ error: "Search failed", details: err.message });
  }
});

// Get song by ID (includes full download URLs)
app.get("/api/song/:id", async (req, res) => {
  try {
    const url = `${SAAVN_BASE}/api/songs/${req.params.id}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "SyncWave/1.0" },
    });
    const data = await response.json();
    if (!data.data || !data.data[0]) return res.status(404).json({ error: "not found" });
    res.json(formatSong(data.data[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get trending / featured songs for home screen
app.get("/api/trending", async (req, res) => {
  try {
    // Use curated popular search terms to get trending songs
    const queries = ["arijit singh 2024", "trending hindi", "top english hits"];
    const pick = queries[Math.floor(Math.random() * queries.length)];
    const url = `${SAAVN_BASE}/api/search/songs?query=${encodeURIComponent(pick)}&limit=20&page=0`;
    const response = await fetch(url, { headers: { "User-Agent": "SyncWave/1.0" } });
    const data = await response.json();
    const songs = (data.data?.results || []).map(formatSong).filter(Boolean);
    res.json({ results: songs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search albums
app.get("/api/search/albums", async (req, res) => {
  try {
    const { q, limit = 10 } = req.query;
    const url = `${SAAVN_BASE}/api/search/albums?query=${encodeURIComponent(q)}&limit=${limit}`;
    const response = await fetch(url, { headers: { "User-Agent": "SyncWave/1.0" } });
    const data = await response.json();
    res.json({ results: data.data?.results || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get album songs
app.get("/api/album/:id", async (req, res) => {
  try {
    const url = `${SAAVN_BASE}/api/albums?id=${req.params.id}`;
    const response = await fetch(url, { headers: { "User-Agent": "SyncWave/1.0" } });
    const data = await response.json();
    const songs = (data.data?.songs || []).map(formatSong).filter(Boolean);
    res.json({ songs, name: data.data?.name, image: data.data?.image?.[2]?.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function formatSong(s) {
  if (!s) return null;
  const urls = s.downloadUrl || [];
  // prefer 320kbps, fallback to lower quality
  const streamUrl =
    urls.find((u) => u.quality === "320kbps")?.url ||
    urls.find((u) => u.quality === "160kbps")?.url ||
    urls.find((u) => u.quality === "96kbps")?.url ||
    urls[urls.length - 1]?.url ||
    null;

  const artists = (s.artists?.primary || []).map((a) => a.name).join(", ") || s.artistMap?.primary_artists || "Unknown";
  const image = s.image?.[2]?.url || s.image?.[1]?.url || s.image?.[0]?.url || "";

  return {
    id: s.id,
    title: s.name || s.title || "Unknown",
    artist: artists,
    album: s.album?.name || s.album || "",
    duration: parseInt(s.duration) || 0,
    cover: image,
    streamUrl,
    language: s.language || "",
    year: s.year || "",
  };
}

// ─── Socket.IO Sync Engine ───────────────────────────────────────────────────

const sessions = {};

function getOrCreateSession(accountId) {
  if (!sessions[accountId]) {
    sessions[accountId] = {
      state: {
        currentSong: null,
        isPlaying: false,
        position: 0,
        positionTimestamp: Date.now(),
        volume: 80,
        queue: [],
        syncEnabled: true,
      },
      devices: {},
    };
  }
  return sessions[accountId];
}

function getLivePosition(session) {
  const s = session.state;
  if (!s.isPlaying || !s.currentSong) return s.position;
  const elapsed = (Date.now() - s.positionTimestamp) / 1000;
  return Math.min(s.position + elapsed, s.currentSong.duration || 9999);
}

function broadcastState(accountId, excludeSocket = null) {
  const session = sessions[accountId];
  if (!session) return;
  const payload = {
    ...session.state,
    position: getLivePosition(session),
    devices: Object.values(session.devices),
  };
  Object.values(session.devices).forEach((device) => {
    if (device.socketId !== excludeSocket) {
      io.to(device.socketId).emit("state_update", payload);
    }
  });
}

io.on("connection", (socket) => {
  let currentAccountId = null;

  socket.on("join", ({ accountId, deviceName }) => {
    currentAccountId = accountId;
    const session = getOrCreateSession(accountId);
    session.devices[socket.id] = {
      socketId: socket.id,
      deviceName: deviceName || "Unknown Device",
      joinedAt: Date.now(),
    };
    // Send current state to joiner
    socket.emit("state_update", {
      ...session.state,
      position: getLivePosition(session),
      devices: Object.values(session.devices),
    });
    broadcastState(accountId, socket.id);
    console.log(`[${accountId}] ${deviceName} joined`);
  });

  socket.on("play_song", ({ song }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    session.state.currentSong = song;
    session.state.isPlaying = true;
    session.state.position = 0;
    session.state.positionTimestamp = Date.now();
    // Add to queue if not already there
    if (song && !session.state.queue.find((s) => s.id === song.id)) {
      session.state.queue = [song, ...session.state.queue].slice(0, 50);
    }
    if (session.state.syncEnabled) broadcastState(currentAccountId);
    else socket.emit("state_update", { ...session.state, position: 0, devices: Object.values(session.devices) });
  });

  socket.on("play_pause", ({ isPlaying }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    const livePos = getLivePosition(session);
    session.state.isPlaying = isPlaying;
    session.state.position = livePos;
    session.state.positionTimestamp = Date.now();
    if (session.state.syncEnabled) broadcastState(currentAccountId);
  });

  socket.on("seek", ({ position }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    session.state.position = position;
    session.state.positionTimestamp = Date.now();
    if (session.state.syncEnabled) broadcastState(currentAccountId);
  });

  socket.on("next_song", () => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session || !session.state.queue.length) return;
    const idx = session.state.queue.findIndex((s) => s.id === session.state.currentSong?.id);
    const next = session.state.queue[(idx + 1) % session.state.queue.length];
    if (next) {
      session.state.currentSong = next;
      session.state.isPlaying = true;
      session.state.position = 0;
      session.state.positionTimestamp = Date.now();
      if (session.state.syncEnabled) broadcastState(currentAccountId);
    }
  });

  socket.on("prev_song", () => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session || !session.state.queue.length) return;
    const idx = session.state.queue.findIndex((s) => s.id === session.state.currentSong?.id);
    const prev = session.state.queue[(idx - 1 + session.state.queue.length) % session.state.queue.length];
    if (prev) {
      session.state.currentSong = prev;
      session.state.isPlaying = true;
      session.state.position = 0;
      session.state.positionTimestamp = Date.now();
      if (session.state.syncEnabled) broadcastState(currentAccountId);
    }
  });

  socket.on("set_queue", ({ queue }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    session.state.queue = queue;
    if (session.state.syncEnabled) broadcastState(currentAccountId);
  });

  socket.on("volume_change", ({ volume }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    session.state.volume = volume;
    // volume is per-device only
    socket.emit("state_update", {
      ...session.state,
      position: getLivePosition(session),
      devices: Object.values(session.devices),
    });
  });

  socket.on("toggle_sync", ({ syncEnabled }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    session.state.syncEnabled = syncEnabled;
    broadcastState(currentAccountId);
  });

  socket.on("disconnect", () => {
    if (!currentAccountId || !sessions[currentAccountId]) return;
    delete sessions[currentAccountId].devices[socket.id];
    broadcastState(currentAccountId);
    console.log(`[${currentAccountId}] device disconnected`);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`SyncWave server running on :${PORT}`));
