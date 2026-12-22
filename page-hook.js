(() => {
  if (window.__webrtcBriefHookVersion >= 2) return;
  window.__webrtcBriefHookVersion = 2;
  window.__webrtcBriefHooked = true;
  const Native = window.RTCPeerConnection;
  if (!Native?.prototype?.getStats) return;
  let nextId = 1;
  const connections = new Map();
  const byConnection = new WeakMap();
  const post = payload => window.postMessage({ source: 'webrtc-internals-brief', payload }, '*');
  const serialize = report => [...report].map(([id, stat]) => ({ id, ...stat }));
  const ensureEntry = connection => {
    let entry = byConnection.get(connection);
    if (!entry) {
      entry = { id: `pc-${nextId++}`, connection };
      byConnection.set(connection, entry);
      connections.set(entry.id, entry);
      post({ type: 'connection', connectionId: entry.id });
    }
    return entry;
  };
  const originalGetStats = Native.prototype.getStats;
  Native.prototype.getStats = async function (...args) {
    const entry = ensureEntry(this);
    const report = await originalGetStats.apply(this, args);
    post({ type: 'stats', connectionId: entry.id, timestamp: Date.now(), stats: serialize(report) });
    return report;
  };
  const poll = async entry => {
    try { await entry.connection.getStats(); } catch {}
  };
  const schedule = () => {
    for (const entry of connections.values()) poll(entry);
    if (connections.size) setTimeout(schedule, 2000);
  };
  function WrappedPeerConnection(...args) {
    const connection = new Native(...args);
    const entry = ensureEntry(connection);
    if (connections.size === 1) schedule();
    connection.addEventListener('close', () => connections.delete(entry.id), { once: true });
    return connection;
  }
  WrappedPeerConnection.prototype = Native.prototype;
  Object.setPrototypeOf(WrappedPeerConnection, Native);
  window.RTCPeerConnection = WrappedPeerConnection;
  window.webkitRTCPeerConnection = WrappedPeerConnection;
  post({ type: 'ready' });
})();
