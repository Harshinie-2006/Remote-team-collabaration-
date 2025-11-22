// test_broadcast.js
// Sends a project message as inviter and checks if it appears for invitee after replication
const base = 'http://localhost:8001/api'

async function request(method, path, body, jar) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  const cookieHeader = Object.entries(jar || {}).map(([k,v]) => `${k}=${v}`).join('; ')
  if (cookieHeader) headers['Cookie'] = cookieHeader

  const res = await fetch(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include'
  })

  const sc = res.headers.get('set-cookie')
  if (sc) {
    const parts = sc.split(', ').map(s => s.trim())
    for (const part of parts) {
      const kv = part.split(';')[0]
      const idx = kv.indexOf('=')
      if (idx > 0) {
        const k = kv.slice(0, idx)
        const v = kv.slice(idx+1)
        jar[k] = v
      }
    }
  }

  const text = await res.text()
  let data = null
  try { data = JSON.parse(text) } catch (e) { data = text }
  return { status: res.status, data }
}

async function main() {
  const inviterJar = {}
  const inviteeJar = {}

  // Login inviter
  await request('POST', '/auth/login', { email: 'inviter@example.com', password: 'Password123!' }, inviterJar)
  // Get inviter project
  let res = await request('GET', '/projects', null, inviterJar)
  console.log('Inviter projects status', res.status)
  const inviterProject = res.data.find(p => p.name === 'Invited Project')
  if (!inviterProject) { console.error('Inviter project not found'); return }
  console.log('Inviter project id', inviterProject.id)

  // Send message as inviter
  const msg = { chatId: `project-${inviterProject.id}`, content: 'Hello from inviter (broadcast test)', user: { name: 'Inviter', initials: 'IV' } }
  res = await request('POST', '/messages', msg, inviterJar)
  console.log('Sent message status', res.status)

  // Login invitee
  await request('POST', '/auth/login', { email: 'invitee@example.com', password: 'Password123!' }, inviteeJar)
  // Get invitee projects
  res = await request('GET', '/projects', null, inviteeJar)
  console.log('Invitee projects status', res.status)
  const inviteeProject = res.data.find(p => p.name === 'Invited Project')
  if (!inviteeProject) { console.error('Invitee project not found'); return }
  console.log('Invitee project id', inviteeProject.id)

  // Fetch messages for invitee
  res = await request('GET', '/messages', null, inviteeJar)
  console.log('Invitee messages status', res.status)
  const projectChatMessages = res.data.filter(m => m.chatId === `project-${inviteeProject.id}`)
  console.log('Project messages in invitee tenant for project:', projectChatMessages.length)
  console.log(projectChatMessages.map(m => ({ content: m.content, user: m.user, chatId: m.chatId })))
}

main().catch(e => { console.error(e); process.exit(1) })
