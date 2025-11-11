/**
 * Viewer Component - Multi-camera surveillance
 */
const { useState, useEffect, useRef } = React;

function ViewerApp() {
  const [isConnected, setIsConnected] = useState(false);
  const [cameras, setCameras] = useState({}); // id → {name, lastFrame, alerts[]}
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);

  // UI
  const [showServerInfo, setShowServerInfo] = useState(true);
  const [showWiFiSignal, setShowWiFiSignal] = useState(true);
  const [showClientList, setShowClientList] = useState(true);
  const [serverInfo, setServerInfo] = useState(null);
  const [clientList, setClientList] = useState([]);
  const [wifiSignal, setWifiSignal] = useState(0);
  const [currentTheme, setCurrentTheme] = useState("pentagon");
  const [showConnectionInfo, setShowConnectionInfo] = useState(true);
  const [showLiveView, setShowLiveView] = useState(true);
  const [showAlertsPanel, setShowAlertsPanel] = useState(true);
  const [liveViewWidth, setLiveViewWidth] = useState(66);
  const [appVersion] = useState("1.2.0");

  // Collapsible
  const [showHeader, setShowHeader] = useState(true);
  const [showConnectionSection, setShowConnectionSection] = useState(true);
  const [showLiveViewSection, setShowLiveViewSection] = useState(true);
  const [showAlertsSection, setShowAlertsSection] = useState(true);
  const [showSettingsSection, setShowSettingsSection] = useState(false);

  const socketRef = useRef(null);
  const audioRef = useRef(null);
  const alertsEndRef = useRef(null);

  useEffect(() => {
    socketRef.current = io();

    socketRef.current.on("connect", () => {
      setIsConnected(true);
      socketRef.current.emit("register", "viewer");
      socketRef.current.emit("request-server-info");
      socketRef.current.emit("request-client-list");
    });

    socketRef.current.on("disconnect", () => setIsConnected(false));
    socketRef.current.on("server-info", setServerInfo);
    socketRef.current.on("client-list-updated", list => setClientList(list));
    socketRef.current.on("client-list", list => setClientList(list));

    // Update cameras from client list
    socketRef.current.on("client-list-updated", list => {
      const camMap = {};
      list.forEach(c => {
        if (c.type === "camera") {
          camMap[c.id] = cameras[c.id] || { name: c.name || c.ip, lastFrame: null, alerts: [] };
        }
      });
      setCameras(prev => {
        const merged = { ...prev };
        Object.assign(merged, camMap);
        return merged;
      });
    });

    // Motion alert
    socketRef.current.on("motion-alert", data => {
      const camId = data.cameraId;
      const alert = { id: Date.now() + Math.random(), ...data, camName: data.cameraName };
      setCameras(prev => ({
        ...prev,
        [camId]: {
          ...(prev[camId] || { name: data.cameraName || camId, alerts: [] }),
          lastFrame: alert,
          alerts: [alert, ...(prev[camId]?.alerts || [])].slice(0, 200)
        }
      }));
      if (soundEnabled && audioRef.current) audioRef.current.play().catch(() => {});
      // if (autoScroll) alertsEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });

    // History
    socketRef.current.on("history", hist => {
      hist.forEach(h => {
        const camId = h.cameraId;
        setCameras(prev => ({
          ...prev,
          [camId]: {
            ...(prev[camId] || { name: camId, alerts: [] }),
            alerts: [...(prev[camId]?.alerts || []), { ...h, id: Date.now() + Math.random() }].slice(-200)
          }
        }));
      });
    });

    // WiFi
    const updateWiFi = () => {
      if (navigator.connection?.effectiveType) {
        const map = { "4g": 95, "3g": 70, "2g": 40, "slow-2g": 20 };
        setWifiSignal(map[navigator.connection.effectiveType] || 80);
      } else {
        const base = 85 + (Math.random() - 0.5) * 10;
        setWifiSignal(Math.max(50, Math.min(100, base)));
      }
    };
    updateWiFi();
    const iv = setInterval(updateWiFi, 5000);

    audioRef.current = new Audio("data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZURE");

    return () => {
      clearInterval(iv);
      socketRef.current?.disconnect();
    };
  }, [soundEnabled, autoScroll]);

  // Load history
  useEffect(() => {
    if (!socketRef.current) return;
    const timer = setTimeout(() => {
      Object.keys(cameras).forEach(id => socketRef.current.emit("request-history", id));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cameras]);

  const formatTime = d => new Date(d).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const getTimeSince = d => {
    if (!d) return "Never";
    const diff = Math.floor((Date.now() - new Date(d)) / 1000);
    return diff < 60 ? `${diff}s` : diff < 3600 ? `${Math.floor(diff / 60)}m` : `${Math.floor(diff / 3600)}h`;
  };

  // Theme
  const handleTheme = t => { setCurrentTheme(t); document.body.className = t ? `theme-${t}` : ""; };
  useEffect(() => { const s = localStorage.getItem("theme") || "pentagon"; setCurrentTheme(s); handleTheme(s); }, []);
  useEffect(() => localStorage.setItem("theme", currentTheme), [currentTheme]);

  const camIds = Object.keys(cameras);
  const visibleCams = Object.values(cameras).filter(c => c.lastFrame && c.lastFrame.imageUrl);
  const gridCols = visibleCams.length <= 1 ? 1 : visibleCams.length <= 4 ? 2 : visibleCams.length <= 9 ? 3 : 4;

  return (
    <div className="app-container">
      {/* Header */}
      {showHeader ? (
        <header className="header">
          <h1>Garage Surveillance Viewer</h1>
          <div className="status-bar">
            <span className={`status-indicator ${isConnected ? "active" : ""}`}></span>
            <span>{isConnected ? "Connected" : "Disconnected"}</span>
            <button onClick={() => setShowHeader(false)} className="collapse-btn">Collapse</button>
          </div>
        </header>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowHeader(true)} className="expand-btn">
            Garage Viewer
          </button>
        </div>
      )}

      {/* Connection Info */}
      {showConnectionInfo && (showServerInfo || showWiFiSignal || showClientList) && (
        <>
          {showConnectionSection ? (
            <div className="collapsible-panel">
              <div className="container-toggle" onClick={() => setShowConnectionSection(false)}>
                <h3>Connection Info</h3>
                <div><span className="collapse-icon">Collapse</span></div>
              </div>
              <div className="collapsible-content">
                <div className="info-panel">
                  {showServerInfo && serverInfo && (
                    <div className="info-section">
                      <h4>Server & Client</h4>
                      <div><strong>Server:</strong> {serverInfo.serverAddress}</div>
                      <div><strong>Client:</strong> {window.location.href}</div>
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
                          clientList.map(c => <div key={c.id} className="client-item">{c.type} – {c.name || c.ip}</div>)
                        }
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="collapsed-section">
              <button onClick={() => setShowConnectionSection(true)} className="expand-btn">Connection Info</button>
            </div>
          )}
        </>
      )}

      {/* Live Grid */}
      {showLiveViewSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowLiveViewSection(false)}>
            <h2>Live Cameras ({visibleCams.length})</h2>
            <div><span className="collapse-icon">Collapse</span></div>
          </div>
          <div className="collapsible-content">
          {showLiveView && camIds.length > 0 && (
  <div className="live-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${gridCols}, 1fr)`, gap: "12px" }}>
    {camIds
      .map(id => cameras[id])
      .filter(cam => cam.lastFrame && cam.lastFrame.imageUrl) // ✅ show only cameras with feed
      .map(cam => {
        const frame = cam.lastFrame;
        return (
          <div key={cam.name} className="cam-tile">
            <div className="cam-header">
              <strong>{cam.name}</strong>
              <span>{frame ? getTimeSince(frame.timestamp) : "—"}</span>
            </div>
            <img src={frame.imageUrl} alt="live" className="cam-img" style={{ width: "100%", height: "auto" }} />
            {!frame.isFrame && <div className="motion-badge">MOTION</div>}
          </div>
        );
      })}
  </div>
)}

          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowLiveViewSection(true)} className="expand-btn">Live Cameras ({camIds.length})</button>
        </div>
      )}

      {/* Alerts */}
      {showAlertsSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowAlertsSection(false)}>
            <h2>Motion Alerts</h2>
            <div><span className="collapse-icon">Collapse</span></div>
          </div>
          <div className="collapsible-content">
            {showAlertsPanel && (
              <div className="alerts-panel">
                <div className="alerts-list" style={{ maxHeight: "600px", overflowY: "auto" }}>
                  {camIds.flatMap(id => cameras[id].alerts.map(a => ({ ...a, camId: id })))
                    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                    .map(a => (
                      <div key={a.id} className="alert-item">
                        <img src={a.imageUrl} alt="thumb" className="alert-thumbnail" />
                        <div className="alert-info">
                          <div><strong>{cameras[a.camId].name}</strong> {formatTime(a.timestamp)}</div>
                          {a.score && <div>Score: {a.score}</div>}
                        </div>
                      </div>
                    ))}
                  <div ref={alertsEndRef} />
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowAlertsSection(true)} className="expand-btn">Motion Alerts</button>
        </div>
      )}

      {/* Settings */}
      {showSettingsSection ? (
        <div className="collapsible-panel">
          <div className="container-toggle" onClick={() => setShowSettingsSection(false)}>
            <h3>Settings</h3>
            <div><span className="collapse-icon">Collapse</span></div>
          </div>
          <div className="collapsible-content">
            <div className="settings-container">
              <div className="settings-section">
                <div className="settings-section-title">Theme</div>
                <div className="theme-buttons">
                  {["", "hackers", "pentagon", "cyberpunk", "kali"].map(t => (
                    <button key={t} className={`theme-btn ${currentTheme === t ? "active" : ""}`} onClick={() => handleTheme(t)}>
                      {t || "Default"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-section">
                <div className="settings-section-title">Show/Hide</div>
                <div className="toggle-group">
                  <div className="toggle-item"><input type="checkbox" checked={showConnectionInfo} onChange={e => setShowConnectionInfo(e.target.checked)} id="s1"/><label htmlFor="s1">Connection</label></div>
                  <div className="toggle-item"><input type="checkbox" checked={showLiveView} onChange={e => setShowLiveView(e.target.checked)} id="s2"/><label htmlFor="s2">Live View</label></div>
                  <div className="toggle-item"><input type="checkbox" checked={showAlertsPanel} onChange={e => setShowAlertsPanel(e.target.checked)} id="s3"/><label htmlFor="s3">Alerts</label></div>
                </div>
              </div>
              <div className="settings-section">
                <div className="settings-section-title">Live View Width</div>
                <div className="width-control">
                  <input type="range" min="40" max="80" value={liveViewWidth} onChange={e => setLiveViewWidth(e.target.value)} />
                  <div className="width-display">{liveViewWidth}%</div>
                </div>
              </div>
              <div className="settings-section">
                <div className="settings-section-title">Sound & Display</div>
                <div className="toggle-item"><input type="checkbox" checked={soundEnabled} onChange={e => setSoundEnabled(e.target.checked)} id="snd"/><label htmlFor="snd">Alert Sound</label></div>
                <div className="toggle-item"><input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} id="asc"/><label htmlFor="asc">Auto-scroll</label></div>
              </div>
              <div className="version-display"><span className="version-label">App Version:</span> {appVersion}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="collapsed-section">
          <button onClick={() => setShowSettingsSection(true)} className="expand-btn">Settings</button>
        </div>
      )}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<ViewerApp />);