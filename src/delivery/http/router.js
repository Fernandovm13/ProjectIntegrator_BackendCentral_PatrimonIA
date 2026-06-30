const express = require('express');
const handlers = require('./handler/handler');
const authMiddleware = require('./middleware/authMiddleware');

const router = express.Router();

// === Public Routes ===
router.post('/auth/register', handlers.register);
router.post('/auth/login', handlers.login);

// === Protected Routes (require authMiddleware) ===
router.use(authMiddleware);

// Profile
router.get('/users/profile', handlers.profile);

// Stories
router.post('/stories', handlers.createStory);
router.get('/stories', handlers.listStories);
router.get('/stories/:id', handlers.getStory);
router.post('/stories/:id/favorite', handlers.toggleFavorite);
router.post('/stories/:id/validate', handlers.validateStory);

// Events
router.post('/events', handlers.createEvent);
router.get('/events', handlers.listEvents);

module.exports = router;
