const assert = require('node:assert/strict');
const http = require('node:http');
const { test, beforeEach, afterEach } = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const createApp = require('../src/app');
const config = require('../src/config/config');
const { setRepositoryForTests } = require('../src/usecase/usecase');

function createMockRepository() {
  const users = new Map();
  const favorites = new Set();
  const dislikes = new Set();
  const reads = new Set();
  const deletedStories = new Set();
  const stories = [
    {
      id: 10,
      user_id: 2,
      username: 'Maria',
      category_id: 1,
      category_name: 'Leyendas',
      community_id: 1,
      community_name: 'Suchiapa',
      community_location: 'Region Metropolitana de Chiapas',
      title: 'La memoria del rio',
      content_text: 'Relato comunitario',
      audio_url: null,
      latitude: null,
      longitude: null,
      ai_confidence_score: 0.8,
      status: 'approved',
      created_at: '2026-07-08T00:00:00.000Z'
    }
  ];
  let nextUserId = 8;

  users.set(1, {
    id: 1,
    username: 'Admin',
    email: 'admin@example.com',
    password_hash: bcrypt.hashSync('secret123', 10),
    role_id: 1,
    role_name: 'admin',
    is_premium: true,
    reputation_score: 10,
    created_at: '2026-07-08T00:00:00.000Z'
  });
  users.set(2, {
    id: 2,
    username: 'Maria',
    email: 'maria@example.com',
    password_hash: bcrypt.hashSync('secret123', 10),
    role_id: 3,
    role_name: 'contribuidor',
    is_premium: false,
    reputation_score: 4,
    created_at: '2026-07-08T00:00:00.000Z'
  });
  users.set(7, {
    id: 7,
    username: 'Ana',
    email: 'ana@patrimonia.app',
    password_hash: bcrypt.hashSync('secret123', 10),
    role_id: 2,
    role_name: 'turista',
    is_premium: false,
    reputation_score: 1,
    created_at: '2026-07-08T00:00:00.000Z'
  });

  return {
    lastListStoriesArgs: null,

    async createUser({ username, email, passwordHash, roleId, isPremium }) {
      const id = nextUserId++;
      users.set(id, {
        id,
        username,
        email,
        password_hash: passwordHash,
        role_id: roleId,
        role_name: roleId === 1 ? 'admin' : roleId === 3 ? 'contribuidor' : 'turista',
        is_premium: !!isPremium,
        reputation_score: 0,
        created_at: '2026-07-08T00:00:00.000Z'
      });
      return id;
    },

    async getUserById(id) {
      const user = users.get(Number(id));
      if (!user) return null;
      const { password_hash, ...safeUser } = user;
      return safeUser;
    },

    async getUserByEmail(email) {
      return [...users.values()].find(user => user.email === email) || null;
    },

    async updateUser(userId, changes) {
      const user = users.get(Number(userId));
      if (!user) return;
      if (changes.username) user.username = changes.username;
      if (changes.email) user.email = changes.email;
    },

    async getUserStats(userId) {
      return {
        stories_saved: [...favorites].filter(key => key.startsWith(`${userId}:`)).length,
        storiesSaved: [...favorites].filter(key => key.startsWith(`${userId}:`)).length,
        stories_read: [...reads].filter(key => key.startsWith(`${userId}:`)).length,
        storiesRead: [...reads].filter(key => key.startsWith(`${userId}:`)).length,
        communities: 1,
        stories_created: stories.filter(story => story.user_id === Number(userId) && !deletedStories.has(story.id)).length,
        storiesCreated: stories.filter(story => story.user_id === Number(userId) && !deletedStories.has(story.id)).length
      };
    },

    async listCategories() {
      return [
        { id: 1, name: 'Leyendas', description: 'Relatos orales' },
        { id: 2, name: 'Fiestas', description: 'Celebraciones comunitarias' }
      ];
    },

    async listCommunities() {
      return [
        { id: 1, name: 'Suchiapa', location: 'Region Metropolitana de Chiapas', memory_count: 4 },
        { id: 2, name: 'Chamula', location: 'Altos de Chiapas', memory_count: 2 }
      ];
    },

    async listPopularTopics() {
      return [
        { name: 'Danza tradicional', memory_count: 3, category_id: 1, category_name: 'Leyendas' },
        { name: 'Milpa sagrada', memory_count: 2, category_id: 3, category_name: 'Rituales' }
      ];
    },

    async listStories(args) {
      this.lastListStoriesArgs = args;
      return stories
        .filter(story => !deletedStories.has(story.id))
        .filter(story => !args.q || story.title.toLowerCase().includes(args.q.toLowerCase()) || story.content_text.toLowerCase().includes(args.q.toLowerCase()))
        .filter(story => !args.ownerId || story.user_id === args.ownerId)
        .filter(story => !args.favoriteUserId || favorites.has(`${args.favoriteUserId}:${story.id}`))
        .map(story => {
          const isFavorite = args.userId ? favorites.has(`${args.userId}:${story.id}`) : false;
          return {
            ...story,
            favorites_count: [...favorites].filter(key => key.endsWith(`:${story.id}`)).length,
            is_favorite: isFavorite,
            dislikes_count: [...dislikes].filter(key => key.endsWith(`:${story.id}`)).length,
            is_disliked: args.userId ? dislikes.has(`${args.userId}:${story.id}`) : false
          };
        });
    },

    async getFeaturedStory(userId) {
      const listed = await this.listStories({ userId, status: 'approved' });
      return listed.sort((a, b) => b.favorites_count - a.favorites_count)[0] || null;
    },

    async getStoryById(id, userId) {
      const stories = await this.listStories({ userId });
      return stories.find(story => story.id === Number(id)) || null;
    },

    async isFavorite(userId, storyId) {
      return favorites.has(`${userId}:${storyId}`);
    },

    async addFavorite(userId, storyId) {
      favorites.add(`${userId}:${storyId}`);
    },

    async removeFavorite(userId, storyId) {
      favorites.delete(`${userId}:${storyId}`);
    },

    async isDisliked(userId, storyId) {
      return dislikes.has(`${userId}:${storyId}`);
    },

    async addDislike(userId, storyId) {
      dislikes.add(`${userId}:${storyId}`);
    },

    async removeDislike(userId, storyId) {
      dislikes.delete(`${userId}:${storyId}`);
    },

    async listFavoriteStories(userId) {
      return this.listStories({ userId, favoriteUserId: userId });
    },

    async markStoryRead(userId, storyId) {
      reads.add(`${userId}:${storyId}`);
    },

    async updateStory(storyId, changes) {
      const story = stories.find(item => item.id === Number(storyId));
      if (!story) return;
      if (changes.title !== undefined) story.title = changes.title;
      if (changes.contentText !== undefined) story.content_text = changes.contentText;
      if (changes.categoryId !== undefined) story.category_id = changes.categoryId;
      if (changes.communityId !== undefined) story.community_id = changes.communityId;
      if (changes.audioUrl !== undefined) story.audio_url = changes.audioUrl;
      if (changes.latitude !== undefined) story.latitude = changes.latitude;
      if (changes.longitude !== undefined) story.longitude = changes.longitude;
    },

    async deleteStory(storyId) {
      deletedStories.add(Number(storyId));
    },

    async listEvents() {
      return [
        {
          id: 3,
          title: 'Fiesta comunitaria',
          description: 'Encuentro cultural',
          event_date: '2026-08-01T18:00:00.000Z',
          location: 'Suchiapa',
          created_by: 1,
          username: 'Admin'
        }
      ];
    },

    async listNotifications() {
      return [
        {
          id: 'story-10',
          type: 'story',
          title: 'Nueva memoria comunitaria',
          message: 'La memoria del rio',
          story_id: 10,
          event_id: null
        }
      ];
    },

    async getUserForAssertions(email) {
      return [...users.values()].find(user => user.email === email);
    }
  };
}

async function startServer(repo) {
  setRepositoryForTests(repo);
  const app = createApp();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

async function request(baseUrl, method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : {}
  };
}

let serverContext;

beforeEach(async () => {
  const repo = createMockRepository();
  serverContext = { repo, ...(await startServer(repo)) };
});

afterEach(async () => {
  await serverContext.close();
});

test('register returns an authenticated session for the mobile app', async () => {
  const response = await request(serverContext.baseUrl, 'POST', '/auth/register', {
    username: 'Ana',
    email: 'ana@example.com',
    password: 'secret123',
    role_id: 3,
    is_premium: false
  });

  assert.equal(response.status, 201);
  assert.equal(typeof response.body.token, 'string');
  assert.equal(response.body.user.email, 'ana@example.com');
  assert.equal(response.body.user.role_name, 'contribuidor');

  const stored = await serverContext.repo.getUserForAssertions('ana@example.com');
  assert.equal(await bcrypt.compare('secret123', stored.password_hash), true);
});

test('catalog endpoints expose categories and communities from the repository', async () => {
  const categories = await request(serverContext.baseUrl, 'GET', '/categories');
  const communities = await request(serverContext.baseUrl, 'GET', '/communities');
  const topics = await request(serverContext.baseUrl, 'GET', '/topics/popular');

  assert.equal(categories.status, 200);
  assert.equal(categories.body[0].name, 'Leyendas');
  assert.equal(communities.status, 200);
  assert.equal(communities.body[0].memory_count, 4);
  assert.equal(topics.status, 200);
  assert.equal(topics.body[0].name, 'Danza tradicional');
});

test('stories can be listed publicly and are normalized for the mobile model', async () => {
  const response = await request(serverContext.baseUrl, 'GET', '/stories');

  assert.equal(response.status, 200);
  assert.equal(response.body[0].title, 'La memoria del rio');
  assert.deepEqual(response.body[0].category, { id: 1, name: 'Leyendas' });
  assert.equal(response.body[0].community.name, 'Suchiapa');
  assert.equal(response.body[0].isFavorite, false);
  assert.equal(serverContext.repo.lastListStoriesArgs.userId, undefined);
});

test('stories include favorite state when an optional token is present', async () => {
  const token = jwt.sign({ sub: 7, role: 'turista' }, config.jwtSecret, { expiresIn: '1h' });
  await request(serverContext.baseUrl, 'POST', '/stories/10/favorite', null, token);

  const response = await request(serverContext.baseUrl, 'GET', '/stories', null, token);

  assert.equal(response.status, 200);
  assert.equal(response.body[0].isFavorite, true);
  assert.equal(response.body[0].likes, 1);
  assert.equal(serverContext.repo.lastListStoriesArgs.userId, 7);
});

test('stories support search query and authenticated profile collections', async () => {
  const token = jwt.sign({ sub: 7, role: 'turista' }, config.jwtSecret, { expiresIn: '1h' });
  await request(serverContext.baseUrl, 'POST', '/stories/10/favorite', null, token);

  const search = await request(serverContext.baseUrl, 'GET', '/stories?q=rio');
  const capturedSearchQuery = serverContext.repo.lastListStoriesArgs.q;
  const favorites = await request(serverContext.baseUrl, 'GET', '/users/profile/favorites', null, token);
  const profile = await request(serverContext.baseUrl, 'GET', '/users/profile', null, token);

  assert.equal(search.status, 200);
  assert.equal(search.body[0].title, 'La memoria del rio');
  assert.equal(capturedSearchQuery, 'rio');
  assert.equal(favorites.status, 200);
  assert.equal(favorites.body[0].isFavorite, true);
  assert.equal(profile.status, 200);
  assert.equal(profile.body.storiesSaved, 1);
});

test('search, featured and dislike endpoints expose the mobile interactions', async () => {
  const token = jwt.sign({ sub: 7, role: 'turista' }, config.jwtSecret, { expiresIn: '1h' });
  await request(serverContext.baseUrl, 'POST', '/stories/10/favorite', null, token);

  const search = await request(serverContext.baseUrl, 'GET', '/stories/search?q=rio', null, token);
  const featured = await request(serverContext.baseUrl, 'GET', '/stories/featured', null, token);
  const dislike = await request(serverContext.baseUrl, 'POST', '/stories/10/dislike', null, token);
  const story = await request(serverContext.baseUrl, 'GET', '/stories/10', null, token);

  assert.equal(search.status, 200);
  assert.equal(featured.body.id, 10);
  assert.equal(dislike.body.isDisliked, true);
  assert.equal(story.body.isDisliked, true);
  assert.equal(story.body.isFavorite, false);
});

test('authenticated users can update their profile', async () => {
  const token = jwt.sign({ sub: 7, role: 'turista' }, config.jwtSecret, { expiresIn: '1h' });
  const response = await request(serverContext.baseUrl, 'PATCH', '/users/profile', {
    username: 'Ana Actualizada',
    email: 'ana.nueva@patrimonia.app'
  }, token);

  assert.equal(response.status, 200);
  assert.equal(response.body.username, 'Ana Actualizada');
  assert.equal(response.body.email, 'ana.nueva@patrimonia.app');
});

test('authenticated users can mark reads and owners can update their stories', async () => {
  const ownerToken = jwt.sign({ sub: 2, role: 'contribuidor' }, config.jwtSecret, { expiresIn: '1h' });

  const read = await request(serverContext.baseUrl, 'POST', '/stories/10/read', null, ownerToken);
  const update = await request(serverContext.baseUrl, 'PATCH', '/stories/10', {
    title: 'La memoria del rio actualizada',
    content_text: 'Relato comunitario actualizado'
  }, ownerToken);
  const profile = await request(serverContext.baseUrl, 'GET', '/users/profile', null, ownerToken);

  assert.equal(read.status, 200);
  assert.equal(read.body.isRead, true);
  assert.equal(update.status, 200);
  assert.equal(update.body.title, 'La memoria del rio actualizada');
  assert.equal(update.body.content_text, 'Relato comunitario actualizado');
  assert.equal(profile.body.storiesRead, 1);
});

test('non owners cannot update stories, admins can delete them', async () => {
  const touristToken = jwt.sign({ sub: 7, role: 'turista' }, config.jwtSecret, { expiresIn: '1h' });
  const adminToken = jwt.sign({ sub: 1, role: 'admin' }, config.jwtSecret, { expiresIn: '1h' });

  const forbidden = await request(serverContext.baseUrl, 'PATCH', '/stories/10', {
    title: 'Cambio no permitido'
  }, touristToken);
  const deleted = await request(serverContext.baseUrl, 'DELETE', '/stories/10', null, adminToken);
  const afterDelete = await request(serverContext.baseUrl, 'GET', '/stories');

  assert.equal(forbidden.status, 403);
  assert.equal(deleted.status, 204);
  assert.equal(afterDelete.body.length, 0);
});

test('notifications remain protected and return repository-backed data', async () => {
  const withoutToken = await request(serverContext.baseUrl, 'GET', '/notifications');
  assert.equal(withoutToken.status, 401);

  const token = jwt.sign({ sub: 7, role: 'turista' }, config.jwtSecret, { expiresIn: '1h' });
  const withToken = await request(serverContext.baseUrl, 'GET', '/notifications', null, token);

  assert.equal(withToken.status, 200);
  assert.equal(withToken.body[0].type, 'story');
});
