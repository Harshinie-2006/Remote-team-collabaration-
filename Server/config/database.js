const mongoose = require('mongoose');

class DatabaseManager {
  constructor() {
    this.connections = new Map();
    this.models = new Map();
  }

  async getConnection(tenantId) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    const connectionKey = `tenant_${tenantId}`;
    
    if (this.connections.has(connectionKey)) {
      return this.connections.get(connectionKey);
    }

    const dbName = `tenant_${tenantId}_db`;
    const connectionString = `mongodb://localhost:27017/${dbName}`;
    
    const connection = mongoose.createConnection(connectionString);
    
    await new Promise((resolve, reject) => {
      connection.on('connected', resolve);
      connection.on('error', reject);
    });

    this.connections.set(connectionKey, connection);
    console.log(`Connected to database: ${dbName}`);
    
    return connection;
  }

  async getTenantModels(tenantId) {
    const modelKey = `models_${tenantId}`;
    
    if (this.models.has(modelKey)) {
      return this.models.get(modelKey);
    }

    const connection = await this.getConnection(tenantId);
    
    // Import the actual mongoose models to get their schemas
    const Project = require('../models/Project');
    const TeamMember = require('../models/TeamMember');
    const Task = require('../models/Task');
    const File = require('../models/File');
    const Message = require('../models/Message');
    const Notification = require('../models/Notification');
    const Activity = require('../models/Activity');
    const UserProfile = require('../models/UserProfile');
    const DesignHistory = require('../models/DesignHistory');

    const models = {
      Project: connection.model('Project', Project.schema),
      TeamMember: connection.model('TeamMember', TeamMember.schema),
      Task: connection.model('Task', Task.schema),
      File: connection.model('File', File.schema),
      Message: connection.model('Message', Message.schema),
      Notification: connection.model('Notification', Notification.schema),
      Activity: connection.model('Activity', Activity.schema),
      UserProfile: connection.model('UserProfile', UserProfile.schema),
      DesignHistory: connection.model('DesignHistory', DesignHistory.schema)
    };

    this.models.set(modelKey, models);
    return models;
  }

  async closeAllConnections() {
    for (const connection of this.connections.values()) {
      await connection.close();
    }
    this.connections.clear();
    this.models.clear();
  }
}

module.exports = new DatabaseManager();