const DatabaseManager = require('../config/database');
const User = require('../models/User');

const tenantMiddleware = async (req, res, next) => {
  try {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const user = await User.findById(req.session.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const tenantModels = await DatabaseManager.getTenantModels(user.tenantId);
    
    req.tenant = {
      id: user.tenantId,
      models: tenantModels,
      user: user
    };

    next();
  } catch (error) {
    console.error('Tenant middleware error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = tenantMiddleware;