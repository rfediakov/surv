/**
 * Camera Component - React-based motion detection camera
 */

const { useState, useEffect, useRef } = React;

function CameraApp() {
  const [isActive, setIsActive] = useState(false);
  const [status, setStatus] = useState('Not started');
  const [motionCount, setMotionCount] = useState(0);
  const [sensitivity, setSensitivity] = useState({ pixel: 32, score: 20 });
  const [soundEnabled, setSoundEnabled] = useState(true);
  
  // Info display states
  const [showServerInfo, setShowServerInfo] = useState(true);
  const [showWiFiSignal, setShowWiFiSignal] = useState(true);
  const [showClientList, setShowClientList] = useState(true);
  const [serverInfo, setServerInfo] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [wifiSignal, setWifiSignal] = useState(0);
  
  const videoRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const diffCanvasRef = useRef(null);
  const motionCanvasRef = useRef(null);
  const engineRef = useRef(null);
  const socketRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    // Initialize Socket.IO connection
    socketRef.current = io();
    
    socketRef.current.on('connect', () => {
      console.log('Connected to server');
      socketRef.current.emit('register', 'camera');
      setStatus('Connected to server');
      
      // Request server info
      socketRef.current.emit('request-server-info');
      socketRef.current.emit('request-client-list');
    });

    socketRef.current.on('disconnect', () => {
      console.log('Disconnected from server');
      setStatus('Disconnected from server');
    });

    // Handle server info response
    socketRef.current.on('server-info', (info) => {
      setServerInfo(info);
    });

    // Handle client list updates
    socketRef.current.on('client-list-updated', (clients) => {
      setClientList(clients);
    });

    socketRef.current.on('client-list', (clients) => {
      setClientList(clients);
    });

    // Simulate WiFi signal strength (browsers don't provide direct access to this)
    const updateWiFiSignal = () => {
      // Simulate based on connection quality or network info
      if (navigator.connection) {
        const connection = navigator.connection;
        // Map effectiveType to signal strength
        const strengthMap = {
          '4g': 95,
          '3g': 70,
          '2g': 40,
          'slow-2g': 20
        };
        setWifiSignal(strengthMap[connection.effectiveType] || 80);
      } else if (navigator.mozConnection) {
        // Firefox fallback
        const connection = navigator.mozConnection;
        const strengthMap = {
          '4g': 95,
          '3g': 70,
          '2g': 40,
          'slow-2g': 20
        };
        setWifiSignal(strengthMap[connection.effectiveType] || 80);
      } else if (navigator.webkitConnection) {
        // Webkit fallback
        const connection = navigator.webkitConnection;
        const strengthMap = {
          '4g': 95,
          '3g': 70,
          '2g': 40,
          'slow-2g': 20
        };
        setWifiSignal(strengthMap[connection.effectiveType] || 80);
      } else {
        // Default simulation with slight variation
        const baseSignal = 85;
        const variation = (Math.random() - 0.5) * 10; // -5 to +5
        setWifiSignal(Math.max(50, Math.min(100, baseSignal + variation)));
      }
    };
    
    updateWiFiSignal();
    const wifiInterval = setInterval(updateWiFiSignal, 5000);

    // Initialize audio for alerts
    audioRef.current = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZURE');
    
    return () => {
      clearInterval(wifiInterval);
      if (engineRef.current) {
        engineRef.current.stopCamera();
      }
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  const startCamera = async () => {
    try {
      setStatus('Starting camera...');
      
      // Initialize DiffCam Engine
      const engine = new DiffCamEngine();
      engineRef.current = engine;
      
      engine.init({
        video: videoRef.current,
        captureCanvas: captureCanvasRef.current,
        diffCanvas: diffCanvasRef.current,
        motionCanvas: motionCanvasRef.current,
        pixelDiffThreshold: sensitivity.pixel,
        scoreThreshold: sensitivity.score,
        onMotion: (motionData) => {
          // Use arrow function to maintain correct reference
          console.log('Motion detected:', motionData);
          
          setMotionCount(prev => prev + 1);
          setStatus(`Motion detected! Score: ${motionData.score}`);
          
          // Play alert sound
          if (soundEnabled && audioRef.current) {
            audioRef.current.play().catch(e => console.log('Audio play failed:', e));
          }
          
          // Capture snapshot with bounding box
          const snapshot = engineRef.current.captureSnapshot(motionData.boundingBox);
          
          // Send to server
          if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit('motion-detected', {
              image: snapshot,
              timestamp: new Date().toISOString(),
              boundingBox: motionData.boundingBox,
              score: motionData.score
            });
          }
        }
      });
      
      await engine.startCamera();
      engine.start();
      
      setIsActive(true);
      setStatus('Camera active - monitoring for motion');
    } catch (error) {
      console.error('Failed to start camera:', error);
      setStatus(`Error: ${error.message}`);
      alert('Failed to access camera. Please ensure camera permissions are granted.');
    }
  };

  const stopCamera = () => {
    if (engineRef.current) {
      engineRef.current.stopCamera();
      engineRef.current = null;
    }
    setIsActive(false);
    setStatus('Camera stopped');
  };


  const updateSensitivity = (type, value) => {
    const newSensitivity = { ...sensitivity, [type]: Number(value) };
    setSensitivity(newSensitivity);
    
    if (engineRef.current) {
      engineRef.current.setSensitivity(newSensitivity.pixel, newSensitivity.score);
    }
  };

  const getClientAddress = () => {
    if (!socketRef.current) return 'Unknown';
    return socketRef.current.io.engine.transport.socket?.localAddress || window.location.href;
  };

  return (
    <div className="app-container">
      <header className="header">
        <h1>📹 Surveillance Camera</h1>
        <div className="status-bar">
          <span className={`status-indicator ${isActive ? 'active' : ''}`}></span>
          <span>{status}</span>
        </div>
      </header>

      {/* Info Display Panel */}
      {(showServerInfo || showWiFiSignal || showClientList) && (
        <div className="info-panel">
          {showServerInfo && serverInfo && (
            <div className="info-section">
              <h3>🔗 Connection Info</h3>
              <div className="info-item">
                <strong>Server:</strong> {serverInfo.serverAddress}
              </div>
              <div className="info-item">
                <strong>Client:</strong> {getClientAddress()}
              </div>
            </div>
          )}

          {showWiFiSignal && (
            <div className="info-section">
              <h3>📶 WiFi Signal</h3>
              <div className="info-item">
                <strong>Strength:</strong> {Math.round(wifiSignal)}%
                <div className="signal-bar">
                  <div className="signal-fill" style={{ width: `${wifiSignal}%` }}></div>
                </div>
              </div>
            </div>
          )}

          {showClientList && (
            <div className="info-section">
              <h3>👥 Connected Clients ({clientList.length})</h3>
              <div className="client-list">
                {clientList.length === 0 ? (
                  <div className="no-clients">No other clients connected</div>
                ) : (
                  clientList.map((client) => (
                    <div key={client.id} className="client-item">
                      <span className="client-type">{client.type || 'unknown'}</span>
                      <span className="client-id">{client.id.slice(0, 8)}...</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="main-content">
        <div className="video-container">
          <video ref={videoRef} autoPlay playsInline muted style={{ display: 'none' }}></video>
          
          <div className="canvas-wrapper">
            <canvas ref={captureCanvasRef} width="640" height="480" className="main-canvas"></canvas>
            <canvas ref={motionCanvasRef} width="640" height="480" className="overlay-canvas"></canvas>
            <canvas ref={diffCanvasRef} width="640" height="480" style={{ display: 'none' }}></canvas>
          </div>
          
          <div className="motion-counter">
            Motion Events: <strong>{motionCount}</strong>
          </div>
        </div>

        <div className="controls">
          <div className="button-group">
            {!isActive ? (
              <button onClick={startCamera} className="btn btn-primary">
                Start Camera
              </button>
            ) : (
              <button onClick={stopCamera} className="btn btn-danger">
                Stop Camera
              </button>
            )}
          </div>

          <div className="settings">
            <h3>Settings</h3>
            
            <div className="setting-item">
              <label>
                <input 
                  type="checkbox" 
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                />
                Alert Sound
              </label>
            </div>
            
            <div className="setting-group">
              <h4>Display Options</h4>
              
              <div className="setting-item">
                <label>
                  <input 
                    type="checkbox" 
                    checked={showServerInfo}
                    onChange={(e) => setShowServerInfo(e.target.checked)}
                  />
                  Show Server/Client Address
                </label>
              </div>

              <div className="setting-item">
                <label>
                  <input 
                    type="checkbox" 
                    checked={showWiFiSignal}
                    onChange={(e) => setShowWiFiSignal(e.target.checked)}
                  />
                  Show WiFi Signal
                </label>
              </div>

              <div className="setting-item">
                <label>
                  <input 
                    type="checkbox" 
                    checked={showClientList}
                    onChange={(e) => setShowClientList(e.target.checked)}
                  />
                  Show Connected Clients
                </label>
              </div>
            </div>

            <div className="setting-item">
              <label>
                Pixel Sensitivity: {sensitivity.pixel}
                <input 
                  type="range" 
                  min="10" 
                  max="100" 
                  value={sensitivity.pixel}
                  onChange={(e) => updateSensitivity('pixel', e.target.value)}
                  disabled={!isActive}
                />
              </label>
              <small>Lower = more sensitive to pixel changes</small>
            </div>

            <div className="setting-item">
              <label>
                Motion Threshold: {sensitivity.score}
                <input 
                  type="range" 
                  min="5" 
                  max="50" 
                  value={sensitivity.score}
                  onChange={(e) => updateSensitivity('score', e.target.value)}
                  disabled={!isActive}
                />
              </label>
              <small>Lower = triggers on smaller movements</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Mount React app
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<CameraApp />);
