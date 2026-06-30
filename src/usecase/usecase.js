const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const repo = require('../repository/mysqlRepository');

const authUsecase = {
  async register({ username, email, password, roleId, isPremium }) {
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = await repo.createUser({
      username,
      email,
      passwordHash,
      roleId,
      isPremium
    });

    const user = await repo.getUserById(userId);
    return user;
  },

  async login({ email, password }) {
    const user = await repo.getUserByEmail(email);
    if (!user) {
      throw new Error('invalid credentials');
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      throw new Error('invalid credentials');
    }

    // Generate JWT
    const token = jwt.sign(
      { sub: user.id, role: user.role_name },
      config.jwtSecret,
      { expiresIn: '72h' }
    );

    return token;
  },

  async getProfile(userId) {
    const user = await repo.getUserById(userId);
    if (!user) {
      throw new Error('user not found');
    }
    return user;
  }
};

const storyUsecase = {
  async createStory({ userId, categoryId, communityId, title, contentText, audioUrl, latitude, longitude }) {
    // 1. Capa 1 de validación (IA en Python)
    let aiConfidenceScore = 0.50; // Fallback score
    let status = 'pending';

    try {
      const response = await fetch(`${config.aiServiceUrl}/ai/analyze-text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: contentText })
      });

      if (response.ok) {
        const data = await response.json();
        aiConfidenceScore = data.confidence_score || 0.50;
        
        // Auto-approve if AI confidence is exceptionally high (e.g., >= 0.90)
        if (aiConfidenceScore >= 0.90) {
          status = 'approved';
        }
      }
    } catch (err) {
      console.warn('Warning: AI Service is offline, continuing with default validation score.', err.message);
    }

    const storyId = await repo.createStory({
      userId,
      categoryId,
      communityId,
      title,
      contentText,
      audioUrl,
      latitude,
      longitude,
      aiConfidenceScore,
      status
    });

    return repo.getStoryById(storyId);
  },

  async getStory(storyId) {
    const story = await repo.getStoryById(storyId);
    if (!story) {
      throw new Error('story not found');
    }
    return story;
  },

  async listStories({ status, categoryId, communityId }) {
    return repo.listStories({ status, categoryId, communityId });
  },

  async toggleFavorite(userId, storyId) {
    const isFav = await repo.isFavorite(userId, storyId);
    if (isFav) {
      await repo.removeFavorite(userId, storyId);
    } else {
      await repo.addFavorite(userId, storyId);
    }
    return { isFavorite: !isFav };
  },

  async validateStory({ userId, storyId, vote, comment }) {
    const validator = await repo.getUserById(userId);
    if (!validator) {
      throw new Error('user not found');
    }

    if (validator.role_name !== 'admin') {
      throw new Error('only admins can validate stories');
    }

    await repo.createValidation({ storyId, userId, vote, comment });

    // Lógica de cálculo de estado de la historia (Capas 2 y 3)
    const { approvals, rejections } = await repo.countValidations(storyId);
    if (approvals - rejections >= 3) {
      await repo.updateStoryStatus(storyId, 'approved');
    } else if (rejections - approvals >= 3) {
      await repo.updateStoryStatus(storyId, 'rejected');
    }

    // Premiar reputación del validador (+1 punto)
    await repo.updateUserReputation(userId, 1);

    return { storyId, vote, comment };
  }
};

const eventUsecase = {
  async createEvent({ userId, title, description, eventDate, location, latitude, longitude }) {
    const creator = await repo.getUserById(userId);
    if (!creator) {
      throw new Error('user not found');
    }

    if (creator.role_name !== 'admin') {
      throw new Error('insufficient permissions to create cultural events');
    }

    const eventId = await repo.createEvent({
      title,
      description,
      eventDate,
      location,
      latitude,
      longitude,
      createdBy: userId
    });

    // Fetch and return created event
    const events = await repo.listEvents();
    return events.find(e => e.id === eventId);
  },

  async listEvents() {
    return repo.listEvents();
  }
};

module.exports = {
  authUsecase,
  storyUsecase,
  eventUsecase
};
