// check_tenant_projects.js
const DatabaseManager = require('../config/database')
const TeamInvitation = require('../models/TeamInvitation')

async function main(){
  // connect to default mongoose to read TeamInvitation
  const mongoose = require('mongoose')
  await mongoose.connect('mongodb://localhost:27017/Team-Collaboration')

  const inv = await TeamInvitation.findOne({ email: 'invitee@example.com' }).sort({ createdAt: -1 })
  if(!inv){
    console.log('No invitation found')
    process.exit(0)
  }
  console.log('Invitation tenantId:', inv.tenantId)
  const tenantId = inv.tenantId

  const models = await DatabaseManager.getTenantModels(tenantId)
  const projects = await models.Project.find()
  console.log(`Found ${projects.length} projects in tenant ${tenantId}:`)
  for(const p of projects){
    console.log('-', p._id.toString(), p.name)
  }

  process.exit(0)
}

main().catch(e=>{console.error(e); process.exit(1)})
