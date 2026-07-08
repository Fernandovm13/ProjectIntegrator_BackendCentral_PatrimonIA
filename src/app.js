const express = require('express');
const cors = require('cors');
const router = require('./delivery/http/router');

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use('/api', router);

  return app;
}

module.exports = createApp;
