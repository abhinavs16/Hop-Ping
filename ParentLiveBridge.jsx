import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

/**
 * Connects the Parent Dashboard to the live backend over Socket.io.
 *
 * Matches the contract already implemented in hop-ping-backend/server.js:
 *  - emits `join:bus` with { busId, role: 'PARENT' }
 *  - listens for `bus:location` (broadcast from the staff app's `location:update`)
 *  - listens for `geofence:alert` (server-side Haversine check against STOP-101)
 *
 * Usage:
 *   <ParentLiveBridge busId="BUS-12" onLocationUpdate={setBusPosition} onGeofenceAlert={showAlert} />
 *
 * If you don't pass callbacks, it manages its own state and renders a
 * small status panel — useful for the "verify live telemetry" step
 * before the real map is wired up to consume this data.
 */
export default function ParentLiveBridge({
  busId = 'BUS-12',
  serverUrl = 'http://localhost:4000',
  authToken = '',
  onLocationUpdate,
  onGeofenceAlert,
  onAttendanceUpdate,
  showDebugPanel = true,
}) {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [lastLocation, setLastLocation] = useState(null);
  const [lastAlert, setLastAlert] = useState(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && !serverUrl.includes(window.location.hostname) && serverUrl.includes('localhost')) {
      return undefined;
    }

    const socket = io(serverUrl, {
      transports: ['websocket'],
      auth: authToken ? { token: authToken } : undefined,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join:bus', { busId, role: 'PARENT' });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('bus:location', (data) => {
      if (data.busId && data.busId !== busId) return;
      setLastLocation(data);
      onLocationUpdate?.(data);
    });

    socket.on('geofence:alert', (data) => {
      if (data.busId && data.busId !== busId) return;
      setLastAlert(data);
      onGeofenceAlert?.(data);
    });

    socket.on('attendance:update', (data) => {
      if (data.busId && data.busId !== busId) return;
      onAttendanceUpdate?.(data);
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken, busId, serverUrl]);

  if (!showDebugPanel) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 12,
        left: 12,
        zIndex: 50,
        background: '#0F172A',
        color: '#F8FAFC',
        border: '1px solid #1E293B',
        borderRadius: 12,
        padding: '10px 14px',
        fontSize: 12,
        fontFamily: 'monospace',
        maxWidth: 260,
      }}
    >
      <div style={{ color: connected ? '#10B981' : '#EF4444', fontWeight: 700 }}>
        {connected ? '● connected' : '○ disconnected'} — {busId}
      </div>
      {lastLocation && (
        <div style={{ marginTop: 4 }}>
          lat {lastLocation.lat?.toFixed(5)}, lng {lastLocation.lng?.toFixed(5)}
          {lastLocation.speed != null && <> · {Math.round(lastLocation.speed)} km/h</>}
        </div>
      )}
      {lastAlert && (
        <div style={{ marginTop: 4, color: '#F59E0B' }}>
          ⚠ geofence: {lastAlert.message || 'within range of ' + (lastAlert.stopId || 'stop')}
        </div>
      )}
    </div>
  );
}
