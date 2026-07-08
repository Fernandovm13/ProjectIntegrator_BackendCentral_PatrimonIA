const config = require('./config/config');
const repo = require('./repository/mysqlRepository');
const createApp = require('./app');

// Start server
async function main() {
  try {
    // Test Database connection
    await repo.ping();
    console.log('Successfully connected to MySQL database!');
  } catch (err) {
    console.warn(`Warning: Database ping failed: ${err.message}. Database might not be ready yet.`);
  }

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`PatrimonIA API running on port ${config.port}...`);
  });
}

if (require.main === module) {
  main();
}

module.exports = { main };
