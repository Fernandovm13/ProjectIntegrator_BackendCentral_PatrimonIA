const { authUsecase, catalogUsecase, storyUsecase, eventUsecase, notificationUsecase } = require('../../../usecase/usecase');

const handlers = {
  // === Auth Handlers ===
  async register(req, res) {
    try {
      const { username, email, password, role_id, is_premium } = req.body;
      if (!username || !email || !password || !role_id) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const session = await authUsecase.register({
        username,
        email,
        password,
        roleId: role_id,
        isPremium: !!is_premium
      });

      return res.status(201).json(session);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async login(req, res) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const session = await authUsecase.login({ email, password });
      return res.status(200).json(session);
    } catch (err) {
      return res.status(401).json({ error: err.message });
    }
  },

  async profile(req, res) {
    try {
      const profile = await authUsecase.getProfile(req.userId);
      return res.status(200).json(profile);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async updateProfile(req, res) {
    try {
      const { username, email } = req.body;
      if (!username && !email) {
        return res.status(400).json({ error: 'Provide username or email' });
      }
      const profile = await authUsecase.updateProfile(req.userId, {
        username,
        email
      });
      return res.status(200).json(profile);
    } catch (err) {
      const status = err.code === 'ER_DUP_ENTRY' ? 409 : 500;
      return res.status(status).json({ error: err.message });
    }
  },

  // === Catalog Handlers ===
  async listCategories(req, res) {
    try {
      const categories = await catalogUsecase.listCategories();
      return res.status(200).json(categories);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async listCommunities(req, res) {
    try {
      const communities = await catalogUsecase.listCommunities();
      return res.status(200).json(communities);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async listPopularTopics(req, res) {
    try {
      const { community_id, limit } = req.query;
      const topics = await catalogUsecase.listPopularTopics({
        communityId: community_id ? parseInt(community_id, 10) : undefined,
        limit: limit ? parseInt(limit, 10) : undefined
      });
      return res.status(200).json(topics);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  // === Story Handlers ===
  async createStory(req, res) {
    try {
      const { category_id, community_id, title, content_text, audio_url, latitude, longitude } = req.body;
      if (!title || !content_text || !category_id || !community_id) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const story = await storyUsecase.createStory({
        userId: req.userId,
        categoryId: category_id,
        communityId: community_id,
        title,
        contentText: content_text,
        audioUrl: audio_url,
        latitude,
        longitude
      });

      return res.status(201).json(story);
    } catch (err) {
      const status = err.message.includes('only guardians') ? 403 : 500;
      return res.status(status).json({ error: err.message });
    }
  },

  async listStories(req, res) {
    try {
      const { status, category_id, community_id, q, topic, mine } = req.query;
      const stories = await storyUsecase.listStories({
        userId: req.userId,
        status,
        q,
        topic,
        categoryId: category_id ? parseInt(category_id, 10) : undefined,
        communityId: community_id ? parseInt(community_id, 10) : undefined,
        ownerId: mine === 'true' ? req.userId : undefined
      });
      return res.status(200).json(stories);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async searchStories(req, res) {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) {
      return res.status(400).json({ error: 'Search query is required' });
    }
    return handlers.listStories(req, res);
  },

  async getFeaturedStory(req, res) {
    try {
      const story = await storyUsecase.getFeaturedStory(req.userId);
      if (!story) return res.status(404).json({ error: 'No featured story found' });
      return res.status(200).json(story);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async getStory(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }

      const story = await storyUsecase.getStory(storyId, req.userId);
      return res.status(200).json(story);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  },

  async toggleFavorite(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }

      const result = await storyUsecase.toggleFavorite(req.userId, storyId);
      return res.status(200).json({ message: 'Favorite status toggled successfully', ...result });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async toggleDislike(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }
      const result = await storyUsecase.toggleDislike(req.userId, storyId);
      return res.status(200).json(result);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async markStoryRead(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }

      await storyUsecase.markStoryRead(req.userId, storyId);
      return res.status(200).json({ storyId, isRead: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async updateStory(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }

      const story = await storyUsecase.updateStory({
        userId: req.userId,
        storyId,
        changes: req.body
      });
      return res.status(200).json(story);
    } catch (err) {
      const status = err.message.includes('permission') ? 403 : 500;
      return res.status(status).json({ error: err.message });
    }
  },

  async deleteStory(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }

      await storyUsecase.deleteStory({ userId: req.userId, storyId });
      return res.status(204).send();
    } catch (err) {
      const status = err.message.includes('permission') ? 403 : 500;
      return res.status(status).json({ error: err.message });
    }
  },

  async listFavoriteStories(req, res) {
    try {
      const stories = await storyUsecase.listFavoriteStories(req.userId);
      return res.status(200).json(stories);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async listMyStories(req, res) {
    try {
      const stories = await storyUsecase.listStories({
        userId: req.userId,
        ownerId: req.userId
      });
      return res.status(200).json(stories);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async validateStory(req, res) {
    try {
      const storyId = parseInt(req.params.id, 10);
      if (isNaN(storyId)) {
        return res.status(400).json({ error: 'Invalid story ID' });
      }

      const { vote, comment } = req.body;
      if (vote !== 'approve' && vote !== 'reject') {
        return res.status(400).json({ error: "Vote must be either 'approve' or 'reject'" });
      }

      const val = await storyUsecase.validateStory({
        userId: req.userId,
        storyId,
        vote,
        comment
      });

      return res.status(200).json(val);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  // === Event Handlers ===
  async createEvent(req, res) {
    try {
      const { title, description, event_date, location, latitude, longitude } = req.body;
      if (!title || !description || !event_date || !location) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      // Check date format
      const eventDate = new Date(event_date);
      if (isNaN(eventDate.getTime())) {
        return res.status(400).json({ error: "Invalid date format. Use 'YYYY-MM-DD HH:MM:SS'" });
      }

      const event = await eventUsecase.createEvent({
        userId: req.userId,
        title,
        description,
        eventDate,
        location,
        latitude,
        longitude
      });

      return res.status(201).json(event);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  async listEvents(req, res) {
    try {
      const events = await eventUsecase.listEvents();
      return res.status(200).json(events);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  },

  // === Notification Handlers ===
  async listNotifications(req, res) {
    try {
      const notifications = await notificationUsecase.listNotifications(req.userId);
      return res.status(200).json(notifications);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
};

module.exports = handlers;
