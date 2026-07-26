const mysql = require('mysql2/promise');
const config = require('../config/config');

// Create MySQL connection pool
const pool = mysql.createPool({
  host: config.db.host,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  port: config.db.port,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

const mysqlRepository = {
  // === Users ===
  async createUser({ username, email, passwordHash, roleId, isPremium }) {
    const query = `INSERT INTO users (username, email, password_hash, role_id, is_premium) VALUES (?, ?, ?, ?, ?)`;
    const [result] = await pool.execute(query, [username, email, passwordHash, roleId, isPremium ? 1 : 0]);
    return result.insertId;
  },

  async getUserByEmail(email) {
    const query = `
      SELECT u.id, u.username, u.email, u.password_hash, u.role_id, r.name as role_name, u.is_premium, u.reputation_score, u.created_at
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.email = ?`;
    const [rows] = await pool.execute(query, [email]);
    if (rows.length === 0) return null;
    const u = rows[0];
    u.is_premium = !!u.is_premium;
    return u;
  },

  async getUserById(id) {
    const query = `
      SELECT u.id, u.username, u.email, u.role_id, r.name as role_name, u.is_premium, u.reputation_score, u.created_at
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?`;
    const [rows] = await pool.execute(query, [id]);
    if (rows.length === 0) return null;
    const u = rows[0];
    u.is_premium = !!u.is_premium;
    return u;
  },

  async getUserStats(userId) {
    const query = `
      SELECT
        (SELECT COUNT(*) FROM favorites WHERE user_id = ?) as stories_saved,
        (SELECT COUNT(*) FROM story_reads WHERE user_id = ?) as stories_read,
        (SELECT COUNT(DISTINCT community_id) FROM stories WHERE user_id = ?) as communities,
        (SELECT COUNT(*) FROM stories WHERE user_id = ?) as stories_created`;
    const [rows] = await pool.execute(query, [userId, userId, userId, userId]);
    const stats = rows[0] || {};
    return {
      stories_saved: Number(stats.stories_saved || 0),
      storiesSaved: Number(stats.stories_saved || 0),
      stories_read: Number(stats.stories_read || 0),
      storiesRead: Number(stats.stories_read || 0),
      communities: Number(stats.communities || 0),
      stories_created: Number(stats.stories_created || 0),
      storiesCreated: Number(stats.stories_created || 0)
    };
  },

  async updateUser(userId, { username, email }) {
    const fields = [];
    const args = [];
    if (typeof username === 'string' && username.trim()) {
      fields.push('username = ?');
      args.push(username.trim());
    }
    if (typeof email === 'string' && email.trim()) {
      fields.push('email = ?');
      args.push(email.trim().toLowerCase());
    }
    if (fields.length === 0) return;
    args.push(userId);
    await pool.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, args);
  },

  async updateUserReputation(userId, delta) {
    const query = `UPDATE users SET reputation_score = reputation_score + ? WHERE id = ?`;
    await pool.execute(query, [delta, userId]);
  },

  // === Catalogs ===
  async listCategories() {
    const query = `
      SELECT id, name, description, created_at
      FROM categories
      ORDER BY name ASC`;
    const [rows] = await pool.execute(query);
    return rows;
  },

  async listCommunities() {
    const query = `
      SELECT
        com.id,
        com.name,
        com.location,
        com.created_at,
        COUNT(s.id) as memory_count
      FROM communities com
      LEFT JOIN stories s ON s.community_id = com.id
      GROUP BY com.id, com.name, com.location, com.created_at
      ORDER BY com.name ASC`;
    const [rows] = await pool.execute(query);
    return rows.map(row => ({ ...row, memory_count: Number(row.memory_count || 0) }));
  },

  async listPopularTopics({ communityId, limit }) {
    let query = `
      SELECT
        st.topic as name,
        COUNT(DISTINCT st.story_id) as memory_count,
        MIN(cat.id) as category_id,
        MIN(cat.name) as category_name,
        MIN(com.id) as community_id,
        MIN(com.name) as community_name
      FROM story_topics st
      JOIN stories s ON s.id = st.story_id
      JOIN categories cat ON cat.id = s.category_id
      JOIN communities com ON com.id = s.community_id
      WHERE s.status = 'approved'`;
    const args = [];

    if (communityId) {
      query += " AND s.community_id = ?";
      args.push(communityId);
    }

    query += " GROUP BY st.topic ORDER BY memory_count DESC, st.topic ASC LIMIT ?";
    args.push(limit && limit > 0 ? limit : 12);

    const [rows] = await pool.execute(query, args);
    return rows.map(row => ({
      ...row,
      memory_count: Number(row.memory_count || 0)
    }));
  },

  // === Stories ===
  async createStory({ userId, categoryId, communityId, title, contentText, audioUrl, latitude, longitude, aiConfidenceScore, status }) {
    const query = `INSERT INTO stories (user_id, category_id, community_id, title, content_text, audio_url, latitude, longitude, ai_confidence_score, status) 
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const [result] = await pool.execute(query, [
      userId, categoryId, communityId, title, contentText, audioUrl || null, latitude || null, longitude || null, aiConfidenceScore, status
    ]);
    return result.insertId;
  },

  async getStoryById(id, userId) {
    const query = `
      SELECT
        s.id, s.user_id, u.username, s.category_id, cat.name as category_name,
        s.community_id, com.name as community_name, com.location as community_location,
        s.title, s.content_text, s.audio_url, s.latitude, s.longitude,
        s.ai_confidence_score, s.status, s.created_at,
        COUNT(DISTINCT fav_all.user_id) as favorites_count,
        MAX(CASE WHEN fav_user.user_id IS NULL THEN 0 ELSE 1 END) as is_favorite,
        COUNT(DISTINCT dislike_all.user_id) as dislikes_count,
        MAX(CASE WHEN dislike_user.user_id IS NULL THEN 0 ELSE 1 END) as is_disliked
      FROM stories s
      JOIN users u ON s.user_id = u.id
      JOIN categories cat ON s.category_id = cat.id
      JOIN communities com ON s.community_id = com.id
      LEFT JOIN favorites fav_all ON fav_all.story_id = s.id
      LEFT JOIN favorites fav_user ON fav_user.story_id = s.id AND fav_user.user_id = ?
      LEFT JOIN story_dislikes dislike_all ON dislike_all.story_id = s.id
      LEFT JOIN story_dislikes dislike_user ON dislike_user.story_id = s.id AND dislike_user.user_id = ?
      WHERE s.id = ?
      GROUP BY s.id, s.user_id, u.username, s.category_id, cat.name, s.community_id, com.name, com.location, s.title, s.content_text, s.audio_url, s.latitude, s.longitude, s.ai_confidence_score, s.status, s.created_at`;
    const [rows] = await pool.execute(query, [userId || 0, userId || 0, id]);
    if (rows.length === 0) return null;
    return {
      ...rows[0],
      favorites_count: Number(rows[0].favorites_count || 0),
      is_favorite: !!rows[0].is_favorite,
      dislikes_count: Number(rows[0].dislikes_count || 0),
      is_disliked: !!rows[0].is_disliked
    };
  },

  async listStories({ userId, status, q, topic, categoryId, communityId, ownerId, favoriteUserId }) {
    let query = `
      SELECT
        s.id, s.user_id, u.username, s.category_id, cat.name as category_name,
        s.community_id, com.name as community_name, com.location as community_location,
        s.title, s.content_text, s.audio_url, s.latitude, s.longitude,
        s.ai_confidence_score, s.status, s.created_at,
        COUNT(DISTINCT fav_all.user_id) as favorites_count,
        MAX(CASE WHEN fav_user.user_id IS NULL THEN 0 ELSE 1 END) as is_favorite,
        COUNT(DISTINCT dislike_all.user_id) as dislikes_count,
        MAX(CASE WHEN dislike_user.user_id IS NULL THEN 0 ELSE 1 END) as is_disliked
      FROM stories s
      JOIN users u ON s.user_id = u.id
      JOIN categories cat ON s.category_id = cat.id
      JOIN communities com ON s.community_id = com.id
      LEFT JOIN favorites fav_all ON fav_all.story_id = s.id
      LEFT JOIN favorites fav_user ON fav_user.story_id = s.id AND fav_user.user_id = ?
      LEFT JOIN story_dislikes dislike_all ON dislike_all.story_id = s.id
      LEFT JOIN story_dislikes dislike_user ON dislike_user.story_id = s.id AND dislike_user.user_id = ?
      WHERE 1=1`;
    const args = [userId || 0, userId || 0];

    if (status) {
      query += " AND s.status = ?";
      args.push(status);
    }
    if (q) {
      query += " AND (s.title LIKE ? OR s.content_text LIKE ? OR cat.name LIKE ? OR com.name LIKE ? OR u.username LIKE ? OR EXISTS (SELECT 1 FROM story_topics search_topic WHERE search_topic.story_id = s.id AND search_topic.topic LIKE ?))";
      const like = `%${q}%`;
      args.push(like, like, like, like, like, like);
    }
    if (topic) {
      query += " AND EXISTS (SELECT 1 FROM story_topics topic_filter WHERE topic_filter.story_id = s.id AND topic_filter.topic = ?)";
      args.push(topic);
    }
    if (categoryId) {
      query += " AND s.category_id = ?";
      args.push(categoryId);
    }
    if (communityId) {
      query += " AND s.community_id = ?";
      args.push(communityId);
    }
    if (ownerId) {
      query += " AND s.user_id = ?";
      args.push(ownerId);
    }
    if (favoriteUserId) {
      query += " AND EXISTS (SELECT 1 FROM favorites fav_filter WHERE fav_filter.story_id = s.id AND fav_filter.user_id = ?)";
      args.push(favoriteUserId);
    }

    query += " GROUP BY s.id, s.user_id, u.username, s.category_id, cat.name, s.community_id, com.name, com.location, s.title, s.content_text, s.audio_url, s.latitude, s.longitude, s.ai_confidence_score, s.status, s.created_at";
    query += " ORDER BY s.created_at DESC";
    const [rows] = await pool.execute(query, args);
    return rows.map(row => ({
      ...row,
      favorites_count: Number(row.favorites_count || 0),
      is_favorite: !!row.is_favorite,
      dislikes_count: Number(row.dislikes_count || 0),
      is_disliked: !!row.is_disliked
    }));
  },

  async getFeaturedStory(userId) {
    const stories = await this.listStories({ userId, status: 'approved' });
    stories.sort((a, b) =>
      Number(b.favorites_count || 0) - Number(a.favorites_count || 0) ||
      new Date(b.created_at) - new Date(a.created_at)
    );
    return stories[0] || null;
  },

  async updateStoryStatus(storyId, status) {
    const query = `UPDATE stories SET status = ? WHERE id = ?`;
    await pool.execute(query, [status, storyId]);
  },

  async updateStory(storyId, changes) {
    const fields = [];
    const args = [];
    const mapping = {
      categoryId: 'category_id',
      communityId: 'community_id',
      title: 'title',
      contentText: 'content_text',
      audioUrl: 'audio_url',
      latitude: 'latitude',
      longitude: 'longitude'
    };

    for (const [key, column] of Object.entries(mapping)) {
      if (Object.prototype.hasOwnProperty.call(changes, key) && changes[key] !== undefined) {
        fields.push(`${column} = ?`);
        args.push(changes[key]);
      }
    }

    if (fields.length === 0) {
      return;
    }

    args.push(storyId);
    await pool.execute(`UPDATE stories SET ${fields.join(', ')} WHERE id = ?`, args);
  },

  async deleteStory(storyId) {
    await pool.execute(`DELETE FROM stories WHERE id = ?`, [storyId]);
  },

  // === Validations ===
  async createValidation({ storyId, userId, vote, comment }) {
    const query = `INSERT INTO validations (story_id, user_id, vote, comment) VALUES (?, ?, ?, ?)`;
    const [result] = await pool.execute(query, [storyId, userId, vote, comment || null]);
    return result.insertId;
  },

  async getValidationsByStory(storyId) {
    const query = `
      SELECT v.id, v.story_id, v.user_id, u.username, v.vote, v.comment, v.created_at
      FROM validations v
      JOIN users u ON v.user_id = u.id
      WHERE v.story_id = ?`;
    const [rows] = await pool.execute(query, [storyId]);
    return rows;
  },

  async countValidations(storyId) {
    const query = `
      SELECT 
        SUM(CASE WHEN vote = 'approve' THEN 1 ELSE 0 END) as approvals,
        SUM(CASE WHEN vote = 'reject' THEN 1 ELSE 0 END) as rejections
      FROM validations WHERE story_id = ?`;
    const [rows] = await pool.execute(query, [storyId]);
    const approvals = parseInt(rows[0].approvals || 0, 10);
    const rejections = parseInt(rows[0].rejections || 0, 10);
    return { approvals, rejections };
  },

  // === Favorites ===
  async addFavorite(userId, storyId) {
    const query = `INSERT IGNORE INTO favorites (user_id, story_id) VALUES (?, ?)`;
    await pool.execute(query, [userId, storyId]);
  },

  async removeFavorite(userId, storyId) {
    const query = `DELETE FROM favorites WHERE user_id = ? AND story_id = ?`;
    await pool.execute(query, [userId, storyId]);
  },

  async addDislike(userId, storyId) {
    await pool.execute(
      `INSERT IGNORE INTO story_dislikes (user_id, story_id) VALUES (?, ?)`,
      [userId, storyId]
    );
  },

  async removeDislike(userId, storyId) {
    await pool.execute(
      `DELETE FROM story_dislikes WHERE user_id = ? AND story_id = ?`,
      [userId, storyId]
    );
  },

  async isDisliked(userId, storyId) {
    const [rows] = await pool.execute(
      `SELECT COUNT(*) as count FROM story_dislikes WHERE user_id = ? AND story_id = ?`,
      [userId, storyId]
    );
    return rows[0].count > 0;
  },

  async isFavorite(userId, storyId) {
    const query = `SELECT COUNT(*) as count FROM favorites WHERE user_id = ? AND story_id = ?`;
    const [rows] = await pool.execute(query, [userId, storyId]);
    return rows[0].count > 0;
  },

  async listFavoriteStories(userId) {
    return this.listStories({ userId, favoriteUserId: userId });
  },

  async markStoryRead(userId, storyId) {
    const query = `INSERT IGNORE INTO story_reads (user_id, story_id) VALUES (?, ?)`;
    await pool.execute(query, [userId, storyId]);
  },

  // === Events ===
  async createEvent({ title, description, eventDate, location, latitude, longitude, createdBy }) {
    const query = `INSERT INTO events (title, description, event_date, location, latitude, longitude, created_by) 
                   VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const [result] = await pool.execute(query, [title, description, eventDate, location, latitude || null, longitude || null, createdBy]);
    return result.insertId;
  },

  async listEvents() {
    const query = `
      SELECT e.id, e.title, e.description, e.event_date, e.location, e.latitude, e.longitude, e.created_by, u.username, e.created_at
      FROM events e
      JOIN users u ON e.created_by = u.id
      ORDER BY e.event_date ASC`;
    const [rows] = await pool.execute(query);
    return rows;
  },

  // === Notifications ===
  async listNotifications({ userId }) {
    const query = `
      SELECT *
      FROM (
        SELECT
          CONCAT('story-', s.id) as id,
          'story' as type,
          'Nueva memoria comunitaria' as title,
          s.title as message,
          s.created_at,
          s.id as story_id,
          NULL as event_id
        FROM stories s
        WHERE s.status = 'approved'
          AND (? IS NULL OR s.user_id <> ?)
        UNION ALL
        SELECT
          CONCAT('event-', e.id) as id,
          'event' as type,
          'Evento cultural' as title,
          CONCAT(e.title, ' - ', e.location) as message,
          e.created_at,
          NULL as story_id,
          e.id as event_id
        FROM events e
        WHERE e.event_date >= NOW()
      ) notifications
      ORDER BY created_at DESC
      LIMIT 50`;
    const currentUser = userId || null;
    const [rows] = await pool.execute(query, [currentUser, currentUser]);
    return rows;
  },

  // Test Connection
  async ping() {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
  }
};

module.exports = mysqlRepository;
