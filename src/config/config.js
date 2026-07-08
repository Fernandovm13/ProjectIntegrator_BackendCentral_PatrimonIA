require('dotenv').config();

const config = {
  port: process.env.PORT || 8080,
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || 'patrimonia_db',
    port: process.env.DB_PORT || 3306,
  },
  jwtSecret: process.env.JWT_SECRET || 'super-secret-patrimonia-key',
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:5000',
};

module.exports = config;
