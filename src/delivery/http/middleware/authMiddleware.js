const jwt = require('jsonwebtoken');
const config = require('../../../config/config');

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ error: 'missing authorization header' });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ error: 'invalid authorization format' });
  }

  const token = parts[1];
  jwt.verify(token, config.jwtSecret, (err, decoded) => {
    if (err) {
      return res.status(401).json({ error: 'invalid or expired token' });
    }
    
    req.userId = decoded.sub;
    req.userRole = decoded.role;
    next();
  });
};

module.exports = authMiddleware;
