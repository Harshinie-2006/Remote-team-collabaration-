const express = require('express');
const http = require('http');
const { Server: IOServer } = require('socket.io');
const cors = require('cors');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoStore = require('connect-mongo');

const app = express();
const PORT = 8001;

// We'll create an HTTP server and attach Socket.IO later

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/Team-Collaboration')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// Import models
const Project = require('./models/Project');
const TeamMember = require('./models/TeamMember');
const Task = require('./models/Task');
const File = require('./models/File');
const Message = require('./models/Message');
const Notification = require('./models/Notification');
const Activity = require('./models/Activity');
const UserProfile = require('./models/UserProfile');
const User = require('./models/User');
const DatabaseManager = require('./config/database');
const tenantMiddleware = require('./middleware/tenant');
const DesignHistory = require('./models/DesignHistory');
const TeamInvitation = require('./models/TeamInvitation');
console.log('TeamInvitation model loaded:', !!TeamInvitation);
const { sendInvitationEmail } = require('./config/email');
const crypto = require('crypto');

// Middleware
// CORS configuration: allow local dev origins (extend as needed)
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001'
]

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true)
    // Allow explicit allowed origins
    if (allowedOrigins.indexOf(origin) !== -1) {
      return callback(null, true)
    }
    // Allow any localhost dev origin on ports starting with 300 (3000,3001,...)
    try {
      if (origin && origin.startsWith('http://localhost:300')) {
        return callback(null, true)
      }
    } catch (e) {
      // ignore and fallthrough to deny
    }
    return callback(new Error('CORS policy: origin not allowed'), false)
  },
  credentials: true
}));
app.use(bodyParser.json());

// Session configuration
app.use(session({
  secret: 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: 'mongodb://localhost:27017/Team-Collaboration'
  }),
  cookie: {
    secure: false, // Set to true in production with HTTPS
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Helper function to generate IDs
const generateId = () => Date.now().toString();

// Authentication middleware
const requireAuth = (req, res, next) => {
  if (req.session && req.session.userId) {
    return next();
  } else {
    return res.status(401).json({ error: 'Authentication required' });
  }
};

// Authentication Routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, phone, tenantId, dashboardType } = req.body;

    // Validate required fields
    if (!name || !email || !password || !phone) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    // Validate phone format
    const phoneRegex = /^\+?[\d\s\-\(\)]{10,}$/;
    if (!phoneRegex.test(phone)) {
      return res.status(400).json({ error: 'Please enter a valid phone number' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists with this email' });
    }

    // Generate tenant ID if not provided
    const finalTenantId = tenantId || `tenant_${Date.now()}`;
    const finalDashboardType = dashboardType || 'standard';

    // Create new user
    const user = new User({
      name,
      email,
      phone,
      password,
      tenantId: finalTenantId,
      dashboardType: finalDashboardType
    });
    await user.save();

    // Create session
    req.session.userId = user._id;
    req.session.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      initials: user.initials,
      tenantId: user.tenantId,
      dashboardType: user.dashboardType
    };

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        initials: user.initials,
        tenantId: user.tenantId,
        dashboardType: user.dashboardType
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    // Create session
    req.session.userId = user._id;
    req.session.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      initials: user.initials,
      tenantId: user.tenantId,
      dashboardType: user.dashboardType
    };

    res.json({
      message: 'Login successful',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        initials: user.initials,
        tenantId: user.tenantId,
        dashboardType: user.dashboardType
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Session destroy error:', err);
      return res.status(500).json({ error: 'Could not log out' });
    }
    // Clear the session cookie
    res.clearCookie('connect.sid', {
      path: '/',
      httpOnly: true,
      secure: false // Set to true in production with HTTPS
    });
    res.json({ message: 'Logout successful' });
  });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      initials: user.initials,
      tenantId: user.tenantId,
      dashboardType: user.dashboardType
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Routes

// Projects
app.get('/api/projects', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const projects = await req.tenant.models.Project.find().populate('teamMembers');
    res.json(projects.map(p => ({ ...p.toObject(), id: p._id.toString() })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/projects', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    console.log('Creating project with data:', req.body);
    console.log('Tenant ID:', req.tenant?.id);
    console.log('User:', req.session?.user);
    
    const project = new req.tenant.models.Project({
      ...req.body,
      status: "in-progress",
      progress: 0,
      teamMembers: [],
    });
    await project.save();
    const populated = await req.tenant.models.Project.findById(project._id).populate('teamMembers');
    res.status(201).json({ ...populated.toObject(), id: populated._id.toString() });
  } catch (error) {
    console.error('Project creation error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ error: error.message, details: error.stack });
  }
});

app.put('/api/projects/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const project = await req.tenant.models.Project.findByIdAndUpdate(req.params.id, req.body, { new: true }).populate('teamMembers');
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json({ ...project.toObject(), id: project._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/projects/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    await req.tenant.models.Project.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Team Members
app.get('/api/team-members', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    // Only show active team members
    const teamMembers = await req.tenant.models.TeamMember.find({ status: 'active' }).populate('projectIds');
    res.json(teamMembers.map(m => ({ ...m.toObject(), id: m._id.toString(), projectIds: m.projectIds.map(p => p._id.toString()) })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send team invitation
app.post('/api/team-invitations', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    console.log('Invitation request received:', req.body);
    const currentUser = await User.findById(req.session.userId);
    console.log('Current user:', currentUser?.name);
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const invitation = new TeamInvitation({
      email: req.body.email,
      inviterName: currentUser.name,
      inviterEmail: currentUser.email,
      tenantId: currentUser.tenantId,
      projectIds: req.body.projectIds ? req.body.projectIds.map(id => new mongoose.Types.ObjectId(id)) : [],
      memberData: {
        name: req.body.name,
        role: req.body.role,
        department: req.body.department,
        location: req.body.location,
        skills: req.body.skills,
        phone: req.body.phone
      },
      token,
      expiresAt
    });

    // Store shallow snapshots of projects being invited (so replication can work even if cross-tenant queries fail)
    if (invitation.projectIds && invitation.projectIds.length > 0) {
      try {
        const projDocs = await req.tenant.models.Project.find({ _id: { $in: invitation.projectIds } })
        invitation.projectSnapshots = projDocs.map(p => ({
          name: p.name,
          description: p.description,
          deadline: p.deadline,
          status: p.status,
          progress: p.progress
        }))
      } catch (e) {
        console.warn('Failed to capture project snapshots for invitation:', e.message)
      }
    }

    await invitation.save();

    // Send invitation email
    const emailSent = await sendInvitationEmail({
      email: req.body.email,
      inviterName: currentUser.name,
      memberData: invitation.memberData,
      token
    });

    if (!emailSent) {
      return res.status(500).json({ error: 'Failed to send invitation email' });
    }

    // Create notification for invited user if they exist in system
    const existingUser = await User.findOne({ email: req.body.email });
    if (existingUser) {
      const userTenantModels = await DatabaseManager.getTenantModels(existingUser.tenantId);
      const inviteNotification = new userTenantModels.Notification({
        title: 'Team Invitation Received',
        message: `${currentUser.name} invited you to join their team as ${req.body.role}`,
        type: 'info',
        read: false,
        token: token // Add token to notification for acceptance
      });
      await inviteNotification.save();
      console.log('Notification created for existing user:', existingUser.email);
    }
    
    // Also create notification for inviter
    const inviterNotification = new req.tenant.models.Notification({
      title: 'Invitation Sent',
      message: `Invitation sent to ${req.body.email} for ${req.body.role} position`,
      type: 'success',
      read: false
    });
    await inviterNotification.save();

    res.status(201).json({ 
      message: 'Invitation sent successfully',
      invitation: {
        id: invitation._id.toString(),
        email: invitation.email,
        status: invitation.status,
        createdAt: invitation.createdAt
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Accept team invitation
app.post('/api/team-invitations/accept/:token', async (req, res) => {
  try {
    const invitation = await TeamInvitation.findOne({ 
      token: req.params.token, 
      status: 'pending',
      expiresAt: { $gt: new Date() }
    }).populate('projectIds');

    if (!invitation) {
      return res.status(404).json({ error: 'Invalid or expired invitation' });
    }

    // Get tenant models for the inviter's tenant
    const tenantModels = await DatabaseManager.getTenantModels(invitation.tenantId);
    
    const initials = invitation.memberData.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

    // Create team member with active status
    const member = new tenantModels.TeamMember({
      ...invitation.memberData,
      email: invitation.email,
      projectIds: invitation.projectIds,
      initials,
      status: 'active',
      joinedAt: new Date()
    });
    await member.save();

    // Update projects to include the new team member
    if (invitation.projectIds && invitation.projectIds.length > 0) {
      await tenantModels.Project.updateMany(
        { _id: { $in: invitation.projectIds } },
        { $push: { teamMembers: member._id } }
      );
    }

    // Check if user exists and replicate projects + create notification
    const existingUser = await User.findOne({ email: invitation.email });
    if (existingUser) {
      if (existingUser.tenantId !== invitation.tenantId) {
        const userTenantModels = await DatabaseManager.getTenantModels(existingUser.tenantId);
        
        // Replicate projects to user's tenant
        const projects = await tenantModels.Project.find({ _id: { $in: invitation.projectIds } });
        for (const project of projects) {
          const existingProject = await userTenantModels.Project.findOne({ 
            name: project.name, 
            deadline: project.deadline 
          });
          if (!existingProject) {
            const replicatedProject = new userTenantModels.Project({
              name: project.name,
              description: project.description,
              deadline: project.deadline,
              status: project.status,
              progress: project.progress,
              teamMembers: []
            });
            await replicatedProject.save();
          }
        }
        
        // Create notification in user's tenant
        const notification = new userTenantModels.Notification({
          title: 'Team Invitation Accepted',
          message: `You've successfully joined ${invitation.inviterName}'s team as ${invitation.memberData.role}`,
          type: 'success',
          read: false
        });
        await notification.save();
      } else {
        // Same tenant - create notification directly
        const notification = new tenantModels.Notification({
          title: 'Team Invitation Accepted',
          message: `You've successfully joined ${invitation.inviterName}'s team as ${invitation.memberData.role}`,
          type: 'success',
          read: false
        });
        await notification.save();
      }
    } else {
      // User doesn't exist - create notification for when they register
      const welcomeNotification = new tenantModels.Notification({
        title: 'Welcome to the Team!',
        message: `You've joined ${invitation.inviterName}'s team as ${invitation.memberData.role}`,
        type: 'success',
        read: false
      });
      await welcomeNotification.save();
    }
    
    // Notify the inviter about acceptance
    const inviterAcceptNotification = new tenantModels.Notification({
      title: 'Invitation Accepted',
      message: `${invitation.memberData.name} has accepted your team invitation`,
      type: 'success',
      read: false
    });
    await inviterAcceptNotification.save();

    // Update invitation status
    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    await invitation.save();

    res.json({ 
      message: 'Invitation accepted successfully',
      member: {
        id: member._id.toString(),
        name: member.name,
        email: member.email,
        role: member.role
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Accept invitation by current user
app.post('/api/team-invitations/accept-by-user', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    console.log('Accept invitation request received');
    const currentUser = await User.findById(req.session.userId);
    console.log('Current user email:', currentUser.email);
    
    const invitation = await TeamInvitation.findOne({ 
      email: currentUser.email,
      status: 'pending',
      expiresAt: { $gt: new Date() }
    }).populate('projectIds');
    
    console.log('Found invitation:', !!invitation);
    if (invitation) {
      console.log('Invitation projects:', invitation.projectIds.length);
    }

    if (!invitation) {
      return res.status(404).json({ error: 'No pending invitation found' });
    }

    const tenantModels = await DatabaseManager.getTenantModels(invitation.tenantId);
    
    const initials = invitation.memberData.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

    const member = new tenantModels.TeamMember({
      ...invitation.memberData,
      email: invitation.email,
      projectIds: invitation.projectIds,
      initials,
      status: 'active',
      joinedAt: new Date()
    });
    await member.save();

    if (invitation.projectIds && invitation.projectIds.length > 0) {
      await tenantModels.Project.updateMany(
        { _id: { $in: invitation.projectIds } },
        { $push: { teamMembers: member._id } }
      );
    }

    // Always replicate projects to user's tenant
    console.log('Starting project replication...');
    const userTenantModels = await DatabaseManager.getTenantModels(currentUser.tenantId);

    // Ensure projectIds are ObjectId instances for the tenant connection
    let projectIdsToQuery = []
    try {
      projectIdsToQuery = invitation.projectIds.map(pid => typeof pid === 'string' ? new mongoose.Types.ObjectId(pid) : pid)
    } catch (e) {
      console.warn('Could not coerce projectIds to ObjectId, using raw values', e.message)
      projectIdsToQuery = invitation.projectIds
    }

    let projects = await tenantModels.Project.find({ _id: { $in: projectIdsToQuery } });
    console.log('Found projects to replicate (initial):', projects.length);

    // Fallback: if nothing found, try querying by string ids (some drivers/collections store ids as strings)
    if ((!projects || projects.length === 0) && invitation.projectIds && invitation.projectIds.length > 0) {
      try {
        const idStrings = invitation.projectIds.map(id => id.toString())
        projects = await tenantModels.Project.find({ _id: { $in: idStrings } })
        console.log('Found projects to replicate (by string ids):', projects.length)
      } catch (e) {
        console.error('Fallback project query failed:', e.message)
      }
    }

    // Final fallback: use embedded snapshots saved on the invitation (if any)
    if ((!projects || projects.length === 0) && invitation.projectSnapshots && invitation.projectSnapshots.length > 0) {
      console.log('Using project snapshots from invitation to replicate')
      projects = invitation.projectSnapshots.map(s => ({
        __snapshot: true,
        name: s.name,
        description: s.description,
        deadline: s.deadline,
        status: s.status,
        progress: s.progress
      }))
    }
    
    for (const project of projects) {
      // Check if project already exists
      let replicatedProject = await userTenantModels.Project.findOne({ 
        name: project.name 
      });
      
      if (!replicatedProject) {
        // If this project is a snapshot object (no _id), use its fields directly
        const data = project.__snapshot ? project : project.toObject ? project.toObject() : project
        replicatedProject = new userTenantModels.Project({
          name: data.name,
          description: data.description,
          deadline: data.deadline,
          status: data.status,
          progress: data.progress,
          teamMembers: []
        });
        await replicatedProject.save();
        console.log('✅ Project replicated:', replicatedProject.name);
      }
      
      // Replicate team members (so dashboard shows project members)
      try {
        const members = await tenantModels.TeamMember.find({ projectIds: project._id });
        for (const m of members) {
          // Avoid copying internal fields like _id from source tenant
          const mObj = m.toObject ? m.toObject() : m;
          delete mObj._id;

          // Check if member already exists in user's tenant by email
          let existingMember = null;
          if (m.email) existingMember = await userTenantModels.TeamMember.findOne({ email: m.email });

          if (!existingMember) {
            const newMember = new userTenantModels.TeamMember({
              ...mObj,
              projectIds: [replicatedProject._id],
              initials: mObj.initials || (mObj.name ? mObj.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2) : '')
            });
            await newMember.save();
            await userTenantModels.Project.findByIdAndUpdate(replicatedProject._id, { $addToSet: { teamMembers: newMember._id } });
          } else {
            // Ensure this member is assigned to the replicated project
            const pIds = existingMember.projectIds.map(id => id.toString());
            if (!pIds.includes(replicatedProject._id.toString())) {
              existingMember.projectIds.push(replicatedProject._id);
              await existingMember.save();
            }
            await userTenantModels.Project.findByIdAndUpdate(replicatedProject._id, { $addToSet: { teamMembers: existingMember._id } });
          }
        }
      } catch (e) {
        console.warn('Failed to replicate team members for project', project._id?.toString?.() || project._id, e.message);
      }

      // Replicate tasks
      const tasks = await tenantModels.Task.find({ projectId: project._id });
      for (const task of tasks) {
        const existingTask = await userTenantModels.Task.findOne({ 
          title: task.title, 
          projectId: replicatedProject._id 
        });
        if (!existingTask) {
          const replicatedTask = new userTenantModels.Task({
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            projectId: replicatedProject._id,
            dueDate: task.dueDate,
            tags: task.tags
          });
          await replicatedTask.save();
        }
      }
      
      // Replicate files
      const files = await tenantModels.File.find({ project: project.name });
      for (const file of files) {
        const existingFile = await userTenantModels.File.findOne({ 
          name: file.name, 
          project: file.project 
        });
        if (!existingFile) {
          const replicatedFile = new userTenantModels.File({
            name: file.name,
            type: file.type,
            size: file.size,
            project: file.project,
            uploadedBy: file.uploadedBy,
            uploadDate: file.uploadDate,
            url: file.url
          });
          await replicatedFile.save();
        }
      }
      
      // Replicate messages
      const messages = await tenantModels.Message.find({ chatId: `project-${project._id}` });
      for (const msg of messages) {
        const existingMessage = await userTenantModels.Message.findOne({ 
          content: msg.content, 
          timestamp: msg.timestamp 
        });
        if (!existingMessage) {
          const replicatedMessage = new userTenantModels.Message({
            content: msg.content,
            chatId: `project-${replicatedProject._id}`,
            user: msg.user,
            timestamp: msg.timestamp,
            read: msg.read
          });
          await replicatedMessage.save();
        }
      }
    }

    // Notify inviter about acceptance with refresh trigger
    const inviterAcceptNotification = new tenantModels.Notification({
      title: 'Invitation Accepted',
      message: `${invitation.memberData.name} has accepted your team invitation and is now in your team`,
      type: 'success',
      read: false,
      refreshTeam: true // Flag to refresh team data
    });
    await inviterAcceptNotification.save();

    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    await invitation.save();

    // Force refresh user's data
    const userProjects = await userTenantModels.Project.find();
    console.log('User now has projects:', userProjects.length);
    
    res.json({ 
      message: 'Invitation accepted successfully',
      projectsAdded: projects.length,
      userProjectCount: userProjects.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get pending invitations
app.get('/api/team-invitations', requireAuth, async (req, res) => {
  try {
    const currentUser = await User.findById(req.session.userId);
    const invitations = await TeamInvitation.find({ 
      tenantId: currentUser.tenantId,
      status: 'pending',
      expiresAt: { $gt: new Date() }
    }).sort({ createdAt: -1 });
    
    res.json(invitations.map(inv => ({
      id: inv._id.toString(),
      email: inv.email,
      memberData: inv.memberData,
      status: inv.status,
      createdAt: inv.createdAt,
      expiresAt: inv.expiresAt
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/team-members', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const initials = req.body.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);

    const member = new req.tenant.models.TeamMember({
      ...req.body,
      projectIds: req.body.projectIds ? req.body.projectIds.map(id => new mongoose.Types.ObjectId(id)) : [],
      initials,
      status: 'active'
    });
    await member.save();

    if (req.body.projectIds && req.body.projectIds.length > 0) {
      await req.tenant.models.Project.updateMany(
        { _id: { $in: req.body.projectIds.map(id => new mongoose.Types.ObjectId(id)) } },
        { $push: { teamMembers: member._id } }
      );
    }

    // Replicate team member to other tenants with shared projects
    if (req.body.projectIds && req.body.projectIds.length > 0) {
      const projects = await req.tenant.models.Project.find({ _id: { $in: req.body.projectIds.map(id => new mongoose.Types.ObjectId(id)) } });
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          
          for (const project of projects) {
            const targetProject = await targetModels.Project.findOne({ name: project.name });
            if (targetProject) {
              const existingMember = await targetModels.TeamMember.findOne({ email: member.email });
              if (!existingMember) {
                const replicatedMember = new targetModels.TeamMember({
                  name: member.name,
                  email: member.email,
                  phone: member.phone,
                  role: member.role,
                  department: member.department,
                  location: member.location,
                  skills: member.skills,
                  initials: member.initials,
                  projectIds: [targetProject._id],
                  status: 'active'
                });
                await replicatedMember.save();
                await targetModels.Project.findByIdAndUpdate(targetProject._id, { $addToSet: { teamMembers: replicatedMember._id } });
                
                // Emit to target tenant
                io && io.to(`${tenantId}:team`).emit('member:new', { ...replicatedMember.toObject(), id: replicatedMember._id.toString() });
              }
            }
          }
        } catch (e) {
          console.warn('Failed to replicate team member to tenant', tenantId, e.message);
        }
      }
    }

    const populated = await req.tenant.models.TeamMember.findById(member._id).populate('projectIds');
    
    // Emit to current tenant
    io && io.to(`${req.tenant.id}:team`).emit('member:new', { ...populated.toObject(), id: populated._id.toString() });
    
    res.status(201).json({ ...populated.toObject(), id: populated._id.toString(), projectIds: populated.projectIds.map(p => p._id.toString()) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/team-members/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const member = await req.tenant.models.TeamMember.findByIdAndUpdate(req.params.id, req.body, { new: true }).populate('projectIds');
    if (!member) return res.status(404).json({ error: 'Team member not found' });
    
    // Replicate team member update to other tenants
    const tenantIds = await User.distinct('tenantId');
    for (const tenantId of tenantIds) {
      if (!tenantId || tenantId === req.tenant.id) continue;
      try {
        const targetModels = await DatabaseManager.getTenantModels(tenantId);
        await targetModels.TeamMember.findOneAndUpdate(
          { email: member.email },
          {
            name: member.name,
            phone: member.phone,
            role: member.role,
            department: member.department,
            location: member.location,
            skills: member.skills
          }
        );
        
        // Emit update to target tenant
        io && io.to(`${tenantId}:team`).emit('member:updated', { ...member.toObject(), id: member._id.toString() });
      } catch (e) {
        console.warn('Failed to replicate team member update to tenant', tenantId, e.message);
      }
    }
    
    res.json({ ...member.toObject(), id: member._id.toString(), projectIds: member.projectIds.map(p => p._id.toString()) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/team-members/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const member = await req.tenant.models.TeamMember.findById(req.params.id);
    if (!member) return res.status(404).json({ error: 'Team member not found' });
    
    // Replicate team member deletion to other tenants
    const tenantIds = await User.distinct('tenantId');
    for (const tenantId of tenantIds) {
      if (!tenantId || tenantId === req.tenant.id) continue;
      try {
        const targetModels = await DatabaseManager.getTenantModels(tenantId);
        await targetModels.TeamMember.findOneAndDelete({ email: member.email });
        
        // Emit deletion to target tenant
        io && io.to(`${tenantId}:team`).emit('member:deleted', { id: member._id.toString() });
      } catch (e) {
        console.warn('Failed to replicate team member deletion to tenant', tenantId, e.message);
      }
    }
    
    await req.tenant.models.TeamMember.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Tasks
app.get('/api/tasks', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const tasks = await req.tenant.models.Task.find().populate('assignedTo').populate('projectId');
    res.json(tasks.map(t => ({ ...t.toObject(), id: t._id.toString() })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/tasks', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const task = new req.tenant.models.Task(req.body);
    await task.save();
    const populated = await req.tenant.models.Task.findById(task._id).populate('assignedTo').populate('projectId');
    
    // Replicate task to other tenants if it belongs to a project
    if (populated.projectId) {
      const projectName = populated.projectId.name;
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          const targetProject = await targetModels.Project.findOne({ name: projectName });
          
          if (targetProject) {
            const existingTask = await targetModels.Task.findOne({ 
              title: task.title, 
              projectId: targetProject._id 
            });
            if (!existingTask) {
              const replicatedTask = new targetModels.Task({
                title: task.title,
                description: task.description,
                status: task.status,
                priority: task.priority,
                projectId: targetProject._id,
                dueDate: task.dueDate,
                tags: task.tags
              });
              await replicatedTask.save();
              
              // Emit to target tenant
              io && io.to(`${tenantId}:project-${targetProject._id}`).emit('task:new', { ...replicatedTask.toObject(), id: replicatedTask._id.toString() });
            }
          }
        } catch (e) {
          console.warn('Failed to replicate task to tenant', tenantId, e.message);
        }
      }
    }
    
    // Emit to current tenant
    try {
      const projectId = populated.projectId ? populated.projectId._id.toString() : undefined;
      if (projectId) {
        io && io.to(`${req.tenant.id}:project-${projectId}`).emit('task:new', { ...populated.toObject(), id: populated._id.toString() });
      } else {
        io && io.to(`${req.tenant.id}:tasks`).emit('task:new', { ...populated.toObject(), id: populated._id.toString() });
      }
    } catch (e) {
      console.warn('Failed to emit task:new', e && e.message);
    }
    
    res.status(201).json({ ...populated.toObject(), id: populated._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/tasks/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const task = await req.tenant.models.Task.findByIdAndUpdate(req.params.id, req.body, { new: true }).populate('assignedTo').populate('projectId');
    if (!task) return res.status(404).json({ error: 'Task not found' });
    
    // Replicate task update to other tenants
    if (task.projectId) {
      const projectName = task.projectId.name;
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          const targetProject = await targetModels.Project.findOne({ name: projectName });
          
          if (targetProject) {
            await targetModels.Task.findOneAndUpdate(
              { title: task.title, projectId: targetProject._id },
              {
                description: task.description,
                status: task.status,
                priority: task.priority,
                dueDate: task.dueDate,
                tags: task.tags
              }
            );
            
            // Emit update to target tenant
            io && io.to(`${tenantId}:project-${targetProject._id}`).emit('task:updated', { ...task.toObject(), id: task._id.toString() });
          }
        } catch (e) {
          console.warn('Failed to replicate task update to tenant', tenantId, e.message);
        }
      }
    }
    
    res.json({ ...task.toObject(), id: task._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/tasks/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const task = await req.tenant.models.Task.findById(req.params.id).populate('projectId');
    if (!task) return res.status(404).json({ error: 'Task not found' });
    
    // Replicate task deletion to other tenants
    if (task.projectId) {
      const projectName = task.projectId.name;
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          const targetProject = await targetModels.Project.findOne({ name: projectName });
          
          if (targetProject) {
            await targetModels.Task.findOneAndDelete({ title: task.title, projectId: targetProject._id });
            
            // Emit deletion to target tenant
            io && io.to(`${tenantId}:project-${targetProject._id}`).emit('task:deleted', { id: task._id.toString() });
          }
        } catch (e) {
          console.warn('Failed to replicate task deletion to tenant', tenantId, e.message);
        }
      }
    }
    
    await req.tenant.models.Task.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Files
app.get('/api/files', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const files = await req.tenant.models.File.find();
    res.json(files.map(f => ({ ...f.toObject(), id: f._id.toString() })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/files', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const file = new req.tenant.models.File(req.body);
    await file.save();
    
    // Replicate file to other tenants if it belongs to a project
    if (file.project) {
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          const targetProject = await targetModels.Project.findOne({ name: file.project });
          
          if (targetProject) {
            const existingFile = await targetModels.File.findOne({ 
              name: file.name, 
              project: file.project 
            });
            if (!existingFile) {
              const replicatedFile = new targetModels.File({
                name: file.name,
                type: file.type,
                size: file.size,
                project: file.project,
                uploadedBy: file.uploadedBy,
                uploadDate: file.uploadDate,
                url: file.url
              });
              await replicatedFile.save();
              
              // Emit to target tenant
              io && io.to(`${tenantId}:project-${targetProject._id}`).emit('file:new', { ...replicatedFile.toObject(), id: replicatedFile._id.toString() });
              io && io.to(`${tenantId}:files`).emit('file:new', { ...replicatedFile.toObject(), id: replicatedFile._id.toString() });
            }
          }
        } catch (e) {
          console.warn('Failed to replicate file to tenant', tenantId, e.message);
        }
      }
    }
    
    // Emit to current tenant
    io && io.to(`${req.tenant.id}:files`).emit('file:new', { ...file.toObject(), id: file._id.toString() });
    
    res.status(201).json({ ...file.toObject(), id: file._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update file metadata (name, project, url, type)
app.put('/api/files/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const updates = req.body || {};
    const file = await req.tenant.models.File.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!file) return res.status(404).json({ error: 'File not found' });
    
    // Replicate file update to other tenants
    if (file.project) {
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          const targetProject = await targetModels.Project.findOne({ name: file.project });
          
          if (targetProject) {
            await targetModels.File.findOneAndUpdate(
              { name: file.name, project: file.project },
              {
                type: file.type,
                size: file.size,
                uploadedBy: file.uploadedBy,
                uploadDate: file.uploadDate,
                url: file.url
              }
            );
            
            // Emit update to target tenant
            io && io.to(`${tenantId}:project-${targetProject._id}`).emit('file:updated', { ...file.toObject(), id: file._id.toString() });
            io && io.to(`${tenantId}:files`).emit('file:updated', { ...file.toObject(), id: file._id.toString() });
          }
        } catch (e) {
          console.warn('Failed to replicate file update to tenant', tenantId, e.message);
        }
      }
    }
    
    // Emit to current tenant
    io && io.to(`${req.tenant.id}:files`).emit('file:updated', { ...file.toObject(), id: file._id.toString() });
    
    res.json({ ...file.toObject(), id: file._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/files/:id', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const file = await req.tenant.models.File.findById(req.params.id);
    if (!file) return res.status(404).json({ error: 'File not found' });
    
    // Replicate file deletion to other tenants
    if (file.project) {
      const tenantIds = await User.distinct('tenantId');
      
      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue;
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId);
          const targetProject = await targetModels.Project.findOne({ name: file.project });
          
          if (targetProject) {
            await targetModels.File.findOneAndDelete({ name: file.name, project: file.project });
            
            // Emit deletion to target tenant
            io && io.to(`${tenantId}:project-${targetProject._id}`).emit('file:deleted', { id: file._id.toString() });
            io && io.to(`${tenantId}:files`).emit('file:deleted', { id: file._id.toString() });
          }
        } catch (e) {
          console.warn('Failed to replicate file deletion to tenant', tenantId, e.message);
        }
      }
    }
    
    await req.tenant.models.File.findByIdAndDelete(req.params.id);
    
    // Emit to current tenant
    io && io.to(`${req.tenant.id}:files`).emit('file:deleted', { id: file._id.toString() });
    
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Messages
app.get('/api/messages', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const messages = await req.tenant.models.Message.find();
    res.json(messages.map(m => ({ ...m.toObject(), id: m._id.toString() })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/messages', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    // If it's a project/channel chat, resolve recipients (team members) and attach to message
    const { chatId, content, user, threadId, type } = req.body;
    if (chatId && (chatId.startsWith('project-') || chatId.startsWith('channel-'))) {
      // determine project id
      const parts = chatId.split('-')
      const projectIdPart = parts.slice(1).join('-')
      try {
        // find team members assigned to this project in this tenant
        const members = await req.tenant.models.TeamMember.find({ projectIds: projectIdPart })
        const recipients = members.map(m => ({ id: m._id.toString(), name: m.name }))
        req.body.recipients = recipients
      } catch (e) {
        console.warn('Could not resolve recipients for chat', chatId, e.message)
      }
    }

    const newMessage = new req.tenant.models.Message(req.body);
    await newMessage.save();

    // After saving locally, if this is a project/channel chat, broadcast to other tenants
    const isProjectChat = chatId && (chatId.startsWith('project-') || chatId.startsWith('channel-'))
    if (isProjectChat) {
      // extract project id part
      const parts = chatId.split('-')
      const projectIdPart = parts.slice(1).join('-')

      let sourceProject = null
      try {
        sourceProject = await req.tenant.models.Project.findById(projectIdPart)
      } catch (e) {
        // ignore
      }

      const projectName = sourceProject ? sourceProject.name : null
      const tenantIds = await User.distinct('tenantId')

      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId)
          let targetProject = null
          if (projectName) {
            targetProject = await targetModels.Project.findOne({ name: projectName })
          }
          if (targetProject) {
            const targetChatId = `project-${targetProject._id}`
            const replicatedMessage = new targetModels.Message({
              content,
              chatId: targetChatId,
              user,
              timestamp: new Date().toLocaleString(),
              read: false,
              threadId: threadId || undefined,
              type: type || 'text'
            })
            await replicatedMessage.save()
            // emit to sockets in target tenant room if any
            try {
              io && io.to(`${tenantId}:project-${targetProject._id}`).emit('message:new', { ...replicatedMessage.toObject(), id: replicatedMessage._id.toString() })
            } catch (e) { console.warn('emit to target tenant failed', e.message) }
          }
        } catch (e) {
          console.warn('Broadcast to tenant failed', tenantId, e.message)
        }
      }
    }

    // Emit to sockets in current tenant for this chat
    try {
      if (chatId) io && io.to(`${req.tenant.id}:${chatId}`).emit('message:new', { ...newMessage.toObject(), id: newMessage._id.toString() })
    } catch (e) { console.warn('emit to current tenant failed', e.message) }

    res.status(201).json({ ...newMessage.toObject(), id: newMessage._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Broadcast project messages to other tenants where a project with the same name exists
app.post('/api/messages/broadcast', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const { chatId, content, user, threadId, type } = req.body;
    if (!chatId) return res.status(400).json({ error: 'chatId is required' });

    // Save message in current tenant first
    const broadcastMessage = new req.tenant.models.Message({ chatId, content, user, threadId, type });
    await broadcastMessage.save();

    // If this is a project chat (project-<id>), attempt to find project name and broadcast
    const isProjectChat = chatId.startsWith('project-') || chatId.startsWith('channel-')
    if (isProjectChat) {
      // get project id from chatId
      const parts = chatId.split('-')
      const projectIdPart = parts.slice(1).join('-')

      // Try to find project in this tenant to get its name
      let sourceProject = null
      try {
        sourceProject = await req.tenant.models.Project.findById(projectIdPart)
      } catch (e) {
        // ignore - could be non-object id or channel-based
      }

      const projectName = sourceProject ? sourceProject.name : null

      // Get list of all tenantIds from central User collection
      const tenantIds = await User.distinct('tenantId')

      for (const tenantId of tenantIds) {
        if (!tenantId || tenantId === req.tenant.id) continue
        try {
          const targetModels = await DatabaseManager.getTenantModels(tenantId)

          // Find matching project in target tenant by name (fallback if name missing skip)
          let targetProject = null
          if (projectName) {
            targetProject = await targetModels.Project.findOne({ name: projectName })
          }

          // If found, create message in target tenant with mapped chatId
          if (targetProject) {
            const targetChatId = `project-${targetProject._id}`
            const replicatedMessage = new targetModels.Message({
              content,
              chatId: targetChatId,
              user,
              timestamp: new Date().toLocaleString(),
              read: false,
              threadId: threadId || undefined,
              type: type || 'text'
            })
            await replicatedMessage.save()
            // Emit to any sockets subscribed to the target tenant:chat room
            try {
              io && io.to(`${tenantId}:${targetChatId}`).emit('message:new', { ...replicatedMessage.toObject(), id: replicatedMessage._id.toString() })
            } catch (e) { console.warn('emit replicated message failed', e.message) }
          }
        } catch (e) {
          console.warn('Broadcast to tenant failed', tenantId, e.message)
        }
      }
    }

    res.status(201).json({ ...broadcastMessage.toObject(), id: broadcastMessage._id.toString() })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// Mark messages in a chat as read
app.put('/api/messages/mark-read', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const { chatId } = req.body;
    if (!chatId) return res.status(400).json({ error: 'chatId is required' });

    const result = await req.tenant.models.Message.updateMany(
      { chatId, read: false },
      { $set: { read: true } }
    );

    res.json({ message: 'Messages marked as read', modifiedCount: result.nModified || result.modifiedCount || 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Project Proposals
app.post('/api/project-proposals/send', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const { projectData, chatId, userName, userInitials } = req.body;
    
    const proposalMessage = new req.tenant.models.Message({
      content: `Project Proposal: ${projectData.name}`,
      chatId,
      type: 'project_proposal',
      projectData: {
        name: projectData.name,
        description: projectData.description,
        deadline: projectData.deadline,
        teamMembers: projectData.teamMembers || []
      },
      user: {
        name: userName,
        initials: userInitials
      }
    });
    
    await proposalMessage.save();
    res.status(201).json({ ...proposalMessage.toObject(), id: proposalMessage._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/project-proposals/:messageId/accept', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const proposalMsg = await req.tenant.models.Message.findById(req.params.messageId);
    if (!proposalMsg) {
      return res.status(404).json({ error: 'Message not found' });
    }

    if (proposalMsg.type !== 'project_proposal') {
      return res.status(400).json({ error: 'This message is not a project proposal' });
    }

    const newProject = new req.tenant.models.Project({
      name: proposalMsg.projectData.name,
      description: proposalMsg.projectData.description,
      deadline: proposalMsg.projectData.deadline,
      teamMembers: proposalMsg.projectData.teamMembers || [],
      status: 'in-progress',
      progress: 0,
      isAccepted: true,
      proposedBy: proposalMsg.user.name
    });

    await newProject.save();
    const populatedProject = await req.tenant.models.Project.findById(newProject._id).populate('teamMembers');

    res.status(201).json({ 
      message: 'Project accepted successfully',
      project: { ...populatedProject.toObject(), id: populatedProject._id.toString() }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/project-proposals/:messageId/reject', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const rejectionMsg = await req.tenant.models.Message.findById(req.params.messageId);
    if (!rejectionMsg) {
      return res.status(404).json({ error: 'Message not found' });
    }

    if (rejectionMsg.type !== 'project_proposal') {
      return res.status(400).json({ error: 'This message is not a project proposal' });
    }

    await req.tenant.models.Message.findByIdAndUpdate(req.params.messageId, { type: 'text' }, { new: true });

    res.json({ message: 'Project proposal rejected' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Notifications
app.get('/api/notifications', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const notifications = await req.tenant.models.Notification.find().sort({ _id: -1 });
    res.json(notifications.map(n => ({ ...n.toObject(), id: n._id.toString() })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/notifications', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const notification = new req.tenant.models.Notification(req.body);
    await notification.save();
    res.status(201).json({ ...notification.toObject(), id: notification._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/notifications/:id/read', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const notification = await req.tenant.models.Notification.findByIdAndUpdate(req.params.id, { read: true }, { new: true });
    if (!notification) return res.status(404).json({ error: 'Notification not found' });
    res.json({ ...notification.toObject(), id: notification._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/notifications', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    await req.tenant.models.Notification.deleteMany({});
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Activities
app.get('/api/activities', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const activities = await req.tenant.models.Activity.find().sort({ _id: -1 });
    res.json(activities.map(a => ({ ...a.toObject(), id: a._id.toString() })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/activities', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const activity = new req.tenant.models.Activity(req.body);
    await activity.save();
    res.status(201).json({ ...activity.toObject(), id: activity._id.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// User Profile
app.get('/api/user-profile', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    let profile = await req.tenant.models.UserProfile.findOne();
    if (!profile) {
      profile = new req.tenant.models.UserProfile({
        name: req.tenant.user.name,
        email: req.tenant.user.email,
        phone: "+1 (555) 123-4567",
        role: req.tenant.user.role,
        bio: "Welcome to your personalized workspace.",
        initials: req.tenant.user.initials,
      });
      await profile.save();
    }
    res.json(profile.toObject());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/user-profile', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    let profile = await req.tenant.models.UserProfile.findOne();
    if (!profile) {
      profile = new req.tenant.models.UserProfile(req.body);
      await profile.save();
    } else {
      profile = await req.tenant.models.UserProfile.findByIdAndUpdate(profile._id, req.body, { new: true });
    }
    res.json(profile.toObject());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Design History Routes
app.get('/api/design-history', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const history = await req.tenant.models.DesignHistory.find().sort({ timestamp: -1 }).limit(50);
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/design-history', requireAuth, tenantMiddleware, async (req, res) => {
  try {
    const historyItem = new req.tenant.models.DesignHistory(req.body);
    await historyItem.save();
    res.status(201).json(historyItem);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create HTTP server and attach socket.io
const httpServer = http.createServer(app);

const io = new IOServer(httpServer, {
  cors: {
    origin: allowedOrigins,
    credentials: true
  }
});

// Simple room strategy: rooms are named `${tenantId}:${chatId}`
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);
  socket.on('subscribe', (payload) => {
    try {
      const { tenantId, chatIds } = payload || {};
      // Log handshake cookies and headers to help diagnose session/tenant mismatches
      console.log('subscribe payload', { tenantId, chatIds });
      console.log('socket handshake headers cookie:', socket.handshake.headers?.cookie);

      if (!tenantId || !chatIds) {
        socket.emit('subscribe:error', { message: 'invalid-subscribe-payload' });
        return;
      }

      const joined = [];
      for (const chatId of chatIds) {
        const room = `${tenantId}:${chatId}`;
        socket.join(room);
        joined.push(room);
      }

      // Confirm back to client what rooms this socket joined
      socket.emit('subscribe:ack', { tenantId, joined });
      console.log('subscribe joined rooms', joined);
    } catch (e) {
      console.warn('socket subscribe error', e.message);
    }
  });

  socket.on('unsubscribe', async (payload) => {
    // determine recipients in target tenant for this project (names in that tenant)
    let targetRecipients = [];
    try {
      const targetMembers = await targetModels.TeamMember.find({ projectIds: targetProject._id });
      targetRecipients = targetMembers.map(m => ({ id: m._id.toString(), name: m.name }));
    } catch (e) {
      console.warn('Failed to load target project members', e.message);
    }

    const replicatedMessage = new targetModels.Message({
      content,
      chatId: targetChatId,
      user,
      timestamp: new Date().toLocaleString(),
      read: false,
      threadId: threadId || undefined,
      type: type || 'text',
      recipients: targetRecipients
    });
  });

  // Allow socket clients to send messages directly via sockets.
  // Payload should include `tenantId`, `chatId`, `content`, `user`, and optional `threadId`/`type`.
  socket.on('message:send', async (payload) => {
    try {
      console.log('socket message:send received', payload && { tenantId: payload.tenantId, chatId: payload.chatId });
      const { tenantId, chatId, content, user, threadId, type } = payload || {};
      if (!tenantId || !chatId || !content) return;

      // Get tenant models for the target tenant where message should be stored
      const tenantModels = await DatabaseManager.getTenantModels(tenantId);

      // If it's a project/channel chat, attempt to resolve recipients (team members)
      let recipients = undefined;
      if (chatId.startsWith('project-') || chatId.startsWith('channel-')) {
        const parts = chatId.split('-');
        const projectIdPart = parts.slice(1).join('-');
        try {
          const members = await tenantModels.TeamMember.find({ projectIds: projectIdPart });
          recipients = members.map(m => ({ id: m._id.toString(), name: m.name }));
        } catch (e) {
          console.warn('Could not resolve recipients for socket chat', chatId, e.message);
        }
      }

      const newMessage = new tenantModels.Message({ chatId, content, user, threadId, type, recipients });
      await newMessage.save();

      // Emit to sockets in that tenant for this chat
      try {
        io && io.to(`${tenantId}:${chatId}`).emit('message:new', { ...newMessage.toObject(), id: newMessage._id.toString() });
      } catch (e) {
        console.warn('emit to tenant room failed', e.message);
      }
    } catch (e) {
      console.warn('socket message:send handler failed', e.message);
    }
  });
});

// Bind to 0.0.0.0 explicitly so both IPv4 and IPv6/localhost variants accept connections
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});