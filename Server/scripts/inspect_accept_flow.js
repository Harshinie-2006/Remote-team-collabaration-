const mongoose = require('mongoose')
const TeamInvitation = require('../models/TeamInvitation')
const DatabaseManager = require('../config/database')

async function main(){
  await mongoose.connect('mongodb://localhost:27017/Team-Collaboration')
  const inv = await TeamInvitation.findOne({ email: 'invitee@example.com' }).sort({ createdAt: -1 })
  if(!inv){ console.log('No invitation found'); process.exit(0) }
  console.log('invitation id', inv._id.toString())
  console.log('projectIds raw:', inv.projectIds)
  console.log('projectIds types:', inv.projectIds.map(p => typeof p))
  console.log('projectIds map toString:', inv.projectIds.map(p => p.toString()))

  const tenantModels = await DatabaseManager.getTenantModels(inv.tenantId)
  // Query using raw projectIds
  let projects = await tenantModels.Project.find({ _id: { $in: inv.projectIds } })
  console.log('projects found with raw ids:', projects.length)
  // Query using ObjectId coercion
  try{
    const coerced = inv.projectIds.map(pid => typeof pid === 'string' ? new mongoose.Types.ObjectId(pid) : pid)
    const projects2 = await tenantModels.Project.find({ _id: { $in: coerced } })
    console.log('projects found with coerced ObjectId:', projects2.length)
  }catch(e){ console.error('coercion failed', e.message) }

  // Query by string ids
  const projects3 = await tenantModels.Project.find({ _id: { $in: inv.projectIds.map(p=>p.toString()) } })
  console.log('projects found with string ids:', projects3.length)

  process.exit(0)
}

main().catch(e=>{console.error(e); process.exit(1)})
