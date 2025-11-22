const mongoose = require('mongoose');

async function main() {
  try {
    await mongoose.connect('mongodb://localhost:27017/Team-Collaboration');
    console.log('Connected to MongoDB');

    const User = require('./models/User');
    const Project = require('./models/Project');

    const users = await User.find().limit(10).lean();
    console.log('\n--- Users (sample) ---');
    users.forEach(u => {
      console.log({ id: u._id.toString(), tenantId: u.tenantId, name: u.name, email: u.email });
    });

    const projects = await Project.find().limit(10).lean();
    console.log('\n--- Projects (sample) ---');
    projects.forEach(p => {
      console.log({ id: p._id.toString(), name: p.name });
    });

    process.exit(0);
  } catch (e) {
    console.error('Query failed', e);
    process.exit(1);
  }
}

main();
