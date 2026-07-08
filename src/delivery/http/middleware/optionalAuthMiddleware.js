const jwt = require('jsonwebtoken');
const config = require('../../../config/config');

const optionalAuthMiddleware = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return next();
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return next();
  }

  jwt.verify(parts[1], config.jwtSecret, (err, decoded) => {
    if (!err && decoded) {
      req.userId = decoded.sub;
      req.userRole = decoded.role;
    }
    return next();
  });
};

module.exports = optionalAuthMiddleware;
