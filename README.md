# 🔐 Surveillance System

A real-time motion detection surveillance system built with Node.js, DiffCam Engine, Socket.IO, and React. One device acts as a camera to detect motion, while other devices can view the live feed and receive instant motion alerts.

## Features

- **Real-time Motion Detection**: Uses DiffCam Engine to detect motion by comparing consecutive video frames
- **Bounding Box Tracking**: Automatically draws bounding boxes around detected motion areas
- **Instant Alerts**: Sends snapshots with motion alerts to all connected viewers in real-time
- **Adjustable Sensitivity**: Customize pixel threshold and motion score settings
- **Alert Sounds**: Optional audio alerts on both camera and viewer devices
- **Mobile-Friendly**: Works on desktop and mobile browsers (phones, tablets)
- **Low Bandwidth**: Sends images only when motion is detected, not continuous streaming
- **Multi-Viewer Support**: Multiple viewers can monitor the same camera simultaneously

## Architecture

### Camera (Browser 1)
- Accesses webcam using WebRTC
- Uses DiffCam Engine for motion detection
- Draws bounding boxes around motion
- Sends snapshots to server via Socket.IO
- Plays local alert sound (optional)

### Server (Node.js)
- Express server for serving static files
- Socket.IO for real-time bidirectional communication
- Relays motion alerts from camera to all viewers
- Manages client connections and rooms

### Viewer (Browser 2+)
- Displays latest camera snapshots
- Shows motion alerts with timestamps
- Keeps history of detected motion events
- Plays alert sound on new motion (optional)
- Click thumbnails to view past alerts

## Installation

### Prerequisites

- Node.js (v14 or higher)
- npm (comes with Node.js)

### Setup

1. **Navigate to the project directory:**
   ```bash
   cd surveillance-system
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the server:**
   ```bash
   npm start
   ```

4. **Access the application:**
   - Open your browser and go to `http://localhost:3000`
   - You'll see the home page with links to Camera and Viewer

## Usage

### Basic Setup (Single Computer Testing)

1. Start the server with `npm start`
2. Open `http://localhost:3000/camera` in one browser tab
3. Click "Start Camera" and allow camera permissions
4. Open `http://localhost:3000/viewer` in another tab
5. Wave your hand in front of the camera to test motion detection

### Multi-Device Setup (Phone as Camera, Computer as Viewer)

1. **Start the server on your computer:**
   ```bash
   npm start
   ```

2. **Find your computer's local IP address:**
   - **Mac/Linux**: Run `ifconfig | grep "inet "` or `hostname -I`
   - **Windows**: Run `ipconfig` and find IPv4 Address
   - Example: `192.168.1.100`

3. **On your phone (Camera):**
   - Connect to the same WiFi network as your computer
   - Open browser and go to `http://YOUR_IP:3000/camera`
   - Example: `http://192.168.1.100:3000/camera`
   - Allow camera permissions when prompted
   - Click "Start Camera"

4. **On your computer (Viewer):**
   - Open `http://localhost:3000/viewer` or `http://YOUR_IP:3000/viewer`
   - You should see a "Waiting for camera feed..." message
   - Once motion is detected by the phone, alerts will appear

### Adjusting Sensitivity

On the **Camera** page:

- **Pixel Sensitivity** (10-100): Lower values make the camera more sensitive to small pixel changes
  - Default: 32
  - Decrease for more sensitivity (detects subtle movements)
  - Increase for less sensitivity (ignores minor changes)

- **Motion Threshold** (5-50): Lower values trigger motion detection with smaller movements
  - Default: 20
  - Decrease to detect smaller motion areas
  - Increase to only detect significant movements

### Tips for Best Results

1. **Lighting**: Ensure consistent lighting. Avoid direct sunlight or flickering lights that might trigger false positives
2. **Camera Placement**: Mount or place your camera phone in a stable position
3. **Background**: Static backgrounds work best. Moving trees, curtains, or busy patterns may cause false detections
4. **Sensitivity**: Start with default settings and adjust based on your environment
5. **Distance**: For best results, keep the monitored area within 10-15 feet of the camera

## Project Structure

```
surveillance-system/
├── server.js              # Node.js/Express server with Socket.IO
├── package.json           # Project dependencies
├── README.md             # This file
└── public/               # Frontend files
    ├── index.html        # Home page
    ├── camera.html       # Camera page
    ├── viewer.html       # Viewer page
    ├── styles.css        # CSS styles
    └── js/
        ├── diffcam-engine.js  # Motion detection engine
        ├── camera.js          # React camera component
        └── viewer.js          # React viewer component
```

## Technology Stack

- **Backend**: Node.js, Express, Socket.IO
- **Frontend**: React (via CDN), HTML5 Canvas, WebRTC
- **Motion Detection**: Custom DiffCam Engine implementation
- **Real-time Communication**: Socket.IO (WebSocket with fallback)

## How Motion Detection Works

1. **Frame Capture**: Continuously captures frames from the webcam
2. **Difference Calculation**: Compares each frame with the previous frame pixel-by-pixel
3. **Threshold Application**: Pixels with differences above the threshold are marked as "motion"
4. **Bounding Box**: Calculates the bounding rectangle around all motion pixels
5. **Score Calculation**: Computes a motion score based on the percentage of changed pixels
6. **Alert Trigger**: If the score exceeds the threshold, captures a snapshot and sends it to the server
7. **Relay**: Server broadcasts the alert to all connected viewers

## Troubleshooting

### Camera not working
- Ensure you've granted camera permissions in your browser
- Try using HTTPS if on mobile (some browsers require secure context)
- Check if another app is using the camera

### No connection between devices
- Verify both devices are on the same WiFi network
- Check firewall settings (port 3000 must be open)
- Ensure you're using the correct IP address

### Too many false alarms
- Increase the Motion Threshold setting
- Increase the Pixel Sensitivity setting
- Improve lighting conditions
- Stabilize the camera

### Viewer not receiving alerts
- Check that the camera is running and motion is being detected
- Verify the connection status indicator is green on both pages
- Check browser console for errors (F12 → Console)

## Browser Compatibility

- **Chrome/Edge**: ✅ Fully supported
- **Firefox**: ✅ Fully supported
- **Safari**: ✅ Supported (iOS 11+)
- **Mobile browsers**: ✅ Supported on modern iOS/Android

## Security Considerations

⚠️ **This is a development/demo application. For production use:**

- Implement authentication and authorization
- Use HTTPS/WSS for encrypted connections
- Add rate limiting to prevent abuse
- Implement session management
- Store alerts securely if needed
- Add CSP headers for XSS protection
- Consider privacy laws regarding surveillance

## Future Enhancements

- [ ] Recording and saving motion events to disk
- [ ] Multiple camera support
- [ ] Pan/tilt control (if using compatible cameras)
- [ ] Email/SMS notifications
- [ ] Motion detection zones
- [ ] Continuous low-FPS streaming option
- [ ] Dark mode UI
- [ ] User authentication
- [ ] Cloud storage integration
- [ ] Mobile apps (React Native)

## License

MIT License - Feel free to use and modify as needed.

## Author

Built with Node.js, Socket.IO, React, and the DiffCam Engine concept.

---

**Enjoy your surveillance system! 📹👁️**
