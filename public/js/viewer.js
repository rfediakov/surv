/**
 * Viewer Component - React-based surveillance viewer
 */
const { useState, useEffect, useRef } = React;

function ViewerApp() {
  const [isConnected, setIsConnected] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [latestImage, setLatestImage] = useState(null);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(false);
  
  // Info display states
  const [showServerInfo, setShowServerInfo] = useState(true);
  const [showWiFiSignal, setShowWiFiSignal] = useState(true);
  const [showClientList, setShowClientList] = useState(true);
  const [serverInfo, setServerInfo] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [wifiSignal, setWifiSignal] = useState(0);
  
  const [clientNames, setClientNames] = useState({});
  const [editingClientId, setEditingClientId] = useState(null);
  const [editNameValue, setEditNameValue] = useState('');
  
  // New feature states
  const [currentTheme, setCurrentTheme] = useState('pentagon');
  const [showConnectionInfo, setShowConnectionInfo] = useState(true);
  const [showLiveView, setShowLiveView] = useState(true);
  const [showAlertsPanel, setShowAlertsPanel] = useState(true);
  const [liveViewWidth, setLiveViewWidth] = useState(66);
  const [appVersion] = useState('1.1.0');
  
  // Collapsible section states
  const [showHeader, setShowHeader] = useState(false);
  const [showConnectionSection, setShowConnectionSection] = useState(true);
  const [showLiveViewSection, setShowLiveViewSection] = useState(true);
  const [showAlertsSection, setShowAlertsSection] = useState(true);
  const [showSettingsSection, setShowSettingsSection] = useState(false);
  
  // Latest activity timestamps
  const [lastActivity, setLastActivity] = useState({
    connection: new Date(),
    liveView: new Date(),
    alerts: new Date(),
    settings: new Date()
  });
  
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
      
      // Request server info
      socketRef.current.emit('request-server-info');
      socketRef.current.emit('request-client-list');
    });

    socketRef.current.on('disconnect', () => {
      console.log('Disconnected from server');
      setIsConnected(false);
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

    // Simulate WiFi signal strength
    const updateWiFiSignal = () => {
      console.log('Updating WiFi signal', navigator);
      if (navigator.connection) {
        const connection = navigator.connection;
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
      clearInterval(wifiInterval);
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [soundEnabled]);

  useEffect(() => {
    // Auto-scroll to latest alert only if enabled
    if (autoScrollEnabled && alertsEndRef.current) {
      alertsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [alerts, autoScrollEnabled]);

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

  const getClientAddress = () => {
    if (!socketRef.current) return 'Unknown';
    return socketRef.current.io.engine.transport.socket?.localAddress || window.location.href;
  };

  // Theme switching handler
  const handleThemeChange = (theme) => {
    setCurrentTheme(theme);
    document.body.className = theme ? `theme-${theme}` : '';
  };

  // Format time helper
  const formatTimeShort = (date) => {
    if (!date) return 'Never';
    return new Date(date).toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    });
  };

  // Calculate time since activity
  const getTimeSince = (date) => {
    if (!date) return 'Never';
    const now = new Date();
    const diff = Math.floor((now - new Date(date)) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  // Load saved theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || '';
    setCurrentTheme(savedTheme);
    handleThemeChange(savedTheme);
  }, []);

  // Save theme to localStorage
  useEffect(() => {
    localStorage.setItem('theme', currentTheme);
  }, [currentTheme]);

  // Load client names from localStorage on mount
  useEffect(() => {
    const savedNames = localStorage.getItem('clientNames');
    if (savedNames) {
      try {
        setClientNames(JSON.parse(savedNames));
      } catch (e) {
        console.error('Failed to parse client names:', e);
      }
    }
  }, []);

  // Save client names to localStorage when they change
  useEffect(() => {
    localStorage.setItem('clientNames', JSON.stringify(clientNames));
  }, [clientNames]);

  // Handler functions for renaming clients
  const startEditing = (clientId, currentName) => {
    setEditingClientId(clientId);
    setEditNameValue(currentName || '');
  };

  const cancelEditing = () => {
    setEditingClientId(null);
    setEditNameValue('');
  };

  const saveClientName = (clientId) => {
    if (editNameValue.trim()) {
      setClientNames(prev => ({
        ...prev,
        [clientId]: editNameValue.trim()
      }));
    } else {
      // Remove name if empty
      setClientNames(prev => {
        const newNames = { ...prev };
        delete newNames[clientId];
        return newNames;
      });
    }
    setEditingClientId(null);
    setEditNameValue('');
  };

  const getClientDisplayName = (client) => {
    const customName = clientNames[client.id];
    if (customName) return customName;
    // return `${client.type || 'unknown'}-${client.id.slice(0, 8)}`;
    return `${client.ip}`;
  };

  return (
    <div className="app-container">
      {/* Collapsible Header Section */}
      {showHeader ? (
        <header className="header">
          <h1>👁️ Surveillance Viewer</h1>
          <div className="status-bar">
            <span className={`status-indicator ${isConnected ? 'active' : ''}`}></span>
            <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
            <button 
              onClick={() => setShowHeader(false)}
              className="collapse-btn"
              title="Hide Header"
            >
              ▼
            </button>
          </div>
        </header>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowHeader(true)} className="expand-btn">
            👁️ Surveillance Viewer <span className="activity-time">{getTimeSince(lastActivity.connection)}</span>
          </button>
        </div>
      )}

      {/* Connection Info Section */}
      {showConnectionInfo && (showServerInfo || showWiFiSignal || showClientList) && (
        <>
          {showConnectionSection ? (
            <div className="collapsible-panel">
              <div className="container-toggle" onClick={() => setShowConnectionSection(false)}>
                <h3>🔗 Connection Info</h3>
                <div>
                  <span className="activity-badge">{getTimeSince(lastActivity.connection)}</span>
                  <span className="collapse-icon">▼</span>
                </div>
              </div>
              <div className="collapsible-content">
                <div className="info-panel">
                  {showServerInfo && serverInfo && (
                    <div className="info-section">
                      <h4>Server & Client</h4>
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
                      <h4>📶 WiFi Signal</h4>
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
                      <h4>👥 Connected Clients ({clientList.length})</h4>
                      <div className="client-list">
                        {clientList.length === 0 ? (
                          <div className="no-clients">No other clients connected</div>
                        ) : (
                          clientList.map((client) => (
                            <div key={client.id} className="client-item">
                              {editingClientId === client.id ? (
                                <div className="client-edit-form">
                                  <input
                                    type="text"
                                    value={editNameValue}
                                    onChange={(e) => setEditNameValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveClientName(client.id);
                                      if (e.key === 'Escape') cancelEditing();
                                    }}
                                    className="client-name-input"
                                    placeholder="Enter custom name"
                                    autoFocus
                                  />
                                  <div className="client-edit-buttons">
                                    <button
                                      onClick={() => saveClientName(client.id)}
                                      className="btn-icon save-btn"
                                      title="Save"
                                    >
                                      ✓
                                    </button>
                                    <button
                                      onClick={cancelEditing}
                                      className="btn-icon cancel-btn"
                                      title="Cancel"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="client-name-wrapper">
                                    <span className="client-type">{client.type || 'unknown'}</span>
                                    <span className="client-id">{getClientDisplayName(client)}</span>
                                  </div>
                                  <button
                                    onClick={() => startEditing(client.id, clientNames[client.id])}
                                    className="btn-icon edit-btn"
                                    title="Rename client"
                                  >
                                    ✏️
                                  </button>
                                </>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="collapsed-section">
              <button onClick={() => setShowConnectionSection(true)} className="expand-btn">
                🔗 Connection Info <span className="activity-time">{getTimeSince(lastActivity.connection)}</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Live View and Motion Alerts Layout */}
      <div className="main-content viewer-layout">
      {showLiveViewSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowLiveViewSection(false)}>
            <h2>📹 Live View</h2>
            <div>
              <span className="activity-badge">{getTimeSince(lastActivity.liveView)}</span>
              <span className="collapse-icon">▼</span>
            </div>
          </div>
          <div className="collapsible-content">
            {showLiveView && (
              <div className="live-view" style={{ flex: liveViewWidth }}>
                <h2>Live Feed</h2>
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
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowLiveViewSection(true)} className="expand-btn">
            📹 Live View <span className="activity-time">{getTimeSince(lastActivity.liveView)}</span>
          </button>
        </div>
      )}

      {/* Motion Alerts Section */}
      {showAlertsSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowAlertsSection(false)}>
            <h2>🚨 Motion Alerts ({alerts.length})</h2>
            <div>
              <span className="activity-badge">{getTimeSince(lastActivity.alerts)}</span>
              <span className="collapse-icon">▼</span>
            </div>
          </div>
          <div className="collapsible-content">
            {showAlertsPanel && (
              <div className="alerts-panel" style={{ flex: 100 - liveViewWidth }}>
                <div className="alerts-header">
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
            )}
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowAlertsSection(true)} className="expand-btn">
            🚨 Motion Alerts ({alerts.length}) <span className="activity-time">{getTimeSince(lastActivity.alerts)}</span>
          </button>
        </div>
      )}

      {/* Settings Section */}
      {showSettingsSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowSettingsSection(false)}>
            <h3>⚙️ Settings</h3>
            <div>
              <span className="activity-badge">{getTimeSince(lastActivity.settings)}</span>
              <span className="collapse-icon">▼</span>
            </div>
          </div>
          <div className="collapsible-content">
            <div className="settings-container">
              {/* Theme Selector */}
              <div className="settings-section">
                <div className="settings-section-title">🎨 Theme</div>
                <div className="theme-buttons">
                  <button 
                    className={`theme-btn ${currentTheme === '' ? 'active' : ''}`}
                    onClick={() => handleThemeChange('')}
                  >
                    Default
                  </button>
                  <button 
                    className={`theme-btn ${currentTheme === 'hackers' ? 'active' : ''}`}
                    onClick={() => handleThemeChange('hackers')}
                  >
                    Hackers
                  </button>
                  <button 
                    className={`theme-btn ${currentTheme === 'pentagon' ? 'active' : ''}`}
                    onClick={() => handleThemeChange('pentagon')}
                  >
                    Pentagon
                  </button>
                  <button 
                    className={`theme-btn ${currentTheme === 'cyberpunk' ? 'active' : ''}`}
                    onClick={() => handleThemeChange('cyberpunk')}
                  >
                    Cyberpunk
                  </button>
                  <button 
                    className={`theme-btn ${currentTheme === 'kali' ? 'active' : ''}`}
                    onClick={() => handleThemeChange('kali')}
                  >
                    Kali Linux
                  </button>
                </div>
              </div>

              {/* Container Visibility Controls */}
              <div className="settings-section">
                <div className="settings-section-title">👁️ Show/Hide Containers</div>
                <div className="toggle-group">
                  <div className="toggle-item">
                    <input 
                      type="checkbox" 
                      id="showConnectionViewer"
                      checked={showConnectionInfo}
                      onChange={(e) => setShowConnectionInfo(e.target.checked)}
                    />
                    <label htmlFor="showConnectionViewer">Connection Info Panel</label>
                  </div>
                  <div className="toggle-item">
                    <input 
                      type="checkbox" 
                      id="showLiveView"
                      checked={showLiveView}
                      onChange={(e) => setShowLiveView(e.target.checked)}
                    />
                    <label htmlFor="showLiveView">Live View Container</label>
                  </div>
                  <div className="toggle-item">
                    <input 
                      type="checkbox" 
                      id="showAlerts"
                      checked={showAlertsPanel}
                      onChange={(e) => setShowAlertsPanel(e.target.checked)}
                    />
                    <label htmlFor="showAlerts">Motion Alerts Container</label>
                  </div>
                </div>
              </div>

              {/* Live View Width Control */}
              <div className="settings-section">
                <div className="settings-section-title">📐 Live View Width</div>
                <div className="width-control">
                  <input 
                    type="range" 
                    min="40" 
                    max="80" 
                    value={liveViewWidth}
                    onChange={(e) => setLiveViewWidth(e.target.value)}
                  />
                  <div className="width-display">{liveViewWidth}%</div>
                </div>
              </div>

              {/* Sound Settings */}
              <div className="settings-section">
                <div className="settings-section-title">🔊 Sound</div>
                <div className="toggle-item">
                  <input 
                    type="checkbox" 
                    id="soundEnabled"
                    checked={soundEnabled}
                    onChange={(e) => setSoundEnabled(e.target.checked)}
                  />
                  <label htmlFor="soundEnabled">Alert Sound</label>
                </div>
              </div>

              {/* Display Behavior */}
              <div className="settings-section">
                <div className="settings-section-title">👀 Display Behavior</div>
                <div className="toggle-item">
                  <input 
                    type="checkbox" 
                    id="autoScrollEnabled"
                    checked={autoScrollEnabled}
                    onChange={(e) => setAutoScrollEnabled(e.target.checked)}
                  />
                  <label htmlFor="autoScrollEnabled">Auto-scroll to Latest Motion Alert</label>
                </div>
              </div>

              {/* Info Display */}
              <div className="settings-section">
                <div className="settings-section-title">📊 Info Display</div>
                <div className="toggle-group">
                  <div className="toggle-item">
                    <input 
                      type="checkbox" 
                      id="showServerInfo"
                      checked={showServerInfo}
                      onChange={(e) => setShowServerInfo(e.target.checked)}
                    />
                    <label htmlFor="showServerInfo">Server/Client Address</label>
                  </div>
                  <div className="toggle-item">
                    <input 
                      type="checkbox" 
                      id="showWiFiInfo"
                      checked={showWiFiSignal}
                      onChange={(e) => setShowWiFiSignal(e.target.checked)}
                    />
                    <label htmlFor="showWiFiInfo">WiFi Signal</label>
                  </div>
                  <div className="toggle-item">
                    <input 
                      type="checkbox" 
                      id="showClientsInfo"
                      checked={showClientList}
                      onChange={(e) => setShowClientList(e.target.checked)}
                    />
                    <label htmlFor="showClientsInfo">Connected Clients</label>
                  </div>
                </div>
              </div>

              {/* App Version */}
              <div className="version-display">
                <span className="version-label">App Version:</span> {appVersion}
              </div>
            </div>
          </div>
        </div>
        ) : (
          <div className="collapsed-section">
            <button onClick={() => setShowSettingsSection(true)} className="expand-btn">
              ⚙️ Settings <span className="activity-time">{getTimeSince(lastActivity.settings)}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Mount React app
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<ViewerApp />);
