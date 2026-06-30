const express = require('express');
const cors = require('cors');
const config = require('./config/config');
const router = require('./delivery/http/router');
const repo = require('./repository/mysqlRepository');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Routes
app.use('/api', router);

// Start server
async function main() {
  try {
    // Test Database connection
    await repo.ping();
    console.log('Successfully connected to MySQL database!');
  } catch (err) {
    console.warn(`Warning: Database ping failed: ${err.message}. Database might not be ready yet.`);
  }

  app.listen(config.port, () => {
    console.log(`PatrimonIA API running on port ${config.port}...`);
  });
}

main();
