const ioClient = require('socket.io-client');

const SERVER = process.env.SERVER_URL || 'http://127.0.0.1:8001';
const TENANT = process.env.TENANT_ID || 'tenant_1759382903526';
const CHAT = process.env.CHAT_ID || 'project-68d37378962602cfefe023fb';

console.log('[ws-test] server', SERVER, 'tenant', TENANT, 'chat', CHAT);

const socket = ioClient(SERVER, {
  transports: ['websocket'],
  reconnectionAttempts: 5,
  timeout: 5000
});

socket.on('connect', () => {
  console.log('[ws-test] connected', socket.id);
  // Subscribe to the chat room
  socket.emit('subscribe', { tenantId: TENANT, chatIds: [CHAT] });

  // Wait a second then send a test message
  setTimeout(() => {
    console.log('[ws-test] emitting message:send');
    socket.emit('message:send', {
      tenantId: TENANT,
      chatId: CHAT,
      content: `WS test message at ${new Date().toISOString()}`,
      user: { id: 'ws-test-node', name: 'Node WS Test' }
    });
  }, 1000);
});

socket.on('message:new', (msg) => {
  console.log('[ws-test] message:new', msg && msg.content ? msg.content : msg);
});

socket.on('connect_error', (err) => {
  console.log('[ws-test] connect_error', err && err.message ? err.message : err);
});

socket.on('error', (err) => {
  console.log('[ws-test] error', err && err.message ? err.message : err);
});

socket.on('disconnect', (reason) => {
  console.log('[ws-test] disconnected', reason);
});

// keep alive for a short period to capture events then exit
setTimeout(() => {
  console.log('[ws-test] finished, closing socket');
  socket.close();
  process.exit(0);
}, 20000);
