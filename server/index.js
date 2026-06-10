const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

// Mock songs library
const SONGS = [
  {
    id: "1",
    title: "Midnight Echoes",
    artist: "Neon Drift",
    album: "Synthwave Dreams",
    duration: 214,
    cover: "https://picsum.photos/seed/song1/300/300",
    color: "#6C63FF",
  },
  {
    id: "2",
    title: "Golden Hour",
    artist: "Solar Winds",
    album: "Atmospheric",
    duration: 187,
    cover: "https://picsum.photos/seed/song2/300/300",
    color: "#F5A623",
  },
  {
    id: "3",
    title: "Deep Blue",
    artist: "Aqua Pulse",
    album: "Ocean Floor",
    duration: 243,
    cover: "https://picsum.photos/seed/song3/300/300",
    color: "#1CB5E0",
  },
  {
    id: "4",
    title: "Neon Jungle",
    artist: "CityLight",
    album: "Urban Glow",
    duration: 198,
    cover: "https://picsum.photos/seed/song4/300/300",
    color: "#00C9A7",
  },
  {
    id: "5",
    title: "Starfall",
    artist: "Cosmos Echo",
    album: "Celestial",
    duration: 267,
    cover: "https://picsum.photos/seed/song5/300/300",
    color: "#FF6584",
  },
  {
    id: "6",
    title: "Rainsong",
    artist: "Grey Palette",
    album: "Overcast",
    duration: 221,
    cover: "https://picsum.photos/seed/song6/300/300",
    color: "#A8EDEA",
  },
  {
    id: "7",
    title: "Ember Days",
    artist: "Warm Static",
    album: "Slow Burn",
    duration: 195,
    cover: "https://picsum.photos/seed/song7/300/300",
    color: "#FF8C42",
  },
  {
    id: "8",
    title: "Hollow Moon",
    artist: "Void Sequence",
    album: "Absence",
    duration: 308,
    cover: "https://picsum.photos/seed/song8/300/300",
    color: "#C77DFF",
  },
];

// Sessions: accountId -> { state, devices }
const sessions = {};

function getOrCreateSession(accountId) {
  if (!sessions[accountId]) {
    sessions[accountId] = {
      state: {
        currentSongId: SONGS[0].id,
        isPlaying: false,
        position: 0,
        positionTimestamp: Date.now(),
        volume: 80,
        queue: SONGS.map((s) => s.id),
        syncEnabled: true,
      },
      devices: {},
    };
  }
  return sessions[accountId];
}

function getLivePosition(session) {
  const s = session.state;
  if (!s.isPlaying) return s.position;
  const elapsed = (Date.now() - s.positionTimestamp) / 1000;
  const song = SONGS.find((s2) => s2.id === s.currentSongId);
  const max = song ? song.duration : 300;
  return Math.min(s.position + elapsed, max);
}

function broadcastState(accountId, excludeSocket = null) {
  const session = sessions[accountId];
  if (!session) return;
  const payload = {
    ...session.state,
    position: getLivePosition(session),
    devices: Object.values(session.devices),
    songs: SONGS,
  };
  Object.values(session.devices).forEach((device) => {
    if (device.socketId !== excludeSocket) {
      io.to(device.socketId).emit("state_update", payload);
    }
  });
}

io.on("connection", (socket) => {
  let currentAccountId = null;
  let deviceId = null;

  socket.on("join", ({ accountId, deviceName }) => {
    currentAccountId = accountId;
    deviceId = socket.id;

    const session = getOrCreateSession(accountId);
    session.devices[socket.id] = {
      socketId: socket.id,
      deviceName: deviceName || `Device ${Object.keys(session.devices).length + 1}`,
      joinedAt: Date.now(),
      isActive: true,
    };

    // Send current state to new joiner
    socket.emit("state_update", {
      ...session.state,
      position: getLivePosition(session),
      devices: Object.values(session.devices),
      songs: SONGS,
    });

    // Notify others of new device
    broadcastState(accountId, socket.id);
    console.log(`[${accountId}] ${deviceName} connected (${socket.id})`);
  });

  socket.on("play_pause", ({ isPlaying }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    const livePos = getLivePosition(session);
    session.state.isPlaying = isPlaying;
    session.state.position = livePos;
    session.state.positionTimestamp = Date.now();

    if (session.state.syncEnabled) {
      broadcastState(currentAccountId);
    }
  });

  socket.on("seek", ({ position }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    session.state.position = position;
    session.state.positionTimestamp = Date.now();

    if (session.state.syncEnabled) {
      broadcastState(currentAccountId);
    }
  });

  socket.on("change_song", ({ songId }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    session.state.currentSongId = songId;
    session.state.position = 0;
    session.state.positionTimestamp = Date.now();
    session.state.isPlaying = true;

    if (session.state.syncEnabled) {
      broadcastState(currentAccountId);
    }
  });

  socket.on("volume_change", ({ volume }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;
    session.state.volume = volume;
    // Volume is per-device, don't broadcast
    socket.emit("state_update", {
      ...session.state,
      position: getLivePosition(session),
      devices: Object.values(session.devices),
      songs: SONGS,
    });
  });

  socket.on("reorder_queue", ({ queue }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    session.state.queue = queue;

    if (session.state.syncEnabled) {
      broadcastState(currentAccountId);
    }
  });

  socket.on("toggle_sync", ({ syncEnabled }) => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    session.state.syncEnabled = syncEnabled;
    broadcastState(currentAccountId);
  });

  socket.on("next_song", () => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    const queue = session.state.queue;
    const idx = queue.indexOf(session.state.currentSongId);
    const nextIdx = (idx + 1) % queue.length;
    session.state.currentSongId = queue[nextIdx];
    session.state.position = 0;
    session.state.positionTimestamp = Date.now();
    session.state.isPlaying = true;

    if (session.state.syncEnabled) {
      broadcastState(currentAccountId);
    }
  });

  socket.on("prev_song", () => {
    if (!currentAccountId) return;
    const session = sessions[currentAccountId];
    if (!session) return;

    const queue = session.state.queue;
    const idx = queue.indexOf(session.state.currentSongId);
    const prevIdx = (idx - 1 + queue.length) % queue.length;
    session.state.currentSongId = queue[prevIdx];
    session.state.position = 0;
    session.state.positionTimestamp = Date.now();
    session.state.isPlaying = true;

    if (session.state.syncEnabled) {
      broadcastState(currentAccountId);
    }
  });

  socket.on("disconnect", () => {
    if (!currentAccountId || !sessions[currentAccountId]) return;
    delete sessions[currentAccountId].devices[socket.id];
    broadcastState(currentAccountId);
    console.log(`[${currentAccountId}] Device disconnected (${socket.id})`);
  });
});

app.get("/songs", (req, res) => res.json(SONGS));

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`SyncWave server running on :${PORT}`));
