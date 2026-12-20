// Thin WebSocket client for online rooms (see server.js for the message protocol)
(function () {
  const PB = window.PB = window.PB || {};
  const net = PB.net = { ws: null, id: null, room: null, handlers: {} };

  net.connected = () => !!net.ws && net.ws.readyState === 1;
  net.isHost = () => !!net.room && net.room.host === net.id;
  net.on = (type, fn) => { net.handlers[type] = fn; };

  // A server on a host that sleeps when idle (Render free) takes 30-60 s to wake up, so wait up to CONNECT_MS;
  // onSlow(), if given, is called after SLOW_MS so the screen can say the server is waking up.
  const CONNECT_MS = 75000, SLOW_MS = 5000;
  // a second call while the first is still connecting (the room list and an invite link) waits for the same socket
  net.connect = function (addr, onSlow) {
    if (net.pending) return net.pending;
    const p = net.pending = connectNow(addr, onSlow);
    const done = () => { if (net.pending === p) net.pending = null; };
    p.then(done, done);
    return p;
  };
  function connectNow(addr, onSlow) {
    return new Promise((resolve, reject) => {
      if (net.connected()) { resolve(); return; }
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      let ws;
      try { ws = new WebSocket(`${proto}://${addr.replace(/^\w+:\/\//, '').replace(/\/+$/, '')}`); } catch (e) { reject(e); return; }
      const timer = setTimeout(() => { clearTimeout(slow); ws.close(); reject(new Error('timeout')); }, CONNECT_MS);
      const slow = setTimeout(() => { if (onSlow) onSlow(); }, SLOW_MS);
      // say who is playing (js/econ.js) before anything else, so the server knows the account behind this socket
      ws.onopen = async () => {
        clearTimeout(timer); clearTimeout(slow); net.ws = ws; net.restarting = false;
        if (net.hello) { try { net.send(await net.hello()); } catch (e) { /* play on as a guest */ } }
        resolve();
      };
      ws.onerror = () => { clearTimeout(timer); clearTimeout(slow); reject(new Error('connect failed')); };
      ws.onclose = () => {
        const was = net.ws === ws;
        if (was) { net.ws = null; net.room = null; net.id = null; }
        if (was && net.handlers.disconnect) net.handlers.disconnect();
      };
      ws.onmessage = ev => {
        let m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.t === 'welcome') net.id = m.you;
        if (m.t === 'room') net.room = m;
        if (m.t === 'left' && net.room) net.room.host = m.host;
        if (m.t === 'serverRestart') net.restarting = true;   // the disconnect that follows is a restart, not a network fault
        const h = net.handlers[m.t];
        if (h) h(m);
      };
    });
  }

  net.send = msg => { if (net.connected()) net.ws.send(JSON.stringify(msg)); };
  net.leave = () => { net.send({ t: 'leave' }); net.room = null; };
})();
