package domain

import "time"

type Role struct {
	ID        int       `json:"id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

type User struct {
	ID              int       `json:"id"`
	Username        string    `json:"username"`
	Email           string    `json:"email"`
	PasswordHash    string    `json:"-"`
	RoleID          int       `json:"role_id"`
	RoleName        string    `json:"role_name,omitempty"`
	IsPremium       bool      `json:"is_premium"`
	ReputationScore int       `json:"reputation_score"`
	CreatedAt       time.Time `json:"created_at"`
}

type Category struct {
	ID          int       `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
}

type Community struct {
	ID        int       `json:"id"`
	Name      string    `json:"name"`
	Location  string    `json:"location"`
	CreatedAt time.Time `json:"created_at"`
}

type Story struct {
	ID                 int        `json:"id"`
	UserID             int        `json:"user_id"`
	Username           string     `json:"username,omitempty"`
	CategoryID         int        `json:"category_id"`
	CategoryName       string     `json:"category_name,omitempty"`
	CommunityID        int        `json:"community_id"`
	CommunityName      string     `json:"community_name,omitempty"`
	Title              string     `json:"title"`
	ContentText        string     `json:"content_text"`
	AudioURL           *string    `json:"audio_url"`
	Latitude           *float64   `json:"latitude"`
	Longitude          *float64   `json:"longitude"`
	AIConfidenceScore  float64    `json:"ai_confidence_score"`
	Status             string     `json:"status"`
	CreatedAt          time.Time  `json:"created_at"`
}

type Validation struct {
	ID        int       `json:"id"`
	StoryID   int       `json:"story_id"`
	UserID    int       `json:"user_id"`
	Username  string    `json:"username,omitempty"`
	Vote      string    `json:"vote"` 
	Comment   string    `json:"comment"`
	CreatedAt time.Time `json:"created_at"`
}

type Event struct {
	ID          int       `json:"id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	EventDate   time.Time `json:"event_date"`
	Location    string    `json:"location"`
	Latitude    *float64  `json:"latitude"`
	Longitude   *float64  `json:"longitude"`
	CreatedBy   int       `json:"created_by"`
	Username    string    `json:"username,omitempty"`
	CreatedAt   time.Time `json:"created_at"`
}
