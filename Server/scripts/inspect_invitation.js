// inspect_invitation.js
// Connects to MongoDB and prints TeamInvitation documents for a given email

const mongoose = require('mongoose')

async function main() {
  await mongoose.connect('mongodb://localhost:27017/Team-Collaboration')
  const TeamInvitation = require('../models/TeamInvitation')

  const invites = await TeamInvitation.find({ email: 'invitee@example.com' })
  console.log('Found', invites.length, 'invitations for invitee@example.com')
  for (const inv of invites) {
    console.log('--- invitation ---')
    console.log('id:', inv._id.toString())
    console.log('tenantId:', inv.tenantId)
    console.log('projectIds:', inv.projectIds)
    console.log('memberData:', inv.memberData)
    console.log('status:', inv.status)
    console.log('token:', inv.token)
    console.log('createdAt:', inv.createdAt)
  }

  await mongoose.disconnect()
}

main().catch(e => { console.error(e); process.exit(1) })
