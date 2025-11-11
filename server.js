// server.js  (replace the whole file)
import fs from "fs";
import https from "https";
import express from "express";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import os from "os";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* ------------------- CONFIG ------------------- */
const CAPTURE_DIR = path.join(__dirname, "public", "captures");
const MAX_STORAGE_GB = 8;
const MAX_STORAGE_BYTES = MAX_STORAGE_GB * 1024 * 1024 * 1024;
const RING_SIZE = 500;                 // max files per camera
const HISTORY_PER_CAMERA = 50;         // how many recent alerts the viewer loads
/* --------------------------------------------- */

fs.mkdirSync(CAPTURE_DIR, { recursive: true });

/* ---------- Ring-buffer per camera ---------- */
const rings = new Map();               // cameraId → {files[], totalBytes}

/* ---------- Helpers ---------- */
function getRing(cameraId) {
  if (!rings.has(cameraId)) rings.set(cameraId, { files: [], totalBytes: 0 });
  return rings.get(cameraId);
}
function addToRing(cameraId, filename, size) {
  const r = getRing(cameraId);
  r.files.push({ name: filename, size });
  r.totalBytes += size;

  while (r.totalBytes > MAX_STORAGE_BYTES || r.files.length > RING_SIZE) {
    const oldest = r.files.shift();
    r.totalBytes -= oldest.size;
    const p = path.join(CAPTURE_DIR, oldest.name);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}
function generateFilename(cameraId) {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  return `${cameraId.slice(0, 8)}_${ts}.jpg`;
}

/* ---------- Console colours ---------- */
const C = {
  reset: "\x1b[0m", dim: "\x1b[2m", bright: "\x1b[1m",
  red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m",
  blue: "\x1b[34m", magenta: "\x1b[35m", cyan: "\x1b[36m"
};
function log(type, msg, col = C.reset) {
  console.log(`${C.dim}[${new Date().toLocaleString()}]${C.reset} ${col}${type}${C.reset} ${msg}`);
}

/* ---------- Express / HTTPS ---------- */
const app = express();
const getServerIp = () => {
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const n of nets) if (n.family === "IPv4" && !n.internal) return n.address;
  }
  return "127.0.0.1";
};
const SERVER_IP = getServerIp();
const PORT = process.env.PORT || 3000;

const httpsServer = https.createServer({
  key: fs.readFileSync("./certs/localhost-key.pem"),
  cert: fs.readFileSync("./certs/localhost-cert.pem"),
}, app);
const io = new Server(httpsServer);

/* ---------- Static ---------- */
app.use(express.static(path.join(__dirname, "public")));
app.use("/captures", express.static(CAPTURE_DIR));

app.get("/", (_, r) => r.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/camera", (_, r) => r.sendFile(path.join(__dirname, "public", "camera.html")));
app.get("/viewer", (_, r) => r.sendFile(path.join(__dirname, "public", "viewer.html")));

/* ---------- Socket.IO ---------- */
const clients = new Map();                 // socket.id → {id, ip, type, name?}

/* ----- broadcast client list ----- */
function broadcastClientList() {
  const list = Array.from(clients.values());
  io.emit("client-list-updated", list);
}

/* ----- connection ----- */
io.on("connection", socket => {
  const rawIp = socket.handshake.address?.replace(/^.*:/, "") || "localhost";
  clients.set(socket.id, { id: socket.id, ip: rawIp, type: null });

  log("CONNECT", `${rawIp} (${socket.id})`, C.green);
  broadcastClientList();

  /* ----- register ----- */
  socket.on("register", (type, optionalName) => {
    socket.clientType = type;
    const rec = clients.get(socket.id);
    rec.type = type;
    if (optionalName) rec.name = optionalName;
    if (type === "viewer") socket.join("viewers");
    if (type === "camera") socket.join("cameras");
    log("REGISTER", `${rawIp} → ${type}${optionalName ? " (“" + optionalName + "”)" : ""}`, C.magenta);
    broadcastClientList();
  });

  /* ----- motion snapshot ----- */
  socket.on("motion-detected", data => {
    const cam = clients.get(socket.id);
    if (!cam || cam.type !== "camera") return;

    const m = data.image.match(/^data:image\/jpeg;base64,(.+)$/);
    if (!m) return;

    const buffer = Buffer.from(m[1], "base64");
    const filename = generateFilename(socket.id);
    const fullPath = path.join(CAPTURE_DIR, filename);
    fs.writeFileSync(fullPath, buffer);
    addToRing(socket.id, filename, buffer.length);

    const publicUrl = `/captures/${filename}`;

    const alert = {
      imageUrl: publicUrl,
      timestamp: data.timestamp,
      boundingBox: data.boundingBox,
      score: data.score,
      cameraId: socket.id,
      cameraName: cam.name || null
    };

    // send to every viewer
    io.to("viewers").emit("motion-alert", alert);
    // echo back to the camera (optional preview)
    socket.emit("motion-saved", { imageUrl: publicUrl });
    log("MOTION", `${cam.name || socket.id.slice(0, 8)} → ${publicUrl}`, C.yellow);
  });

  /* ----- server info ----- */
  socket.on("request-server-info", () => {
    socket.emit("server-info", {
      serverAddress: `https://${SERVER_IP}:${PORT}`,
      port: PORT,
      clientCount: clients.size
    });
  });

  /* ----- client list ----- */
  socket.on("request-client-list", () => {
    socket.emit("client-list", Array.from(clients.values()));
  });

  /* ----- history request (viewer) ----- */
  socket.on("request-history", (cameraId, limit = HISTORY_PER_CAMERA) => {
    if (!socket.rooms.has("viewers")) return;
    const ring = rings.get(cameraId);
    if (!ring) return socket.emit("history", []);

    const files = ring.files.slice(-limit).reverse(); // newest first
    const history = files.map(f => {
      const stats = fs.statSync(path.join(CAPTURE_DIR, f.name));
      return {
        imageUrl: `/captures/${f.name}`,
        timestamp: new Date(stats.mtime).toISOString(),
        cameraId
      };
    });
    socket.emit("history", history);
  });

  /* ----- disconnect ----- */
  socket.on("disconnect", () => {
    const rec = clients.get(socket.id);
    log("DISCONNECT", `${rec?.ip || "??"} (${rec?.type || "unknown"})`, C.red);
    clients.delete(socket.id);
    broadcastClientList();
  });
});

/* ---------- Start ---------- */
httpsServer.listen(PORT, () => {
  console.clear();
  log("START", "Surveillance Server running", C.green);
  console.log(`${C.dim}──────────────────────────────────────────────${C.reset}`);
  console.log(`${C.bright}HTTPS endpoints:${C.reset}`);
  console.log(`   Home : ${C.cyan}https://localhost:${PORT}${C.reset}`);
  console.log(`   Camera: ${C.cyan}https://${SERVER_IP}:${PORT}/camera${C.reset}`);
  console.log(`   Viewer: ${C.cyan}https://${SERVER_IP}:${PORT}/viewer${C.reset}`);
  console.log(`${C.dim}──────────────────────────────────────────────${C.reset}\n`);
});