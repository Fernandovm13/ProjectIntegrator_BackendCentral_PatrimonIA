package repository

import (
	"database/sql"
	"errors"
	"patrimonia-api/internal/domain"
)

type Repository interface {
	CreateUser(user *domain.User) error
	GetUserByEmail(email string) (*domain.User, error)
	GetUserByID(id int) (*domain.User, error)
	UpdateUserReputation(userID int, delta int) error

	CreateStory(story *domain.Story) error
	GetStoryByID(id int) (*domain.Story, error)
	ListStories(status string, categoryID, communityID int) ([]domain.Story, error)
	UpdateStoryStatus(storyID int, status string) error
	UpdateStoryConfidence(storyID int, score float64) error

	CreateValidation(validation *domain.Validation) error
	GetValidationsByStory(storyID int) ([]domain.Validation, error)
	CountValidations(storyID int) (approvals int, rejections int, err error)

	AddFavorite(userID, storyID int) error
	RemoveFavorite(userID, storyID int) error
	IsFavorite(userID, storyID int) (bool, error)

	CreateEvent(event *domain.Event) error
	ListEvents() ([]domain.Event, error)
}

type mysqlRepository struct {
	db *sql.DB
}

func NewMySQLRepository(db *sql.DB) Repository {
	return &mysqlRepository{db: db}
}


func (r *mysqlRepository) CreateUser(u *domain.User) error {
	query := `INSERT INTO users (username, email, password_hash, role_id, is_premium) VALUES (?, ?, ?, ?, ?)`
	res, err := r.db.Exec(query, u.Username, u.Email, u.PasswordHash, u.RoleID, u.IsPremium)
	if err != nil {
		return err
	}
	id, err := res.LastInsertId()
	if err == nil {
		u.ID = int(id)
	}
	return nil
}

func (r *mysqlRepository) GetUserByEmail(email string) (*domain.User, error) {
	u := &domain.User{}
	query := `
		SELECT u.id, u.username, u.email, u.password_hash, u.role_id, r.name, u.is_premium, u.reputation_score, u.created_at
		FROM users u
		JOIN roles r ON u.role_id = r.id
		WHERE u.email = ?`
	err := r.db.QueryRow(query, email).Scan(
		&u.ID, &u.Username, &u.Email, &u.PasswordHash, &u.RoleID, &u.RoleName, &u.IsPremium, &u.ReputationScore, &u.CreatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, errors.New("user not found")
	}
	return u, err
}

func (r *mysqlRepository) GetUserByID(id int) (*domain.User, error) {
	u := &domain.User{}
	query := `
		SELECT u.id, u.username, u.email, u.role_id, r.name, u.is_premium, u.reputation_score, u.created_at
		FROM users u
		JOIN roles r ON u.role_id = r.id
		WHERE u.id = ?`
	err := r.db.QueryRow(query, id).Scan(
		&u.ID, &u.Username, &u.Email, &u.RoleID, &u.RoleName, &u.IsPremium, &u.ReputationScore, &u.CreatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, errors.New("user not found")
	}
	return u, err
}

func (r *mysqlRepository) UpdateUserReputation(userID int, delta int) error {
	query := `UPDATE users SET reputation_score = reputation_score + ? WHERE id = ?`
	_, err := r.db.Exec(query, delta, userID)
	return err
}


func (r *mysqlRepository) CreateStory(s *domain.Story) error {
	query := `INSERT INTO stories (user_id, category_id, community_id, title, content_text, audio_url, latitude, longitude, ai_confidence_score, status) 
	          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
	res, err := r.db.Exec(query, s.UserID, s.CategoryID, s.CommunityID, s.Title, s.ContentText, s.AudioURL, s.Latitude, s.Longitude, s.AIConfidenceScore, s.Status)
	if err != nil {
		return err
	}
	id, err := res.LastInsertId()
	if err == nil {
		s.ID = int(id)
	}
	return nil
}

func (r *mysqlRepository) GetStoryByID(id int) (*domain.Story, error) {
	s := &domain.Story{}
	query := `
		SELECT s.id, s.user_id, u.username, s.category_id, cat.name, s.community_id, com.name, s.title, s.content_text, s.audio_url, s.latitude, s.longitude, s.ai_confidence_score, s.status, s.created_at
		FROM stories s
		JOIN users u ON s.user_id = u.id
		JOIN categories cat ON s.category_id = cat.id
		JOIN communities com ON s.community_id = com.id
		WHERE s.id = ?`
	err := r.db.QueryRow(query, id).Scan(
		&s.ID, &s.UserID, &s.Username, &s.CategoryID, &s.CategoryName, &s.CommunityID, &s.CommunityName, &s.Title, &s.ContentText, &s.AudioURL, &s.Latitude, &s.Longitude, &s.AIConfidenceScore, &s.Status, &s.CreatedAt,
	)
	if err == sql.ErrNoRows {
		return nil, errors.New("story not found")
	}
	return s, err
}

func (r *mysqlRepository) ListStories(status string, categoryID, communityID int) ([]domain.Story, error) {
	query := `
		SELECT s.id, s.user_id, u.username, s.category_id, cat.name, s.community_id, com.name, s.title, s.content_text, s.audio_url, s.latitude, s.longitude, s.ai_confidence_score, s.status, s.created_at
		FROM stories s
		JOIN users u ON s.user_id = u.id
		JOIN categories cat ON s.category_id = cat.id
		JOIN communities com ON s.community_id = com.id
		WHERE 1=1`
	var args []interface{}

	if status != "" {
		query += " AND s.status = ?"
		args = append(args, status)
	}
	if categoryID > 0 {
		query += " AND s.category_id = ?"
		args = append(args, categoryID)
	}
	if communityID > 0 {
		query += " AND s.community_id = ?"
		args = append(args, communityID)
	}

	query += " ORDER BY s.created_at DESC"

	rows, err := r.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []domain.Story
	for rows.Next() {
		s := domain.Story{}
		err := rows.Scan(
			&s.ID, &s.UserID, &s.Username, &s.CategoryID, &s.CategoryName, &s.CommunityID, &s.CommunityName, &s.Title, &s.ContentText, &s.AudioURL, &s.Latitude, &s.Longitude, &s.AIConfidenceScore, &s.Status, &s.CreatedAt,
		)
		if err != nil {
			return nil, err
		}
		list = append(list, s)
	}
	return list, nil
}

func (r *mysqlRepository) UpdateStoryStatus(storyID int, status string) error {
	query := `UPDATE stories SET status = ? WHERE id = ?`
	_, err := r.db.Exec(query, status, storyID)
	return err
}

func (r *mysqlRepository) UpdateStoryConfidence(storyID int, score float64) error {
	query := `UPDATE stories SET ai_confidence_score = ? WHERE id = ?`
	_, err := r.db.Exec(query, score, storyID)
	return err
}


func (r *mysqlRepository) CreateValidation(val *domain.Validation) error {
	query := `INSERT INTO validations (story_id, user_id, vote, comment) VALUES (?, ?, ?, ?)`
	res, err := r.db.Exec(query, val.StoryID, val.UserID, val.Vote, val.Comment)
	if err != nil {
		return err
	}
	id, err := res.LastInsertId()
	if err == nil {
		val.ID = int(id)
	}
	return nil
}

func (r *mysqlRepository) GetValidationsByStory(storyID int) ([]domain.Validation, error) {
	query := `
		SELECT v.id, v.story_id, v.user_id, u.username, v.vote, v.comment, v.created_at
		FROM validations v
		JOIN users u ON v.user_id = u.id
		WHERE v.story_id = ?`
	rows, err := r.db.Query(query, storyID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []domain.Validation
	for rows.Next() {
		v := domain.Validation{}
		err := rows.Scan(&v.ID, &v.StoryID, &v.UserID, &v.Username, &v.Vote, &v.Comment, &v.CreatedAt)
		if err != nil {
			return nil, err
		}
		list = append(list, v)
	}
	return list, nil
}

func (r *mysqlRepository) CountValidations(storyID int) (approvals int, rejections int, err error) {
	query := `
		SELECT 
			SUM(CASE WHEN vote = 'approve' THEN 1 ELSE 0 END) as approvals,
			SUM(CASE WHEN vote = 'reject' THEN 1 ELSE 0 END) as rejections
		FROM validations WHERE story_id = ?`
	var app, rej sql.NullInt64
	err = r.db.QueryRow(query, storyID).Scan(&app, &rej)
	if err != nil {
		return 0, 0, err
	}
	return int(app.Int64), int(rej.Int64), nil
}


func (r *mysqlRepository) AddFavorite(userID, storyID int) error {
	query := `INSERT IGNORE INTO favorites (user_id, story_id) VALUES (?, ?)`
	_, err := r.db.Exec(query, userID, storyID)
	return err
}

func (r *mysqlRepository) RemoveFavorite(userID, storyID int) error {
	query := `DELETE FROM favorites WHERE user_id = ? AND story_id = ?`
	_, err := r.db.Exec(query, userID, storyID)
	return err
}

func (r *mysqlRepository) IsFavorite(userID, storyID int) (bool, error) {
	var count int
	query := `SELECT COUNT(*) FROM favorites WHERE user_id = ? AND story_id = ?`
	err := r.db.QueryRow(query, userID, storyID).Scan(&count)
	return count > 0, err
}


func (r *mysqlRepository) CreateEvent(e *domain.Event) error {
	query := `INSERT INTO events (title, description, event_date, location, latitude, longitude, created_by) 
	          VALUES (?, ?, ?, ?, ?, ?, ?)`
	res, err := r.db.Exec(query, e.Title, e.Description, e.EventDate, e.Location, e.Latitude, e.Longitude, e.CreatedBy)
	if err != nil {
		return err
	}
	id, err := res.LastInsertId()
	if err == nil {
		e.ID = int(id)
	}
	return nil
}

func (r *mysqlRepository) ListEvents() ([]domain.Event, error) {
	query := `
		SELECT e.id, e.title, e.description, e.event_date, e.location, e.latitude, e.longitude, e.created_by, u.username, e.created_at
		FROM events e
		JOIN users u ON e.created_by = u.id
		ORDER BY e.event_date ASC`
	rows, err := r.db.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var list []domain.Event
	for rows.Next() {
		e := domain.Event{}
		err := rows.Scan(&e.ID, &e.Title, &e.Description, &e.EventDate, &e.Location, &e.Latitude, &e.Longitude, &e.CreatedBy, &e.Username, &e.CreatedAt)
		if err != nil {
			return nil, err
		}
		list = append(list, e)
	}
	return list, nil
}
