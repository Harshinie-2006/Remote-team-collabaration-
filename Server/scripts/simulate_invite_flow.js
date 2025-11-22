// simulate_invite_flow.js
// Simple script to simulate inviter + invitee sessions using fetch and manual cookie handling
// Run with: node scripts/simulate_invite_flow.js

const base = 'http://localhost:8001/api'

async function request(method, path, body, jar) {
  const headers = {}
  if (body) {
    headers['Content-Type'] = 'application/json'
  }
  // attach cookies
  const cookieHeader = Object.entries(jar || {}).map(([k,v]) => `${k}=${v}`).join('; ')
  if (cookieHeader) headers['Cookie'] = cookieHeader

  const res = await fetch(base + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include'
  })

  // capture set-cookie
  const sc = res.headers.get('set-cookie')
  if (sc) {
    // set-cookie might contain multiple cookies separated by comma; split on comma+space heuristically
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
  try { data = JSON.parse(text) } catch(e) { data = text }
  return { status: res.status, data }
}

async function main() {
  console.log('Starting invite-accept simulation...')
  const inviterJar = {}
  const inviteeJar = {}

  // 1. Register inviter
  const inviter = { name: 'Inviter User', email: 'inviter@example.com', password: 'Password123!', phone: '+15550000001' }
  console.log('Registering inviter...')
  let res = await request('POST', '/auth/register', inviter, inviterJar)
  console.log('Inviter register status', res.status)
  if (res.status !== 201) {
    console.error('Inviter register failed:', res.data)
    // If user exists, try login to obtain session cookie
    if (res.status === 400 && res.data && res.data.error && res.data.error.includes('User already exists')) {
      console.log('Inviter already exists, logging in to obtain session...')
      const creds = { email: inviter.email, password: inviter.password }
      const loginRes = await request('POST', '/auth/login', creds, inviterJar)
      console.log('Inviter login status', loginRes.status)
      if (loginRes.status !== 200) { console.error('Inviter login failed:', loginRes.data); return }
    } else {
      return
    }
  }

  // 2. Create a project as inviter
  const projectPayload = { name: 'Invited Project', description: 'Project from inviter', deadline: '2026-01-01' }
  console.log('Creating project...')
  res = await request('POST', '/projects', projectPayload, inviterJar)
  console.log('Create project status', res.status)
  if (res.status !== 201) { console.error('Project creation failed:', res.data); return }
  const project = res.data
  console.log('Created project id:', project.id || project._id || project)
  const projectId = project.id || project._id || (project._id ? project._id.toString() : null) || (project._id && project._id.$oid)

  // 3. Send invitation to invitee@example.com
  const invitePayload = {
    email: 'invitee@example.com',
    name: 'Invitee User',
    role: 'Designer',
    phone: '+15550000002',
    projectIds: projectId ? [projectId] : []
  }
  console.log('Sending invitation...')
  res = await request('POST', '/team-invitations', invitePayload, inviterJar)
  console.log('Invitation send status', res.status)
  if (res.status !== 201) { console.error('Invitation failed:', res.data); return }
  console.log('Invitation response:', res.data)
  
  // Fetch pending invitations for inviter to inspect stored projectIds
  console.log('Fetching inviter pending invitations to inspect stored projectIds...')
  const invFetch = await request('GET', '/team-invitations', null, inviterJar)
  console.log('Invitations for inviter status', invFetch.status)
  console.log('Invitations data:', JSON.stringify(invFetch.data, null, 2))

  // 4. Register invitee (different tenant)
  const invitee = { name: 'Invitee User', email: 'invitee@example.com', password: 'Password123!', phone: '+15550000002' }
  console.log('Registering invitee...')
  res = await request('POST', '/auth/register', invitee, inviteeJar)
  console.log('Invitee register status', res.status)
  if (res.status !== 201) {
    console.error('Invitee register failed (might already exist):', res.data)
    if (res.status === 400 && res.data && res.data.error && res.data.error.includes('User already exists')) {
      console.log('Invitee already exists, logging in to obtain session...')
      const creds = { email: invitee.email, password: invitee.password }
      const loginRes = await request('POST', '/auth/login', creds, inviteeJar)
      console.log('Invitee login status', loginRes.status)
      if (loginRes.status !== 200) { console.error('Invitee login failed:', loginRes.data) }
    }
  }

  // 5. Accept invitation as invitee
  console.log('Accepting invitation by user...')
  res = await request('POST', '/team-invitations/accept-by-user', {}, inviteeJar)
  console.log('Accept response status', res.status)
  console.log('Accept response data:', res.data)
  if (res.status !== 200) { console.error('Accept failed'); return }

  // 6. Fetch projects for invitee to verify
  console.log('Fetching projects for invitee...')
  res = await request('GET', '/projects', null, inviteeJar)
  console.log('Projects fetch status', res.status)
  console.log('Projects:', Array.isArray(res.data) ? res.data.map(p => p.name || p.title || p) : res.data)

  console.log('Simulation complete.')
}

main().catch(e => { console.error('Error in simulation', e); process.exit(1) })
