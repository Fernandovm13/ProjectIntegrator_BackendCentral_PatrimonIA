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

  async updateUserReputation(userId, delta) {
    const query = `UPDATE users SET reputation_score = reputation_score + ? WHERE id = ?`;
    await pool.execute(query, [delta, userId]);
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

  async getStoryById(id) {
    const query = `
      SELECT s.id, s.user_id, u.username, s.category_id, cat.name as category_name, s.community_id, com.name as community_name, s.title, s.content_text, s.audio_url, s.latitude, s.longitude, s.ai_confidence_score, s.status, s.created_at
      FROM stories s
      JOIN users u ON s.user_id = u.id
      JOIN categories cat ON s.category_id = cat.id
      JOIN communities com ON s.community_id = com.id
      WHERE s.id = ?`;
    const [rows] = await pool.execute(query, [id]);
    if (rows.length === 0) return null;
    return rows[0];
  },

  async listStories({ status, categoryId, communityId }) {
    let query = `
      SELECT s.id, s.user_id, u.username, s.category_id, cat.name as category_name, s.community_id, com.name as community_name, s.title, s.content_text, s.audio_url, s.latitude, s.longitude, s.ai_confidence_score, s.status, s.created_at
      FROM stories s
      JOIN users u ON s.user_id = u.id
      JOIN categories cat ON s.category_id = cat.id
      JOIN communities com ON s.community_id = com.id
      WHERE 1=1`;
    const args = [];

    if (status) {
      query += " AND s.status = ?";
      args.push(status);
    }
    if (categoryId) {
      query += " AND s.category_id = ?";
      args.push(categoryId);
    }
    if (communityId) {
      query += " AND s.community_id = ?";
      args.push(communityId);
    }

    query += " ORDER BY s.created_at DESC";
    const [rows] = await pool.execute(query, args);
    return rows;
  },

  async updateStoryStatus(storyId, status) {
    const query = `UPDATE stories SET status = ? WHERE id = ?`;
    await pool.execute(query, [status, storyId]);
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

  async isFavorite(userId, storyId) {
    const query = `SELECT COUNT(*) as count FROM favorites WHERE user_id = ? AND story_id = ?`;
    const [rows] = await pool.execute(query, [userId, storyId]);
    return rows[0].count > 0;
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

  // Test Connection
  async ping() {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
  }
};

module.exports = mysqlRepository;
