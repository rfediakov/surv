/**
 * Viewer Component - React-based surveillance viewer
 */

const { useState, useEffect, useRef } = React;

function ViewerApp() {
  const [isConnected, setIsConnected] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [latestImage, setLatestImage] = useState(null);
  
  const socketRef = useRef(null);
  const audioRef = useRef(null);
  const alertsEndRef = useRef(null);

  useEffect(() => {
    // Initialize Socket.IO connection
    socketRef.current = io();
    
    socketRef.current.on('connect', () => {
      console.log('Connected to server');
      socketRef.current.emit('register', 'viewer');
      setIsConnected(true);
    });

    socketRef.current.on('disconnect', () => {
      console.log('Disconnected from server');
      setIsConnected(false);
    });

    // Handle motion alerts from camera
    socketRef.current.on('motion-alert', (data) => {
      console.log('Motion alert received:', data);
      
      const alert = {
        id: Date.now(),
        image: data.image,
        timestamp: new Date(data.timestamp),
        boundingBox: data.boundingBox,
        cameraId: data.cameraId,
        score: data.score
      };
      
      setAlerts(prev => [alert, ...prev].slice(0, 50)); // Keep last 50 alerts
      setLatestImage(alert);
      
      // Play alert sound
      if (soundEnabled && audioRef.current) {
        audioRef.current.play().catch(e => console.log('Audio play failed:', e));
      }
    });

    // Handle frame updates (optional low-FPS stream)
    socketRef.current.on('frame-update', (data) => {
      // Only update if no recent alert
      if (!latestImage || Date.now() - latestImage.id > 2000) {
        setLatestImage({
          id: Date.now(),
          image: data.image,
          timestamp: new Date(data.timestamp),
          cameraId: data.cameraId,
          isFrameUpdate: true
        });
      }
    });

    // Initialize audio for alerts (higher pitched beep)
    audioRef.current = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZURE');
    
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [soundEnabled]);

  useEffect(() => {
    // Auto-scroll to latest alert
    alertsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [alerts]);

  const clearAlerts = () => {
    setAlerts([]);
    setLatestImage(null);
  };

  const formatTime = (date) => {
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit' 
    });
  };

  const formatDate = (date) => {
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    });
  };

  return (
    <div className="app-container">
      <header className="header">
        <h1>👁️ Surveillance Viewer</h1>
        <div className="status-bar">
          <span className={`status-indicator ${isConnected ? 'active' : ''}`}></span>
          <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </header>

      <div className="main-content viewer-layout">
        <div className="live-view">
          <h2>Live View</h2>
          {latestImage ? (
            <div className="live-image-container">
              <img 
                src={latestImage.image} 
                alt="Latest capture" 
                className="live-image"
              />
              <div className="live-overlay">
                <span className={latestImage.isFrameUpdate ? 'frame-badge' : 'motion-badge'}>
                  {latestImage.isFrameUpdate ? '📹 Live' : '🚨 MOTION'}
                </span>
                <span className="timestamp">{formatTime(latestImage.timestamp)}</span>
              </div>
            </div>
          ) : (
            <div className="no-feed">
              <div className="placeholder">
                <p>Waiting for camera feed...</p>
                <p className="hint">Make sure camera is active</p>
              </div>
            </div>
          )}
          
          <div className="viewer-controls">
            <label className="sound-toggle">
              <input 
                type="checkbox" 
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
              />
              Alert Sound
            </label>
          </div>
        </div>

        <div className="alerts-panel">
          <div className="alerts-header">
            <h2>Motion Alerts ({alerts.length})</h2>
            {alerts.length > 0 && (
              <button onClick={clearAlerts} className="btn btn-sm">
                Clear All
              </button>
            )}
          </div>
          
          <div className="alerts-list">
            {alerts.length === 0 ? (
              <div className="no-alerts">
                <p>No motion detected yet</p>
              </div>
            ) : (
              alerts.map((alert) => (
                <div key={alert.id} className="alert-item">
                  <img 
                    src={alert.image} 
                    alt={`Motion at ${formatTime(alert.timestamp)}`}
                    className="alert-thumbnail"
                    onClick={() => setLatestImage(alert)}
                  />
                  <div className="alert-info">
                    <div className="alert-time">
                      {formatTime(alert.timestamp)}
                    </div>
                    <div className="alert-date">
                      {formatDate(alert.timestamp)}
                    </div>
                    {alert.score && (
                      <div className="alert-score">
                        Score: {alert.score}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={alertsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}

// Mount React app
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<ViewerApp />);
