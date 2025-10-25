# Quick Start Guide

## Install and Run (5 minutes)

### 1. Install Dependencies
```bash
cd surveillance-system
npm install
```

### 2. Start the Server
```bash
npm start
```

You should see:
```
🚀 Surveillance System Server running on port 3000

📱 Access points:
   Home:   http://localhost:3000
   Camera: http://localhost:3000/camera
   Viewer: http://localhost:3000/viewer

💡 Open camera page on one device and viewer on another
```

### 3. Test on Same Computer

**Option A: Two Browser Tabs**
1. Open `http://localhost:3000/camera` in Tab 1
2. Click "Start Camera" and allow permissions
3. Open `http://localhost:3000/viewer` in Tab 2
4. Wave your hand in front of the camera

**Option B: Two Browser Windows**
1. Open Camera in Chrome: `http://localhost:3000/camera`
2. Open Viewer in Safari: `http://localhost:3000/viewer`
3. Test motion detection

### 4. Test on Multiple Devices

**Find Your IP Address:**
```bash
# Mac/Linux
ifconfig | grep "inet " | grep -v 127.0.0.1

# Or simpler
ipconfig getifaddr en0
```

**Setup:**
1. **Computer** → Start server with `npm start`
2. **Phone** → Open `http://YOUR_IP:3000/camera`
   - Example: `http://192.168.1.100:3000/camera`
   - Allow camera permissions
   - Click "Start Camera"
3. **Computer** → Open `http://localhost:3000/viewer`
4. Move in front of phone camera to trigger alerts

## Troubleshooting

**Camera permission denied?**
- Check browser settings → Camera permissions
- Try a different browser

**Can't connect from phone?**
- Make sure both devices are on same WiFi
- Check firewall isn't blocking port 3000
- Verify IP address is correct

**Too sensitive/not sensitive enough?**
- Adjust "Pixel Sensitivity" slider on Camera page
- Adjust "Motion Threshold" slider on Camera page

## Common Use Cases

### Home Security Monitor
- Old phone/tablet as camera
- Computer/TV as viewer
- Mount camera phone pointing at door/window

### Baby Monitor
- Phone in baby's room as camera
- Your device as viewer
- Lower sensitivity to avoid false alerts

### Pet Monitoring
- Set up camera where pet hangs out
- Check viewer from anywhere in the house

## Architecture

```
┌─────────────┐         ┌─────────────┐         ┌─────────────┐
│   Camera    │         │   Server    │         │   Viewer    │
│  (Phone)    │────────▶│  (Node.js)  │────────▶│ (Computer)  │
│             │ Socket  │             │ Socket  │             │
│ DiffCam     │  .IO    │  Relay      │  .IO    │  Display    │
│ Detection   │         │  Messages   │         │  Alerts     │
└─────────────┘         └─────────────┘         └─────────────┘
```

## Next Steps

- Read full `README.md` for detailed documentation
- Adjust sensitivity settings for your environment
- Try multiple viewers simultaneously
- Experiment with different camera positions

---

**Need help?** Check the Troubleshooting section in README.md
