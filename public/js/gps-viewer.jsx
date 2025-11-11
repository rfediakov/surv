/*
GpsViewer.jsx
React component for viewing live GPS positions (Mapbox + Socket.IO).

Usage notes:
- Add Mapbox GL JS and CSS in your HTML (replace YOUR_MAPBOX_TOKEN):
  <link href='https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.css' rel='stylesheet' />
  <script src='https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl.js'></script>
- Include Socket.IO client (your server already serves /socket.io/socket.io.js):
  <script src="/socket.io/socket.io.js"></script>
- Mount this component into your existing viewer HTML (e.g. a new /gps-viewer route)
- Update MAPBOX_TOKEN below.
*/

const { useEffect, useRef, useState } = React;

const MAPBOX_TOKEN = 'YOUR_MAPBOX_TOKEN_HERE'; // <-- put your token here or inject via env

export default function GpsViewerApp() {
  const mapRef = useRef(null);
  const mapContainerRef = useRef(null);
  const socketRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [devices, setDevices] = useState({}); // socketId => { lat, lon, timestamp, ip }
  const markersRef = useRef({}); // socketId => marker
  const [followDevice, setFollowDevice] = useState(null);
  const [clusterMarkers, setClusterMarkers] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [filterText, setFilterText] = useState('');

  // load map and initialize
  useEffect(() => {
    if (!window.mapboxgl) {
      console.error('Mapbox GL JS not loaded. Add <script src="https://api.mapbox.com/mapbox-gl-js/v2.x.x/mapbox-gl.js"></script>');
      return;
    }

    mapboxgl.accessToken = MAPBOX_TOKEN;

    mapRef.current = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [0, 0],
      zoom: 2,
    });

    mapRef.current.addControl(new mapboxgl.NavigationControl({ showCompass: true }));

    mapRef.current.on('load', () => {
      setMapReady(true);
    });

    return () => {
      if (mapRef.current) mapRef.current.remove();
    };
  }, []);

  // initialize socket
  useEffect(() => {
    socketRef.current = io();

    socketRef.current.on('connect', () => {
      setIsConnected(true);
      socketRef.current.emit('register', 'viewer');
      socketRef.current.emit('request-gps-data');
    });

    socketRef.current.on('disconnect', () => {
      setIsConnected(false);
    });

    // Receive gps-data as an object: { socketId: { lat, lon, timestamp, ip } }
    socketRef.current.on('gps-data', (gpsData) => {
      // Normalize timestamps to Date
      const normalized = {};
      Object.entries(gpsData || {}).forEach(([id, v]) => {
        normalized[id] = {
          lat: v.lat,
          lon: v.lon,
          timestamp: v.timestamp ? new Date(v.timestamp) : new Date(),
          ip: v.ip || v.ipAddress || 'unknown'
        };
      });
      setDevices(normalized);
    });

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, []);

  // update markers whenever devices change
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;

    // Add or update markers
    Object.entries(devices).forEach(([id, dev]) => {
      // filter by text
      if (filterText && !id.includes(filterText) && !String(dev.ip).includes(filterText)) return;

      if (!markersRef.current[id]) {
        // create marker
        const el = document.createElement('div');
        el.className = 'gps-marker';
        el.style.width = '18px';
        el.style.height = '18px';
        el.style.borderRadius = '50%';
        el.style.background = '#0077ff';
        el.style.boxShadow = '0 0 6px rgba(0,0,0,0.4)';
        el.style.cursor = 'pointer';

        const marker = new mapboxgl.Marker(el)
          .setLngLat([dev.lon, dev.lat])
          .setPopup(new mapboxgl.Popup({ offset: 8 }).setHTML(popupHtml(id, dev)))
          .addTo(mapRef.current);

        el.addEventListener('click', () => {
          setFollowDevice(id);
        });

        markersRef.current[id] = marker;
      } else {
        markersRef.current[id].setLngLat([dev.lon, dev.lat]);
        // update popup content
        const popup = markersRef.current[id].getPopup();
        if (popup) popup.setHTML(popupHtml(id, dev));
      }
    });

    // Remove markers that are no longer in devices
    Object.keys(markersRef.current).forEach((id) => {
      if (!devices[id]) {
        try {
          markersRef.current[id].remove();
        } catch (e) { /* ignore */ }
        delete markersRef.current[id];
      }
    });

    // Follow selected device
    if (followDevice && devices[followDevice]) {
      const d = devices[followDevice];
      mapRef.current.flyTo({ center: [d.lon, d.lat], zoom: 15, essential: true });
    }
  }, [devices, mapReady, filterText, followDevice]);

  const popupHtml = (id, dev) => {
    const time = dev.timestamp instanceof Date ? dev.timestamp.toLocaleString() : String(dev.timestamp);
    return `
      <div style="font-family:system-ui,Segoe UI,Roboto,Arial; font-size:13px">
        <div><strong>ID:</strong> ${escapeHtml(id.slice(0, 8))}</div>
        <div><strong>IP:</strong> ${escapeHtml(dev.ip)}</div>
        <div><strong>Lat:</strong> ${dev.lat.toFixed(6)}</div>
        <div><strong>Lon:</strong> ${dev.lon.toFixed(6)}</div>
        <div><strong>At:</strong> ${escapeHtml(time)}</div>
      </div>
    `;
  };

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[m]));

  const centerOnAll = () => {
    const coords = Object.values(devices).map(d => [d.lon, d.lat]);
    if (!coords.length) return;
    const bounds = coords.reduce((b, c) => {
      if (!b) return [c[0], c[1], c[0], c[1]];
      return [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])];
    }, null);
    if (bounds) {
      mapRef.current.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: 80 });
    }
  };

  const downloadCsv = () => {
    const rows = [['id','ip','lat','lon','timestamp']];
    Object.entries(devices).forEach(([id, d]) => rows.push([id, d.ip, d.lat, d.lon, d.timestamp instanceof Date ? d.timestamp.toISOString() : d.timestamp]));
    const csv = rows.map(r => r.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `gps-data-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const handleFollow = (id) => {
    if (followDevice === id) setFollowDevice(null);
    else setFollowDevice(id);
  };

  const clearDevices = () => {
    setDevices({});
  };

  return (
    <div className="gps-viewer-root" style={{ height: '100vh', display: 'flex', overflow: 'hidden' }}>
      {showSidebar && (
        <aside style={{ width: 320, borderRight: '1px solid #ddd', padding: 12, boxSizing: 'border-box', background: '#fafafa' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>GPS Viewer</h3>
            <div style={{ fontSize: 12 }}>{isConnected ? '● Live' : '○ Offline'}</div>
          </div>

          <div style={{ marginBottom: 8 }}>
            <input placeholder="filter by id or ip" value={filterText} onChange={e => setFilterText(e.target.value)} style={{ width: '100%', padding: 6 }} />
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button onClick={centerOnAll}>Center All</button>
            <button onClick={() => setFollowDevice(null)}>Unfollow</button>
            <button onClick={downloadCsv}>Export CSV</button>
          </div>

          <div style={{ marginBottom: 8 }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={clusterMarkers} onChange={e => setClusterMarkers(e.target.checked)} />
              Cluster Markers (future)
            </label>
          </div>

          <div style={{ marginTop: 8 }}>
            <strong>Devices ({Object.keys(devices).length})</strong>
            <div style={{ marginTop: 8, maxHeight: '60vh', overflow: 'auto' }}>
              {Object.keys(devices).length === 0 ? (
                <div style={{ color: '#666' }}>No devices yet</div>
              ) : (
                Object.entries(devices).map(([id, d]) => (
                  <div key={id} style={{ padding: 8, borderBottom: '1px solid #eee', display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{id.slice(0, 8)}</div>
                      <div style={{ fontSize: 12, color: '#555' }}>{d.ip} • {d.timestamp instanceof Date ? d.timestamp.toLocaleTimeString() : ''}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <button onClick={() => handleFollow(id)} style={{ padding: '6px 8px' }}>{followDevice === id ? 'Following' : 'Follow'}</button>
                      <button onClick={() => { if (markersRef.current[id]) markersRef.current[id].togglePopup(); }} style={{ padding: '6px 8px' }}>Popup</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <button onClick={() => setShowSidebar(false)}>Hide Sidebar</button>
            <button onClick={clearDevices}>Clear</button>
          </div>

        </aside>
      )}

      <main style={{ flex: 1, position: 'relative' }}>
        <div ref={mapContainerRef} style={{ position: 'absolute', inset: 0 }} />
        {!showSidebar && (
          <button onClick={() => setShowSidebar(true)} style={{ position: 'absolute', top: 12, left: 12, zIndex: 10 }}>☰</button>
        )}
      </main>
    </div>
  );
}
