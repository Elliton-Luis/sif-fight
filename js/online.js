/**
 * Reusable P2P WebRTC module (PeerJS Cloud signaling + UDP DataChannel).
 * 100% independent of game logic — to reuse in another project, just change PREFIX.
 *
 * Exposes window.arenaOnline:
 *   - createRoom() -> Promise<string> (4-char room code)
 *   - joinRoom(code) -> Promise<string>
 *   - disconnect()
 *   - send(obj)
 *   - on({ status, ping, data })
 *   - isHost(), isGuest(), isConnected(), getCode(), getPing()
 */
(function (global) {
  const PREFIX = 'sif-fight-v1-';
  const PEERJS_CDN = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  let peerLoadPromise = null;
  let peer = null;
  let conn = null;
  let role = null; // 'host' | 'guest' | null
  let roomCode = '';
  let connected = false;
  let pingMs = 0;
  let pingTimer = null;

  const listeners = {
    status: [],
    ping: [],
    data: [],
  };

  function emit(kind, payload) {
    const list = listeners[kind];
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      try {
        list[i](payload);
      } catch (err) {
        console.error('[arenaOnline listener error]', err);
      }
    }
  }

  function setStatus(state, detail = '') {
    emit('status', { state, detail, role, code: roomCode, connected });
  }

  function generateCode(len = 4) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  function loadPeerJS() {
    if (global.Peer) return Promise.resolve(global.Peer);
    if (peerLoadPromise) return peerLoadPromise;

    peerLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PEERJS_CDN;
      script.async = true;
      script.onload = () => {
        if (global.Peer) resolve(global.Peer);
        else reject(new Error('PeerJS carregado mas window.Peer não encontrado.'));
      };
      script.onerror = () => {
        peerLoadPromise = null;
        reject(new Error('Falha ao carregar PeerJS. Verifique sua conexão.'));
      };
      document.head.appendChild(script);
    });

    return peerLoadPromise;
  }

  function stopPing() {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  }

  function startPing() {
    stopPing();
    pingTimer = setInterval(() => {
      if (!conn || !conn.open) return;
      try {
        conn.send({ __p: 1, ts: performance.now() });
      } catch (_) {}
    }, 1500);
  }

  function bindConnection(c) {
    conn = c;

    c.on('open', () => {
      connected = true;
      startPing();
      setStatus('connected', role === 'host' ? 'Adversário conectado!' : 'Conectado ao Host!');
    });

    c.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      // Built-in ping/pong measurement
      if (msg.__p === 1) {
        try { c.send({ __p: 2, ts: msg.ts }); } catch (_) {}
        return;
      }
      if (msg.__p === 2) {
        pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
        emit('ping', pingMs);
        return;
      }
      emit('data', msg);
    });

    c.on('close', () => {
      const wasConnected = connected;
      connected = false;
      stopPing();
      conn = null;
      if (role === 'host' && peer && !peer.destroyed) {
        setStatus('waiting', wasConnected ? 'Adversário saiu. Aguardando outro jogador...' : 'Aguardando adversário...');
      } else {
        setStatus('disconnected', 'Conexão encerrada.');
      }
    });

    c.on('error', (err) => {
      setStatus('error', (err && err.message) || 'Erro na conexão P2P.');
    });
  }

  function cleanup() {
    stopPing();
    connected = false;
    if (conn) {
      try { conn.close(); } catch (_) {}
      conn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch (_) {}
      peer = null;
    }
    role = null;
    roomCode = '';
    pingMs = 0;
  }

  async function createRoom() {
    cleanup();
    setStatus('connecting', 'Carregando rede P2P...');
    const PeerCtor = await loadPeerJS();

    role = 'host';
    roomCode = generateCode(4);
    const peerId = PREFIX + roomCode;

    return new Promise((resolve, reject) => {
      let settled = false;
      peer = new PeerCtor(peerId, {
        config: { iceServers: ICE_SERVERS },
      });

      peer.on('open', () => {
        if (!settled) {
          settled = true;
          setStatus('waiting', `Sala ${roomCode} pronta! Aguardando adversário...`);
          resolve(roomCode);
        }
      });

      peer.on('connection', (incoming) => {
        // Only allow 1 opponent at a time
        if (conn && conn.open) {
          try { incoming.close(); } catch (_) {}
          return;
        }
        bindConnection(incoming);
      });

      peer.on('error', (err) => {
        const msg = err && err.type === 'unavailable-id'
          ? 'Código em uso. Tente criar novamente.'
          : ((err && err.message) || 'Erro no PeerJS.');
        setStatus('error', msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  async function joinRoom(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!clean) {
      setStatus('error', 'Digite um código de sala válido.');
      return Promise.reject(new Error('Código inválido'));
    }

    cleanup();
    setStatus('connecting', `Conectando na sala ${clean}...`);
    const PeerCtor = await loadPeerJS();

    role = 'guest';
    roomCode = clean;

    return new Promise((resolve, reject) => {
      let settled = false;
      peer = new PeerCtor(undefined, {
        config: { iceServers: ICE_SERVERS },
      });

      peer.on('open', () => {
        // UDP DataChannel (reliable: false) for low-latency real-time fighting!
        const c = peer.connect(PREFIX + clean, {
          reliable: false,
          serialization: 'json',
        });
        bindConnection(c);

        c.on('open', () => {
          if (!settled) {
            settled = true;
            resolve(clean);
          }
        });

        c.on('error', (err) => {
          if (!settled) {
            settled = true;
            reject(err);
          }
        });
      });

      peer.on('error', (err) => {
        const msg = err && err.type === 'peer-unavailable'
          ? `Sala ${clean} não encontrada.`
          : ((err && err.message) || 'Erro ao conectar.');
        setStatus('error', msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  function disconnect() {
    cleanup();
    setStatus('idle', 'Desconectado.');
  }

  function send(obj) {
    if (!conn || !conn.open) return false;
    try {
      conn.send(obj);
      return true;
    } catch (_) {
      return false;
    }
  }

  function on(handlers) {
    if (!handlers) return;
    if (typeof handlers.status === 'function') listeners.status.push(handlers.status);
    if (typeof handlers.ping === 'function') listeners.ping.push(handlers.ping);
    if (typeof handlers.data === 'function') listeners.data.push(handlers.data);
  }

  global.arenaOnline = {
    PREFIX,
    createRoom,
    joinRoom,
    disconnect,
    send,
    on,
    get role() { return role; },
    get code() { return roomCode; },
    get connected() { return connected; },
    get ping() { return pingMs; },
    isHost() { return role === 'host'; },
    isGuest() { return role === 'guest'; },
    isConnected() { return connected; },
  };
})(window);
