const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/config');
let repo = require('../repository/mysqlRepository');

function signSession(user) {
  const token = jwt.sign(
    { sub: user.id, role: user.role_name },
    config.jwtSecret,
    { expiresIn: '72h' }
  );

  return { token, user };
}

function normalizeStory(story) {
  if (!story) return story;
  return {
    ...story,
    category: story.category_name ? { id: story.category_id, name: story.category_name } : undefined,
    community: story.community_name ? {
      id: story.community_id,
      name: story.community_name,
      location: story.community_location
    } : undefined,
    author: story.username ? { id: story.user_id, username: story.username } : undefined,
    likes: Number(story.favorites_count || 0),
    favorites_count: Number(story.favorites_count || 0),
    dislikes: Number(story.dislikes_count || 0),
    dislikes_count: Number(story.dislikes_count || 0),
    is_favorite: !!story.is_favorite,
    isFavorite: !!story.is_favorite,
    is_disliked: !!story.is_disliked,
    isDisliked: !!story.is_disliked
  };
}

async function assertStoryWriteAccess(userId, storyId) {
  const [user, story] = await Promise.all([
    repo.getUserById(userId),
    repo.getStoryById(storyId, userId)
  ]);

  if (!user) {
    throw new Error('user not found');
  }
  if (!story) {
    throw new Error('story not found');
  }
  if (user.role_name === 'turista' ||
      (user.role_name !== 'admin' && story.user_id !== userId)) {
    throw new Error('insufficient permissions for story');
  }

  return { user, story };
}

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
    return signSession(user);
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

    const { password_hash, ...safeUser } = user;
    return signSession(safeUser);
  },

  async getProfile(userId) {
    const user = await repo.getUserById(userId);
    if (!user) {
      throw new Error('user not found');
    }
    const stats = await repo.getUserStats(userId);
    return { ...user, ...stats };
  },

  async updateProfile(userId, changes) {
    await repo.updateUser(userId, changes);
    return this.getProfile(userId);
  }
};

const catalogUsecase = {
  async listCategories() {
    return repo.listCategories();
  },

  async listCommunities() {
    return repo.listCommunities();
  },

  async listPopularTopics({ communityId, limit }) {
    return repo.listPopularTopics({ communityId, limit });
  }
};

const storyUsecase = {
  async createStory({ userId, categoryId, communityId, title, contentText, audioUrl, latitude, longitude }) {
    const creator = await repo.getUserById(userId);
    if (!creator || !['admin', 'contribuidor'].includes(creator.role_name)) {
      throw new Error('only guardians can create stories');
    }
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

    return normalizeStory(await repo.getStoryById(storyId, userId));
  },

  async getStory(storyId, userId) {
    const story = await repo.getStoryById(storyId, userId);
    if (!story) {
      throw new Error('story not found');
    }
    return normalizeStory(story);
  },

  async listStories({ userId, status, q, topic, categoryId, communityId, ownerId }) {
    const stories = await repo.listStories({ userId, status, q, topic, categoryId, communityId, ownerId });
    return stories.map(normalizeStory);
  },

  async getFeaturedStory(userId) {
    return normalizeStory(await repo.getFeaturedStory(userId));
  },

  async listFavoriteStories(userId) {
    const stories = await repo.listFavoriteStories(userId);
    return stories.map(normalizeStory);
  },

  async toggleFavorite(userId, storyId) {
    const isFav = await repo.isFavorite(userId, storyId);
    if (isFav) {
      await repo.removeFavorite(userId, storyId);
    } else {
      await repo.removeDislike(userId, storyId);
      await repo.addFavorite(userId, storyId);
    }
    return { isFavorite: !isFav };
  },

  async toggleDislike(userId, storyId) {
    const isDisliked = await repo.isDisliked(userId, storyId);
    if (isDisliked) {
      await repo.removeDislike(userId, storyId);
    } else {
      await repo.removeFavorite(userId, storyId);
      await repo.addDislike(userId, storyId);
    }
    return { isDisliked: !isDisliked, isFavorite: false };
  },

  async markStoryRead(userId, storyId) {
    const story = await repo.getStoryById(storyId, userId);
    if (!story) {
      throw new Error('story not found');
    }
    await repo.markStoryRead(userId, storyId);
  },

  async updateStory({ userId, storyId, changes }) {
    await assertStoryWriteAccess(userId, storyId);

    const allowedChanges = {
      categoryId: changes.category_id,
      communityId: changes.community_id,
      title: changes.title,
      contentText: changes.content_text,
      audioUrl: changes.audio_url,
      latitude: changes.latitude,
      longitude: changes.longitude
    };

    await repo.updateStory(storyId, allowedChanges);
    return normalizeStory(await repo.getStoryById(storyId, userId));
  },

  async deleteStory({ userId, storyId }) {
    await assertStoryWriteAccess(userId, storyId);
    await repo.deleteStory(storyId);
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

const notificationUsecase = {
  async listNotifications(userId) {
    return repo.listNotifications({ userId });
  }
};

function setRepositoryForTests(nextRepo) {
  repo = nextRepo;
}

module.exports = {
  authUsecase,
  catalogUsecase,
  storyUsecase,
  eventUsecase,
  notificationUsecase,
  setRepositoryForTests
};
