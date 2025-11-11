// server.js
import fs from "fs";
import https from "https";
import express from "express";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import os from "os";

// --- Utils ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Console Enhancements ---
const COLORS = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bright: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
};

function timestamp() {
  const now = new Date();
  return `${
    COLORS.dim
  }[${now.toLocaleDateString()} ${now.toLocaleTimeString()}]${COLORS.reset}`;
}

function log(type, message, color = COLORS.reset) {
  console.log(`${timestamp()} ${color}${type}${COLORS.reset} ${message}`);
}

// --- Express / HTTPS setup ---
const app = express();

function getServerIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === "IPv4" && !net.internal) return net.address;
    }
  }
  return "127.0.0.1";
}

const SERVER_IP = getServerIp();
const PORT = process.env.PORT || 3000;
const clients = {};

const options = {
  key: fs.readFileSync("./certs/localhost-key.pem"),
  cert: fs.readFileSync("./certs/localhost-cert.pem"),
};

const httpsServer = https.createServer(options, app);
const io = new Server(httpsServer);

// --- Static Files ---
app.use(express.static(path.join(__dirname, "public")));
app.get("/", (_, res) =>
  res.sendFile(path.join(__dirname, "public", "index.html"))
);
app.get("/camera", (_, res) =>
  res.sendFile(path.join(__dirname, "public", "camera.html"))
);
app.get("/viewer", (_, res) =>
  res.sendFile(path.join(__dirname, "public", "viewer.html"))
);

// --- Socket.IO Logic ---
const connectedClients = new Map();

io.on("connection", (socket) => {
  const rawIp = socket.handshake.address || "";
  const clientIp = rawIp.replace(/^.*:/, "") || "localhost";
  clients[socket.id] = { name: clientIp, ip: clientIp };
  connectedClients.set(socket.id, {
    id: socket.id,
    ip: clientIp,
    type: null,
    connectedAt: new Date().toISOString(),
  });

  io.emit("clients", Object.values(clients));
  io.emit("server_ip", { ip: SERVER_IP });

  log("🟢 CONNECT", `${clientIp} (${socket.id}) connected`, COLORS.green);

  socket.on("set_name", (newName) => {
    if (!clients[socket.id]) return;
    clients[socket.id].name = newName?.trim() || clients[socket.id].ip;
    io.emit("clients", Object.values(clients));
    log(
      "✏️  RENAME",
      `${clientIp} is now known as "${clients[socket.id].name}"`,
      COLORS.cyan
    );
  });

  socket.on("register", (type) => {
    socket.clientType = type;
    connectedClients.get(socket.id).type = type;
    if (type === "viewer") socket.join("viewers");
    if (type === "camera") socket.join("cameras");
    log("⚙️  REGISTER", `${clientIp} registered as ${type}`, COLORS.magenta);
    broadcastClientList();
  });

  socket.on("motion-detected", (data) => {
    log("📷 MOTION", `Detected from ${clientIp}`, COLORS.yellow);
    io.to("viewers").emit("motion-alert", {
      image: data.image,
      timestamp: data.timestamp,
      boundingBox: data.boundingBox,
      cameraId: socket.id,
    });
  });

  socket.on("frame-update", (data) => {
    io.to("viewers").emit("frame-update", {
      image: data.image,
      timestamp: data.timestamp,
      cameraId: socket.id,
    });
  });

  socket.on("request-server-info", () => {
    socket.emit("server-info", {
      serverAddress: `https://localhost:${PORT}`,
      port: PORT,
      connectedClientsCount: connectedClients.size,
      timestamp: new Date().toISOString(),
    });
    log("ℹ️  INFO", `${clientIp} requested server info`, COLORS.blue);
  });

  socket.on("request-client-list", () => {
    const clientsArray = Array.from(connectedClients.values());
    socket.emit("client-list", clientsArray);
    log("📄 LIST", `${clientIp} requested client list`, COLORS.cyan);
  });

  socket.on("disconnect", () => {
    log(
      "🔴 DISCONNECT",
      `${clientIp} (${socket.clientType || "unknown"})`,
      COLORS.red
    );
    delete clients[socket.id];
    connectedClients.delete(socket.id);
    io.emit("clients", Object.values(clients));
    broadcastClientList();
  });

  socket.on("error", (err) => {
    log("❌ ERROR", `${clientIp}: ${err.message}`, COLORS.red);
  });
});

function broadcastClientList() {
  const list = Array.from(connectedClients.values());
  io.emit("client-list-updated", list);
}

// --- Start Server ---
httpsServer.listen(PORT, () => {
  console.log("\n");
  log("🚀 START", `Surveillance Server running`, COLORS.green);
  console.log(
    `${COLORS.dim}──────────────────────────────────────────────${COLORS.reset}`
  );
  console.log(`${COLORS.bright}📡 Access via HTTPS:${COLORS.reset}`);
  console.log(
    `   🏠 Home:   ${COLORS.cyan}https://localhost:${PORT}${COLORS.reset}`
  );
  console.log(
    `   📷 Camera: ${COLORS.cyan}https://${SERVER_IP}:${PORT}/camera${COLORS.reset}`
  );
  console.log(
    `   👁️ Viewer: ${COLORS.cyan}https://${SERVER_IP}:${PORT}/viewer${COLORS.reset}`
  );
  console.log(
    `${COLORS.dim}──────────────────────────────────────────────${COLORS.reset}\n`
  );
});
