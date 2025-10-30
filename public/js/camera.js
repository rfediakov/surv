/**
 * Camera Component - React-based motion detection camera
 */

const { useState, useEffect, useRef } = React;

function CameraApp() {
  const [isActive, setIsActive] = useState(false);
  const [status, setStatus] = useState("Not started");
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

  // Store custom client names
  const [clientNames, setClientNames] = useState({});
  const [editingClientId, setEditingClientId] = useState(null);
  const [editNameValue, setEditNameValue] = useState("");

  // New feature states
  const [currentTheme, setCurrentTheme] = useState("kali");
  const [showConnectionInfo, setShowConnectionInfo] = useState(true);
  const [showVideoContainer, setShowVideoContainer] = useState(true);
  const [showSettingsContainer, setShowSettingsContainer] = useState(true);
  const [liveViewWidth, setLiveViewWidth] = useState(100);
  const [appVersion] = useState("1.1.0");

  // Collapsible section states
  const [showHeader, setShowHeader] = useState(true);
  const [showConnectionSection, setShowConnectionSection] = useState(true);
  const [showLiveViewSection, setShowLiveViewSection] = useState(true);
  const [showMotionAlertsSection, setShowMotionAlertsSection] = useState(true);
  const [showSettingsSection, setShowSettingsSection] = useState(true);

  // Latest activity timestamps
  const [lastActivity, setLastActivity] = useState({
    connection: new Date(),
    liveView: new Date(),
    motion: null,
    settings: new Date(),
  });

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

    socketRef.current.on("connect", () => {
      console.log("Connected to server");
      console.log(socketRef.current);
      socketRef.current.emit("register", "camera");
      setStatus("Connected to server");

      // Request server info
      socketRef.current.emit("request-server-info");
      socketRef.current.emit("request-client-list");
    });

    socketRef.current.on("disconnect", () => {
      console.log("Disconnected from server");
      setStatus("Disconnected from server");
    });

    // Handle server info response
    socketRef.current.on("server-info", (info) => {
      setServerInfo(info);
    });

    // Handle client list updates
    socketRef.current.on("client-list-updated", (clients) => {
      console.log("Client list updated:", clients);
      setClientList(clients);
    });

    socketRef.current.on("client-list", (clients) => {
      setClientList(clients);
    });

    // Simulate WiFi signal strength (browsers don't provide direct access to this)
    const updateWiFiSignal = () => {
      // Simulate based on connection quality or network info
      if (navigator.connection) {
        const connection = navigator.connection;
        // Map effectiveType to signal strength
        const strengthMap = {
          "4g": 95,
          "3g": 70,
          "2g": 40,
          "slow-2g": 20,
        };
        setWifiSignal(strengthMap[connection.effectiveType] || 80);
      } else if (navigator.mozConnection) {
        // Firefox fallback
        const connection = navigator.mozConnection;
        const strengthMap = {
          "4g": 95,
          "3g": 70,
          "2g": 40,
          "slow-2g": 20,
        };
        setWifiSignal(strengthMap[connection.effectiveType] || 80);
      } else if (navigator.webkitConnection) {
        // Webkit fallback
        const connection = navigator.webkitConnection;
        const strengthMap = {
          "4g": 95,
          "3g": 70,
          "2g": 40,
          "slow-2g": 20,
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
    audioRef.current = new Audio(
      "data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZURE"
    );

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
      setStatus("Starting camera...");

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
          console.log("Motion detected:", motionData);

          setMotionCount((prev) => prev + 1);
          setStatus(`Motion detected! Score: ${motionData.score}`);

          // Update last activity
          setLastActivity((prev) => ({
            ...prev,
            motion: new Date(),
          }));

          // Play alert sound
          if (soundEnabled && audioRef.current) {
            audioRef.current
              .play()
              .catch((e) => console.log("Audio play failed:", e));
          }

          // Capture snapshot with bounding box
          const snapshot = engineRef.current.captureSnapshot(
            motionData.boundingBox
          );

          // Send to server
          if (socketRef.current && socketRef.current.connected) {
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
      setStatus("Camera active - monitoring for motion");
    } catch (error) {
      console.error("Failed to start camera:", error);
      setStatus(`Error: ${error.message}`);
      alert(
        "Failed to access camera. Please ensure camera permissions are granted."
      );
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
    const newSensitivity = { ...sensitivity, [type]: Number(value) };
    setSensitivity(newSensitivity);

    if (engineRef.current) {
      engineRef.current.setSensitivity(
        newSensitivity.pixel,
        newSensitivity.score
      );
    }
  };

  const getClientAddress = () => {
    if (!socketRef.current) return "Unknown";
    return (
      socketRef.current.io.engine.transport.socket?.localAddress ||
      window.location.href
    );
  };

  // Theme switching handler
  const handleThemeChange = (theme) => {
    setCurrentTheme(theme);
    document.body.className = theme ? `theme-${theme}` : "";
  };

  // Load saved theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") || "";
    setCurrentTheme(savedTheme);
    handleThemeChange(savedTheme);
  }, []);

  // Save theme to localStorage
  useEffect(() => {
    localStorage.setItem("theme", currentTheme);
  }, [currentTheme]);

  // Load client names from localStorage on mount
  useEffect(() => {
    const savedNames = localStorage.getItem("clientNames");
    if (savedNames) {
      try {
        setClientNames(JSON.parse(savedNames));
      } catch (e) {
        console.error("Failed to parse client names:", e);
      }
    }
  }, []);

  // Save client names to localStorage when they change
  useEffect(() => {
    localStorage.setItem("clientNames", JSON.stringify(clientNames));
  }, [clientNames]);

  // Handler functions for renaming clients
  const startEditing = (clientId, currentName) => {
    setEditingClientId(clientId);
    setEditNameValue(currentName || "");
  };

  const cancelEditing = () => {
    setEditingClientId(null);
    setEditNameValue("");
  };

  const saveClientName = (clientId) => {
    if (editNameValue.trim()) {
      setClientNames((prev) => ({
        ...prev,
        [clientId]: editNameValue.trim(),
      }));
    } else {
      // Remove name if empty
      setClientNames((prev) => {
        const newNames = { ...prev };
        delete newNames[clientId];
        return newNames;
      });
    }
    setEditingClientId(null);
    setEditNameValue("");
  };

  const getClientDisplayName = (client) => {
    const customName = clientNames[client.id];
    if (customName) return customName;
    // return `${client.type || "unknown"}-${client.id.slice(0, 8)}`;
    // return `${client.ip.slice(0, 8)}`;
    return `${client.ip}`;
  };

  // Format time helper
  const formatTime = (date) => {
    if (!date) return "Never";
    return new Date(date).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  // Calculate time since activity
  const getTimeSince = (date) => {
    if (!date) return "Never";
    const now = new Date();
    const diff = Math.floor((now - new Date(date)) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  return (
    <div className="app-container">
      {/* Collapsible Header Section */}
      {showHeader ? (
        <header className="header">
          <h1>📹 Surveillance Camera</h1>
          <div className="status-bar">
            <span
              className={`status-indicator ${isActive ? "active" : ""}`}
            ></span>
            <span>{status}</span>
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
            📹 Surveillance Camera{" "}
            <span className="activity-time">
              {getTimeSince(lastActivity.connection)}
            </span>
          </button>
        </div>
      )}

      {/* Camera Control Button - Always Visible */}
      <div className="controls">
        <div className="button-group">
          {!isActive ? (
            <button onClick={startCamera} className="btn btn-primary">
              ▶️ Start Camera
            </button>
          ) : (
            <button onClick={stopCamera} className="btn btn-danger">
              ⏹️ Stop Camera
            </button>
          )}
        </div>
      </div>

      {/* Connection Info Section */}
      {showConnectionInfo &&
        (showServerInfo || showWiFiSignal || showClientList) && (
          <>
            {showConnectionSection ? (
              <div className="collapsible-panel">
                <div
                  className="container-toggle"
                  onClick={() => setShowConnectionSection(false)}
                >
                  <h3>🔗 Connection Info</h3>
                  <div>
                    <span className="activity-badge">
                      {getTimeSince(lastActivity.connection)}
                    </span>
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
                            <div
                              className="signal-fill"
                              style={{ width: `${wifiSignal}%` }}
                            ></div>
                          </div>
                        </div>
                      </div>
                    )}

                    {showClientList && (
                      <div className="info-section">
                        <h4>👥 Connected Clients ({clientList.length})</h4>
                        <div className="client-list">
                          {clientList.length === 0 ? (
                            <div className="no-clients">
                              No other clients connected
                            </div>
                          ) : (
                            clientList.map((client) => (
                              <div key={client.id} className="client-item">
                                {editingClientId === client.id ? (
                                  <div className="client-edit-form">
                                    <input
                                      type="text"
                                      value={editNameValue}
                                      onChange={(e) =>
                                        setEditNameValue(e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter")
                                          saveClientName(client.id);
                                        if (e.key === "Escape") cancelEditing();
                                      }}
                                      className="client-name-input"
                                      placeholder="Enter custom name"
                                      autoFocus
                                    />
                                    <div className="client-edit-buttons">
                                      <button
                                        onClick={() =>
                                          saveClientName(client.id)
                                        }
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
                                      <span className="client-type">
                                        {client.type || "unknown"}
                                      </span>
                                      <span className="client-id">
                                        {getClientDisplayName(client)}
                                      </span>
                                    </div>
                                    <button
                                      onClick={() =>
                                        startEditing(
                                          client.id,
                                          clientNames[client.id]
                                        )
                                      }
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
                <button
                  onClick={() => setShowConnectionSection(true)}
                  className="expand-btn"
                >
                  🔗 Connection Info{" "}
                  <span className="activity-time">
                    {getTimeSince(lastActivity.connection)}
                  </span>
                </button>
              </div>
            )}
          </>
        )}

      {/* Live View Section */}
      <div className="main-content">
        {showLiveViewSection ? (
          <div className="collapsible-panel">
            <div
              className="container-toggle"
              onClick={() => setShowLiveViewSection(false)}
            >
              <h3>📹 Live View</h3>
              <div>
                <span className="activity-badge">
                  {getTimeSince(lastActivity.liveView)}
                </span>
                {lastActivity.motion && (
                  <span
                    className="activity-badge"
                    style={{ background: "var(--danger-color)" }}
                  >
                    🚨 Motion {getTimeSince(lastActivity.motion)}
                  </span>
                )}
                <span className="collapse-icon">▼</span>
              </div>
            </div>
            <div className="collapsible-content">
              {showVideoContainer && (
                <div
                  className="video-container"
                  style={{ width: `${liveViewWidth}%`, margin: "0 auto" }}
                >
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ display: "none" }}
                  ></video>

                  <div className="canvas-wrapper">
                    <canvas
                      ref={captureCanvasRef}
                      width="640"
                      height="480"
                      className="main-canvas"
                    ></canvas>
                    <canvas
                      ref={motionCanvasRef}
                      width="640"
                      height="480"
                      className="overlay-canvas"
                    ></canvas>
                    <canvas
                      ref={diffCanvasRef}
                      width="640"
                      height="480"
                      style={{ display: "none" }}
                    ></canvas>
                  </div>

                  <div className="motion-counter">
                    Motion Events: <strong>{motionCount}</strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="collapsed-section">
            <button
              onClick={() => setShowLiveViewSection(true)}
              className="expand-btn"
            >
              📹 Live View{" "}
              <span className="activity-time">
                {getTimeSince(lastActivity.liveView)}
              </span>
              {lastActivity.motion &&
                ` | 🚨 Motion ${getTimeSince(lastActivity.motion)}`}
            </button>
          </div>
        )}

        {/* Motion Alerts Section */}
        {showMotionAlertsSection ? (
          <div className="collapsible-panel">
            <div
              className="container-toggle"
              onClick={() => setShowMotionAlertsSection(false)}
            >
              <h3>🚨 Motion Alerts</h3>
              <div>
                <span className="activity-badge">
                  {lastActivity.motion
                    ? getTimeSince(lastActivity.motion)
                    : "None yet"}
                </span>
                <span className="collapse-icon">▼</span>
              </div>
            </div>
            <div className="collapsible-content">
              <div className="motion-alerts-info">
                <p>
                  <strong>Total Events:</strong> {motionCount}
                </p>
                <p>
                  <strong>Last Motion:</strong>{" "}
                  {lastActivity.motion
                    ? formatTime(lastActivity.motion)
                    : "No motion detected yet"}
                </p>
                <p>
                  <strong>Status:</strong>{" "}
                  {isActive ? "🟢 Active" : "🔴 Inactive"}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="collapsed-section">
            <button
              onClick={() => setShowMotionAlertsSection(true)}
              className="expand-btn"
            >
              🚨 Motion Alerts{" "}
              <span className="activity-time">
                {lastActivity.motion
                  ? getTimeSince(lastActivity.motion)
                  : "None"}
              </span>
            </button>
          </div>
        )}

        {/* Settings Section */}
        {showSettingsSection ? (
          <div className="collapsible-panel">
            <div
              className="container-toggle"
              onClick={() => setShowSettingsSection(false)}
            >
              <h3>⚙️ Settings</h3>
              <div>
                <span className="activity-badge">
                  {getTimeSince(lastActivity.settings)}
                </span>
                <span className="collapse-icon">▼</span>
              </div>
            </div>
            <div className="collapsible-content">
              {showSettingsContainer && (
                <div className="settings">
                  <div className="settings-container">
                    {/* Theme Selector */}
                    <div className="settings-section">
                      <div className="settings-section-title">🎨 Theme</div>
                      <div className="theme-buttons">
                        <button
                          className={`theme-btn ${
                            currentTheme === "" ? "active" : ""
                          }`}
                          onClick={() => handleThemeChange("")}
                        >
                          Default
                        </button>
                        <button
                          className={`theme-btn ${
                            currentTheme === "hackers" ? "active" : ""
                          }`}
                          onClick={() => handleThemeChange("hackers")}
                        >
                          Hackers
                        </button>
                        <button
                          className={`theme-btn ${
                            currentTheme === "pentagon" ? "active" : ""
                          }`}
                          onClick={() => handleThemeChange("pentagon")}
                        >
                          Pentagon
                        </button>
                        <button
                          className={`theme-btn ${
                            currentTheme === "cyberpunk" ? "active" : ""
                          }`}
                          onClick={() => handleThemeChange("cyberpunk")}
                        >
                          Cyberpunk
                        </button>
                        <button
                          className={`theme-btn ${
                            currentTheme === "kali" ? "active" : ""
                          }`}
                          onClick={() => handleThemeChange("kali")}
                        >
                          Kali Linux
                        </button>
                      </div>
                    </div>

                    {/* Container Visibility Controls */}
                    <div className="settings-section">
                      <div className="settings-section-title">
                        👁️ Show/Hide Containers
                      </div>
                      <div className="toggle-group">
                        <div className="toggle-item">
                          <input
                            type="checkbox"
                            id="showConnection"
                            checked={showConnectionInfo}
                            onChange={(e) =>
                              setShowConnectionInfo(e.target.checked)
                            }
                          />
                          <label htmlFor="showConnection">
                            Connection Info Panel
                          </label>
                        </div>
                        <div className="toggle-item">
                          <input
                            type="checkbox"
                            id="showVideo"
                            checked={showVideoContainer}
                            onChange={(e) =>
                              setShowVideoContainer(e.target.checked)
                            }
                          />
                          <label htmlFor="showVideo">Video Container</label>
                        </div>
                        <div className="toggle-item">
                          <input
                            type="checkbox"
                            id="showSettings"
                            checked={showSettingsContainer}
                            onChange={(e) =>
                              setShowSettingsContainer(e.target.checked)
                            }
                          />
                          <label htmlFor="showSettings">
                            Settings Container
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Live View Width Control */}
                    <div className="settings-section">
                      <div className="settings-section-title">
                        📐 Video Width
                      </div>
                      <div className="width-control">
                        <input
                          type="range"
                          min="50"
                          max="100"
                          value={liveViewWidth}
                          onChange={(e) => setLiveViewWidth(e.target.value)}
                        />
                        <div className="width-display">{liveViewWidth}%</div>
                      </div>
                    </div>

                    {/* Motion Detection Settings */}
                    <div className="settings-section">
                      <div className="settings-section-title">
                        🎯 Motion Detection
                      </div>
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
                      <div className="setting-item">
                        <label>
                          Pixel Sensitivity: {sensitivity.pixel}
                          <input
                            type="range"
                            min="10"
                            max="100"
                            value={sensitivity.pixel}
                            onChange={(e) =>
                              updateSensitivity("pixel", e.target.value)
                            }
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
                            onChange={(e) =>
                              updateSensitivity("score", e.target.value)
                            }
                            disabled={!isActive}
                          />
                        </label>
                        <small>Lower = triggers on smaller movements</small>
                      </div>
                    </div>

                    {/* Display Options */}
                    <div className="settings-section">
                      <div className="settings-section-title">
                        📊 Info Display
                      </div>
                      <div className="toggle-group">
                        <div className="toggle-item">
                          <input
                            type="checkbox"
                            id="showServer"
                            checked={showServerInfo}
                            onChange={(e) =>
                              setShowServerInfo(e.target.checked)
                            }
                          />
                          <label htmlFor="showServer">
                            Server/Client Address
                          </label>
                        </div>
                        <div className="toggle-item">
                          <input
                            type="checkbox"
                            id="showWiFi"
                            checked={showWiFiSignal}
                            onChange={(e) =>
                              setShowWiFiSignal(e.target.checked)
                            }
                          />
                          <label htmlFor="showWiFi">WiFi Signal</label>
                        </div>
                        <div className="toggle-item">
                          <input
                            type="checkbox"
                            id="showClients"
                            checked={showClientList}
                            onChange={(e) =>
                              setShowClientList(e.target.checked)
                            }
                          />
                          <label htmlFor="showClients">Connected Clients</label>
                        </div>
                      </div>
                    </div>

                    {/* App Version */}
                    <div className="version-display">
                      <span className="version-label">App Version:</span>{" "}
                      {appVersion}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="collapsed-section">
            <button
              onClick={() => setShowSettingsSection(true)}
              className="expand-btn"
            >
              ⚙️ Settings{" "}
              <span className="activity-time">
                {getTimeSince(lastActivity.settings)}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Mount React app
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<CameraApp />);
