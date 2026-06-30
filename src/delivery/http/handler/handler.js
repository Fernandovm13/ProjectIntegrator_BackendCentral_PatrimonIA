const { authUsecase, storyUsecase, eventUsecase } = require('../../../usecase/usecase');

const handlers = {
  // === Auth Handlers ===
  async register(req, res) {
    try {
      const { username, email, password, role_id, is_premium } = req.body;
      if (!username || !email || !password || !role_id) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const user = await authUsecase.register({
        username,
        email,
        password,
        roleId: role_id,
        isPremium: !!is_premium
      });

      return res.status(201).json(user);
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

      const token = await authUsecase.login({ email, password });
      return res.status(200).json({ token });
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
      return res.status(500).json({ error: err.message });
    }
  },

  async listStories(req, res) {
    try {
      const { status, category_id, community_id } = req.query;
      const stories = await storyUsecase.listStories({
        status,
        categoryId: category_id ? parseInt(category_id, 10) : undefined,
        communityId: community_id ? parseInt(community_id, 10) : undefined
      });
      return res.status(200).json(stories);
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

      const story = await storyUsecase.getStory(storyId);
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
  }
};

module.exports = handlers;
