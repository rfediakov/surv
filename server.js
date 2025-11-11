// server.js
import fs from 'fs';
import https from 'https';
import express from 'express';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
let gpsData = {}; // socket.id => { lat, lon, timestamp }

function getServerIp() {
  const nets = os.networkInterfaces();
  // console.log('nets', nets);
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      // skip internal (i.e. 127.0.0.1) and non-ipv4
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

const SERVER_IP = getServerIp();
let clients = {}; // socket.id => { name, ip }

// Load HTTPS key and certificate
const options = {
  key: fs.readFileSync('./certs/localhost-key.pem'),
  cert: fs.readFileSync('./certs/localhost-cert.pem'),
};

// Create HTTPS server
const httpsServer = https.createServer(options, app);

// Attach Socket.IO to HTTPS server
const io = new Server(httpsServer);

const PORT = process.env.PORT || 3000;

console.log('SERVER_IP:PORT  |', SERVER_IP,':',PORT);

// ✅ FIX: Serve static files from /public *without* requiring /public prefix in URLs
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/camera', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'camera.html'));
});

app.get('/viewer', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'viewer.html'));
});

app.get('/gps', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'gps-viewer.html'));
});

// Track connected clients
const connectedClients = new Map();

// ✅ Socket.IO logic
io.on('connection', (socket) => {
    // get client IP in a cross-platform way; strip IPv6 prefix if present
    const rawIp = socket.handshake.address || '';
    const clientIp = rawIp.replace(/^.*:/, ''); // removes leading ::ffff: on some setups
  
    // default name = ip until user renames
    clients[socket.id] = { name: clientIp, ip: clientIp };
  
    // inform everyone about current clients and server ip
    io.emit('clients', Object.values(clients));
    io.emit('server_ip', { ip: SERVER_IP });
  
    // console.log('Client connected', socket.id, clientIp);
    // console.log('Client connected', socket.conn.remoteAddress || 'unknown');
    // console.log(clientIp.length > 1 ? clientIp : 'Server', '- connected');
  
    // listen for rename from client
    socket.on('set_name', (newName) => {
      if (!clients[socket.id]) return;
      clients[socket.id].name = newName && newName.trim() ? newName.trim() : clients[socket.id].ip;
      io.emit('clients', Object.values(clients));
    });

    const clientInfo = {
      id: socket.id,
      type: null,
      address: socket.handshake.address,
      connectedAt: new Date().toISOString(),
      ip: socket.conn.remoteAddress || 'unknown'
    };

    // console.log('clientInfo', clientInfo);
  
    socket.on('disconnect', () => {
      delete clients[socket.id];
      io.emit('clients', Object.values(clients));
      // console.log('Client disconnected', socket.conn.remoteAddress || 'unknown');
      // console.log(clientIp.length > 1 ? clientIp : 'Server', '- disconnected');
    });
  // const clientInfo = {
  //   id: socket.id,
  //   type: null,
  //   address: socket.handshake.address,
  //   connectedAt: new Date().toISOString(),
  //   ip: socket.conn.remoteAddress || 'unknown'
  // };
  
  connectedClients.set(socket.id, clientInfo);
  
  // console.log(`Client connected: ${socket.id, rawIp} from ${clientInfo.ip}`);

  socket.on('register', (type) => {
    socket.clientType = type;
    clientInfo.type = type;
    // console.log(`Client ${socket.conn.remoteAddress} registered as ${type}`);
    console.log(clientIp.length > 1 ? clientIp : 'Localhost    ', '- connected as', type);
    
    if (type === 'viewer') {
      socket.join('viewers');
    } else if (type === 'camera') {
      socket.join('cameras');
    }
    
    // Notify all clients about updated client list
    broadcastClientList();
  });
  
  // Handle requests for server info
  socket.on('request-server-info', () => {
    socket.emit('server-info', {
      serverAddress: `https://localhost:${PORT}`,
      port: PORT,
      connectedClientsCount: connectedClients.size,
      timestamp: new Date().toISOString()
    });
  });
  
  // Handle requests for client list
  socket.on('request-client-list', () => {
    const clientsArray = Array.from(connectedClients.values()).map(client => ({
      id: client.id,
      type: client.type,
      connectedAt: client.connectedAt,
      ip: client.ip
    }));
    socket.emit('client-list', clientsArray);
  });

  socket.on('motion-detected', (data) => {
    console.log(`Motion detected from camera ${clientIp}`);
    io.to('viewers').emit('motion-alert', {
      image: data.image,
      timestamp: data.timestamp,
      boundingBox: data.boundingBox,
      cameraId: socket.id
    });
  });

  socket.on('frame-update', (data) => {
    io.to('viewers').emit('frame-update', {
      image: data.image,
      timestamp: data.timestamp,
      cameraId: socket.id
    });
  });

  socket.on('disconnect', () => {
    // console.log(`Client disconnected: ${socket.id} (${socket.clientType || 'unknown'})`);
    // clientIp.length > 1 ? clientIp : 'Server'
    // console.log('Client disconnected', socket.clientType, clientIp.length > 1 ? clientIp : 'Localhost',);
    console.log(clientIp.length > 1 ? clientIp : 'Localhost', 'disconnected as', socket.clientType);
    connectedClients.delete(socket.id);
    broadcastClientList();
  });

  // 📍 Receive GPS update from client
  socket.on('gps-update', (data) => {
    if (!data || typeof data.lat !== 'number' || typeof data.lon !== 'number') return;
    gpsData[socket.id] = { ...data, timestamp: new Date().toISOString(), ip: clients[socket.id]?.ip || 'unknown' };
    // Broadcast to all viewers
    io.to('viewers').emit('gps-data', gpsData);
  });

  // 🧭 Send current gps data to new viewer when it connects
  socket.on('request-gps-data', () => {
    socket.emit('gps-data', gpsData);
  });

  // 🧹 Clean up on disconnect
  socket.on('disconnect', () => {
    delete gpsData[socket.id];
    io.to('viewers').emit('gps-data', gpsData);
  });
  // End GPS section

  socket.on('error', (error) => {
    console.error(`Socket error from ${socket.id}:`, error);
  });
});

// Helper function to broadcast client list to all connected clients
function broadcastClientList() {
  const clientsArray = Array.from(connectedClients.values()).map(client => ({
    id: client.id,
    type: client.type,
    connectedAt: client.connectedAt,
    ip: client.ip
  }));
  
  io.emit('client-list-updated', clientsArray);
}

// ✅ Start HTTPS server
httpsServer.listen(PORT, () => {
  console.log(`\n🔒 HTTPS Surveillance Server running on port ${PORT}`);
  console.log(`\n📱 Access points (via HTTPS):`);
  console.log(`   Home:   https://localhost:${PORT}`);
  console.log(`   Camera: https://localhost:${PORT}/camera`);
  console.log(`   Viewer: https://localhost:${PORT}/viewer`);
  console.log(`\n💡 Open camera page on one device and viewer on another (use your local IP address)\n`);
});
