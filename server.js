const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/camera', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'camera.html'));
});

app.get('/viewer', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'viewer.html'));
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // Handle client type registration
  socket.on('register', (type) => {
    socket.clientType = type;
    console.log(`Client ${socket.id} registered as ${type}`);
    
    if (type === 'viewer') {
      socket.join('viewers');
    } else if (type === 'camera') {
      socket.join('cameras');
    }
  });

  // Handle motion detection event from camera
  socket.on('motion-detected', (data) => {
    console.log(`Motion detected from camera ${socket.id}`);
    // Relay image to all viewers
    io.to('viewers').emit('motion-alert', {
      image: data.image,
      timestamp: data.timestamp,
      boundingBox: data.boundingBox,
      cameraId: socket.id
    });
  });

  // Handle periodic frame updates (optional low-FPS streaming)
  socket.on('frame-update', (data) => {
    // Relay frame to all viewers
    io.to('viewers').emit('frame-update', {
      image: data.image,
      timestamp: data.timestamp,
      cameraId: socket.id
    });
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id} (${socket.clientType || 'unknown'})`);
  });

  // Handle errors
  socket.on('error', (error) => {
    console.error(`Socket error from ${socket.id}:`, error);
  });
});

httpServer.listen(PORT, () => {
  console.log(`\n🚀 Surveillance System Server running on port ${PORT}`);
  console.log(`\n📱 Access points:`);
  console.log(`   Home:   http://localhost:${PORT}`);
  console.log(`   Camera: http://localhost:${PORT}/camera`);
  console.log(`   Viewer: http://localhost:${PORT}/viewer`);
  console.log(`\n💡 Open camera page on one device and viewer on another\n`);
});
