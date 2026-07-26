const express = require('express');
const handlers = require('./handler/handler');
const authMiddleware = require('./middleware/authMiddleware');
const optionalAuthMiddleware = require('./middleware/optionalAuthMiddleware');

const router = express.Router();

// === Public Routes ===
router.post('/auth/register', handlers.register);
router.post('/auth/login', handlers.login);

// Catalogs
router.get('/categories', handlers.listCategories);
router.get('/communities', handlers.listCommunities);
router.get('/topics/popular', handlers.listPopularTopics);

// Public reads with optional user context
router.get('/stories', optionalAuthMiddleware, handlers.listStories);
router.get('/stories/search', optionalAuthMiddleware, handlers.searchStories);
router.get('/stories/featured', optionalAuthMiddleware, handlers.getFeaturedStory);
router.get('/stories/:id', optionalAuthMiddleware, handlers.getStory);
router.get('/events', handlers.listEvents);

// === Protected Routes (require authMiddleware) ===
router.use(authMiddleware);

// Profile
router.get('/users/profile', handlers.profile);
router.patch('/users/profile', handlers.updateProfile);

// Stories
router.post('/stories', handlers.createStory);
router.get('/users/profile/favorites', handlers.listFavoriteStories);
router.get('/users/profile/stories', handlers.listMyStories);
router.post('/stories/:id/favorite', handlers.toggleFavorite);
router.post('/stories/:id/dislike', handlers.toggleDislike);
router.post('/stories/:id/read', handlers.markStoryRead);
router.patch('/stories/:id', handlers.updateStory);
router.delete('/stories/:id', handlers.deleteStory);
router.post('/stories/:id/validate', handlers.validateStory);

// Events
router.post('/events', handlers.createEvent);

// Notifications
router.get('/notifications', handlers.listNotifications);

module.exports = router;
