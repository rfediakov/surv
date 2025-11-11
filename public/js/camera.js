/**
 * Camera Component - Multi-camera motion detection
 */
const { useState, useEffect, useRef } = React;

function CameraApp() {
  const [isActive, setIsActive] = useState(false);
  const [status, setStatus] = useState("Not started");
  const [motionCount, setMotionCount] = useState(0);
  const [sensitivity, setSensitivity] = useState({ pixel: 15, score: 10 });
  const [soundEnabled, setSoundEnabled] = useState(true);

  // UI visibility
  const [showServerInfo, setShowServerInfo] = useState(true);
  const [showWiFiSignal, setShowWiFiSignal] = useState(true);
  const [showClientList, setShowClientList] = useState(true);
  const [serverInfo, setServerInfo] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [wifiSignal, setWifiSignal] = useState(0);

  // Custom client names
  const [clientNames, setClientNames] = useState({});
  const [editingClientId, setEditingClientId] = useState(null);
  const [editNameValue, setEditNameValue] = useState("");

  // Theme & layout
  const [currentTheme, setCurrentTheme] = useState("kali");
  const [showConnectionInfo, setShowConnectionInfo] = useState(true);
  const [showVideoContainer, setShowVideoContainer] = useState(true);
  const [showSettingsContainer, setShowSettingsContainer] = useState(true);
  const [liveViewWidth, setLiveViewWidth] = useState(100);
  const [appVersion] = useState("1.2.0");

  // Collapsible sections
  const [showHeader, setShowHeader] = useState(true);
  const [showConnectionSection, setShowConnectionSection] = useState(true);
  const [showLiveViewSection, setShowLiveViewSection] = useState(true);
  const [showMotionAlertsSection, setShowMotionAlertsSection] = useState(true);
  const [showSettingsSection, setShowSettingsSection] = useState(true);

  // Activity timestamps
  const [lastActivity, setLastActivity] = useState({
    connection: new Date(),
    liveView: new Date(),
    motion: null,
    settings: new Date(),
  });

  // Camera name (editable)
  const [cameraName, setCameraName] = useState(() => {
    const saved = localStorage.getItem("cameraName");
    return saved || `Cam-${Math.floor(Math.random() * 9999)}`;
  });
  const [editingName, setEditingName] = useState(false);

  const videoRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const diffCanvasRef = useRef(null);
  const motionCanvasRef = useRef(null);
  const engineRef = useRef(null);
  const socketRef = useRef(null);
  const audioRef = useRef(null);

  // Save camera name
  const saveCameraName = () => {
    localStorage.setItem("cameraName", cameraName);
    setEditingName(false);
    if (socketRef.current?.connected) {
      socketRef.current.emit("register", "camera", cameraName);
    }
  };

  useEffect(() => {
    socketRef.current = io();

    socketRef.current.on("connect", () => {
      console.log("Connected to server");
      socketRef.current.emit("register", "camera", cameraName);
      setStatus("Connected to server");

      socketRef.current.emit("request-server-info");
      socketRef.current.emit("request-client-list");
    });

    socketRef.current.on("disconnect", () => {
      console.log("Disconnected from server");
      setStatus("Disconnected from server");
    });

    socketRef.current.on("server-info", (info) => setServerInfo(info));
    socketRef.current.on("client-list-updated", (clients) => setClientList(clients));
    socketRef.current.on("client-list", (clients) => setClientList(clients));

    // WiFi signal simulation
    const updateWiFiSignal = () => {
      if (navigator.connection?.effectiveType) {
        const map = { "4g": 95, "3g": 70, "2g": 40, "slow-2g": 20 };
        setWifiSignal(map[navigator.connection.effectiveType] || 80);
      } else {
        const base = 85;
        const variation = (Math.random() - 0.5) * 10;
        setWifiSignal(Math.max(50, Math.min(100, base + variation)));
      }
    };
    updateWiFiSignal();
    const wifiInterval = setInterval(updateWiFiSignal, 5000);

    // Alert sound
    audioRef.current = new Audio(
      "data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZURE"
    );

    return () => {
      clearInterval(wifiInterval);
      if (engineRef.current) engineRef.current.stopCamera();
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [cameraName]);

  const startCamera = async () => {
    try {
      setStatus("Starting camera...");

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
          setMotionCount((prev) => prev + 1);
          setStatus(`Motion! Score: ${motionData.score}`);
          setLastActivity((prev) => ({ ...prev, motion: new Date() }));

          if (soundEnabled && audioRef.current) {
            audioRef.current.play().catch(() => {});
          }

          const snapshot = engineRef.current.captureSnapshot(motionData.boundingBox);

          if (socketRef.current?.connected) {
            socketRef.current.emit("motion-detected", {
              image: snapshot,
              timestamp: new Date().toISOString(),
              boundingBox: motionData.boundingBox,
              score: motionData.score,
            });
          }
        },
      });

      await engine.startCamera();
      engine.start();
      setIsActive(true);
      setStatus("Camera active - monitoring");
    } catch (error) {
      setStatus(`Error: ${error.message}`);
      alert("Camera access denied. Check permissions.");
    }
  };

  const stopCamera = () => {
    if (engineRef.current) {
      engineRef.current.stopCamera();
      engineRef.current = null;
    }
    setIsActive(false);
    setStatus("Camera stopped");
  };

  const updateSensitivity = (type, value) => {
    const newVal = Number(value);
    setSensitivity((prev) => ({ ...prev, [type]: newVal }));
    if (engineRef.current) {
      engineRef.current.setSensitivity(
        type === "pixel" ? newVal : sensitivity.pixel,
        type === "score" ? newVal : sensitivity.score
      );
    }
  };

  const getClientAddress = () => {
    return socketRef.current?.io?.engine?.transport?.socket?.localAddress || window.location.href;
  };

  // Theme
  const handleThemeChange = (theme) => {
    setCurrentTheme(theme);
    document.body.className = theme ? `theme-${theme}` : "";
  };
  useEffect(() => {
    const saved = localStorage.getItem("theme") || "kali";
    setCurrentTheme(saved);
    handleThemeChange(saved);
  }, []);
  useEffect(() => localStorage.setItem("theme", currentTheme), [currentTheme]);

  // Client names
  useEffect(() => {
    const saved = localStorage.getItem("clientNames");
    if (saved) setClientNames(JSON.parse(saved));
  }, []);
  useEffect(() => localStorage.setItem("clientNames", JSON.stringify(clientNames)), [clientNames]);

  const startEditing = (id, cur) => { setEditingClientId(id); setEditNameValue(cur || ""); };
  const cancelEditing = () => { setEditingClientId(null); setEditNameValue(""); };
  const saveClientName = (id) => {
    if (editNameValue.trim()) {
      setClientNames(p => ({ ...p, [id]: editNameValue.trim() }));
    } else {
      setClientNames(p => { const n = { ...p }; delete n[id]; return n; });
    }
    cancelEditing();
  };
  const getClientDisplayName = (c) => clientNames[c.id] || c.ip;

  const formatTime = (date) => !date ? "Never" : new Date(date).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const getTimeSince = (date) => {
    if (!date) return "Never";
    const diff = Math.floor((Date.now() - new Date(date)) / 1000);
    return diff < 60 ? `${diff}s ago` : diff < 3600 ? `${Math.floor(diff / 60)}m ago` : `${Math.floor(diff / 3600)}h ago`;
  };

  return (
    <div className="app-container">
      {/* Header */}
      {showHeader ? (
        <header className="header">
          <h1>
            Surveillance Camera
            {editingName ? (
              <input
                autoFocus
                value={cameraName}
                onChange={e => setCameraName(e.target.value)}
                onBlur={saveCameraName}
                onKeyDown={e => e.key === "Enter" && saveCameraName()}
                style={{ width: "140px", marginLeft: "8px", fontSize: "1rem" }}
              />
            ) : (
              <span
                onDoubleClick={() => setEditingName(true)}
                style={{ cursor: "pointer", marginLeft: "8px", fontWeight: "normal" }}
              >
                – {cameraName}
              </span>
            )}
          </h1>
          <div className="status-bar">
            <span className={`status-indicator ${isActive ? "active" : ""}`}></span>
            <span>{status}</span>
            <button onClick={() => setShowHeader(false)} className="collapse-btn" title="Hide">Collapse</button>
          </div>
        </header>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowHeader(true)} className="expand-btn">
            Surveillance Camera – {cameraName} <span className="activity-time">{getTimeSince(lastActivity.connection)}</span>
          </button>
        </div>
      )}

      {/* Controls */}
      <div className="controls">
        <div className="button-group">
          {!isActive ? (
            <button onClick={startCamera} className="btn btn-primary">Start Camera</button>
          ) : (
            <button onClick={stopCamera} className="btn btn-danger">Stop Camera</button>
          )}
        </div>
      </div>

      {/* Connection Info */}
      {showConnectionInfo && (showServerInfo || showWiFiSignal || showClientList) && (
        <>
          {showConnectionSection ? (
            <div className="collapsible-panel">
              <div className="container-toggle" onClick={() => setShowConnectionSection(false)}>
                <h3>Connection Info</h3>
                <div>
                  <span className="activity-badge">{getTimeSince(lastActivity.connection)}</span>
                  <span className="collapse-icon">Collapse</span>
                </div>
              </div>
              <div className="collapsible-content">
                <div className="info-panel">
                  {showServerInfo && serverInfo && (
                    <div className="info-section">
                      <h4>Server & Client</h4>
                      <div><strong>Server:</strong> {serverInfo.serverAddress}</div>
                      <div><strong>Client:</strong> {getClientAddress()}</div>
                    </div>
                  )}
                  {showWiFiSignal && (
                    <div className="info-section">
                      <h4>WiFi Signal</h4>
                      <div><strong>Strength:</strong> {Math.round(wifiSignal)}%
                        <div className="signal-bar"><div className="signal-fill" style={{ width: `${wifiSignal}%` }}></div></div>
                      </div>
                    </div>
                  )}
                  {showClientList && (
                    <div className="info-section">
                      <h4>Connected Clients ({clientList.length})</h4>
                      <div className="client-list">
                        {clientList.length === 0 ? <div className="no-clients">None</div> :
                          clientList.map(c => (
                            <div key={c.id} className="client-item">
                              {editingClientId === c.id ? (
                                <div className="client-edit-form">
                                  <input
                                    type="text" value={editNameValue}
                                    onChange={e => setEditNameValue(e.target.value)}
                                    onKeyDown={e => { if (e.key === "Enter") saveClientName(c.id); if (e.key === "Escape") cancelEditing(); }}
                                    autoFocus placeholder="Name"
                                  />
                                  <button onClick={() => saveClientName(c.id)} className="btn-icon">Check</button>
                                  <button onClick={cancelEditing} className="btn-icon">Cross</button>
                                </div>
                              ) : (
                                <>
                                  <div className="client-name-wrapper">
                                    <span className="client-type">{c.type}</span>
                                    <span className="client-id">{getClientDisplayName(c)}</span>
                                  </div>
                                  <button onClick={() => startEditing(c.id, clientNames[c.id])} className="btn-icon">Edit</button>
                                </>
                              )}
                            </div>
                          ))
                        }
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="collapsed-section">
              <button onClick={() => setShowConnectionSection(true)} className="expand-btn">
                Connection Info <span className="activity-time">{getTimeSince(lastActivity.connection)}</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Live View */}
      {showLiveViewSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowLiveViewSection(false)}>
            <h3>Live View</h3>
            <div>
              <span className="activity-badge">{getTimeSince(lastActivity.liveView)}</span>
              {lastActivity.motion && <span className="activity-badge" style={{ background: "var(--danger-color)" }}>MOTION {getTimeSince(lastActivity.motion)}</span>}
              <span className="collapse-icon">Collapse</span>
            </div>
          </div>
          <div className="collapsible-content">
            {showVideoContainer && (
              <div className="video-container" style={{ width: `${liveViewWidth}%`, margin: "0 auto" }}>
                <video ref={videoRef} autoPlay playsInline muted style={{ display: "none" }}></video>
                <div className="canvas-wrapper">
                  <canvas ref={captureCanvasRef} width="640" height="480" className="main-canvas"></canvas>
                  <canvas ref={motionCanvasRef} width="640" height="480" className="overlay-canvas"></canvas>
                  <canvas ref={diffCanvasRef} width="640" height="480" style={{ display: "none" }}></canvas>
                </div>
                <div className="motion-counter">Motion Events: <strong>{motionCount}</strong></div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowLiveViewSection(true)} className="expand-btn">
            Live View {lastActivity.motion && `| MOTION ${getTimeSince(lastActivity.motion)}`}
          </button>
        </div>
      )}

      {/* Motion Alerts */}
      {showMotionAlertsSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowMotionAlertsSection(false)}>
            <h3>Motion Alerts</h3>
            <div>
              <span className="activity-badge">{lastActivity.motion ? getTimeSince(lastActivity.motion) : "None"}</span>
              <span className="collapse-icon">Collapse</span>
            </div>
          </div>
          <div className="collapsible-content">
            <div className="motion-alerts-info">
              <p><strong>Total:</strong> {motionCount}</p>
              <p><strong>Last:</strong> {lastActivity.motion ? formatTime(lastActivity.motion) : "Never"}</p>
              <p><strong>Status:</strong> {isActive ? "Active" : "Inactive"}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowMotionAlertsSection(true)} className="expand-btn">
            Motion Alerts <span className="activity-time">{lastActivity.motion ? getTimeSince(lastActivity.motion) : "None"}</span>
          </button>
        </div>
      )}

      {/* Settings */}
      {showSettingsSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowSettingsSection(false)}>
            <h3>Settings</h3>
            <div>
              <span className="activity-badge">{getTimeSince(lastActivity.settings)}</span>
              <span className="collapse-icon">Collapse</span>
            </div>
          </div>
          <div className="collapsible-content">
            {showSettingsContainer && (
              <div className="settings">
                {/* Theme */}
                <div className="settings-section">
                  <div className="settings-section-title">Theme</div>
                  <div className="theme-buttons">
                    {["", "hackers", "pentagon", "cyberpunk", "kali"].map(t => (
                      <button key={t} className={`theme-btn ${currentTheme === t ? "active" : ""}`} onClick={() => handleThemeChange(t)}>
                        {t || "Default"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Visibility */}
                <div className="settings-section">
                  <div className="settings-section-title">Show/Hide</div>
                  <div className="toggle-group">
                    <div className="toggle-item"><input type="checkbox" checked={showConnectionInfo} onChange={e => setShowConnectionInfo(e.target.checked)} id="c1"/><label htmlFor="c1">Connection</label></div>
                    <div className="toggle-item"><input type="checkbox" checked={showVideoContainer} onChange={e => setShowVideoContainer(e.target.checked)} id="c2"/><label htmlFor="c2">Video</label></div>
                    <div className="toggle-item"><input type="checkbox" checked={showSettingsContainer} onChange={e => setShowSettingsContainer(e.target.checked)} id="c3"/><label htmlFor="c3">Settings</label></div>
                  </div>
                </div>

                {/* Width */}
                <div className="settings-section">
                  <div className="settings-section-title">Video Width</div>
                  <div className="width-control">
                    <input type="range" min="50" max="100" value={liveViewWidth} onChange={e => setLiveViewWidth(e.target.value)} />
                    <div className="width-display">{liveViewWidth}%</div>
                  </div>
                </div>

                {/* Motion */}
                <div className="settings-section">
                  <div className="settings-section-title">Motion Detection</div>
                  <div className="setting-item"><label><input type="checkbox" checked={soundEnabled} onChange={e => setSoundEnabled(e.target.checked)} /> Alert Sound</label></div>
                  <div className="setting-item">
                    <label>Pixel Sensitivity: {sensitivity.pixel}
                      <input type="range" min="10" max="100" value={sensitivity.pixel} onChange={e => updateSensitivity("pixel", e.target.value)} disabled={!isActive} />
                    </label>
                  </div>
                  <div className="setting-item">
                    <label>Motion Threshold: {sensitivity.score}
                      <input type="range" min="5" max="50" value={sensitivity.score} onChange={e => updateSensitivity("score", e.target.value)} disabled={!isActive} />
                    </label>
                  </div>
                </div>

                {/* Info Display */}
                <div className="settings-section">
                  <div className="settings-section-title">Info Display</div>
                  <div className="toggle-group">
                    <div className="toggle-item"><input type="checkbox" checked={showServerInfo} onChange={e => setShowServerInfo(e.target.checked)} id="i1"/><label htmlFor="i1">Server</label></div>
                    <div className="toggle-item"><input type="checkbox" checked={showWiFiSignal} onChange={e => setShowWiFiSignal(e.target.checked)} id="i2"/><label htmlFor="i2">WiFi</label></div>
                    <div className="toggle-item"><input type="checkbox" checked={showClientList} onChange={e => setShowClientList(e.target.checked)} id="i3"/><label htmlFor="i3">Clients</label></div>
                  </div>
                </div>

                <div className="version-display"><span className="version-label">App Version:</span> {appVersion}</div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowSettingsSection(true)} className="expand-btn">
            Settings <span className="activity-time">{getTimeSince(lastActivity.settings)}</span>
          </button>
        </div>
      )}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<CameraApp />);