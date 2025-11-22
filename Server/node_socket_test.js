const { io } = require('socket.io-client')

const SERVER = process.env.SERVER_URL || 'http://127.0.0.1:8001'
const TENANT_ID = process.env.TENANT_ID || 'tenant_1759382903526'
const CHAT_ID = process.env.CHAT_ID || 'project-68d37378962602cfefe023fb'

console.log('Test client starting', { SERVER, TENANT_ID, CHAT_ID })

const socket = io(SERVER, { withCredentials: true, reconnectionDelayMax: 10000 })

socket.on('connect', () => {
  console.log('[client] connected', socket.id)
  const chatIds = [CHAT_ID, CHAT_ID.replace('project-', 'channel-')]
  console.log('[client] subscribing', { tenantId: TENANT_ID, chatIds })
  socket.emit('subscribe', { tenantId: TENANT_ID, chatIds })

  // Emit a test message after a short delay
  setTimeout(() => {
    const payload = {
      tenantId: TENANT_ID,
      chatId: CHAT_ID,
      content: `Node test message at ${new Date().toISOString()}`,
      user: { name: 'NodeTester', initials: 'NT' }
    }
    console.log('[client] emitting message:send', payload)
    socket.emit('message:send', payload)
  }, 1000)
})

socket.on('message:new', (m) => {
  console.log('[client] message:new received:')
  console.log(JSON.stringify(m, null, 2))
})

socket.on('connect_error', (err) => {
  console.error('[client] connect_error', err && err.message)
})

socket.on('disconnect', (reason) => {
  console.log('[client] disconnected', reason)
})

socket.on('reconnect_attempt', (n) => {
  console.log('[client] reconnect attempt', n)
})
