package usecase

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"patrimonia-api/internal/config"
	"patrimonia-api/internal/domain"
	"patrimonia-api/internal/repository"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

type AuthUsecase interface {
	Register(username, email, password string, roleID int, isPremium bool) (*domain.User, error)
	Login(email, password string) (string, error)
	GetProfile(userID int) (*domain.User, error)
}

type StoryUsecase interface {
	CreateStory(userID int, categoryID, communityID int, title, content string, audioURL *string, lat, lon *float64) (*domain.Story, error)
	GetStory(storyID int) (*domain.Story, error)
	ListStories(status string, categoryID, communityID int) ([]domain.Story, error)
	ToggleFavorite(userID, storyID int) error
	ValidateStory(userID int, storyID int, vote string, comment string) (*domain.Validation, error)
}

type EventUsecase interface {
	CreateEvent(userID int, title, description string, date time.Time, location string, lat, lon *float64) (*domain.Event, error)
	ListEvents() ([]domain.Event, error)
}

type usecases struct {
	repo   repository.Repository
	cfg    *config.Config
	client *http.Client
}

func NewUsecases(repo repository.Repository, cfg *config.Config) *usecases {
	return &usecases{
		repo:   repo,
		cfg:    cfg,
		client: &http.Client{Timeout: 10 * time.Second},
	}
}


func (u *usecases) Register(username, email, password string, roleID int, isPremium bool) (*domain.User, error) {
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	user := &domain.User{
		Username:     username,
		Email:        email,
		PasswordHash: string(hashedPassword),
		RoleID:       roleID,
		IsPremium:    isPremium,
	}

	err = u.repo.CreateUser(user)
	if err != nil {
		return nil, err
	}

	return user, nil
}

func (u *usecases) Login(email, password string) (string, error) {
	user, err := u.repo.GetUserByEmail(email)
	if err != nil {
		return "", errors.New("invalid credentials")
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password))
	if err != nil {
		return "", errors.New("invalid credentials")
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub":  user.ID,
		"role": user.RoleName,
		"exp":  time.Now().Add(time.Hour * 72).Unix(),
	})

	tokenString, err := token.SignedString([]byte(u.cfg.JWTSecret))
	if err != nil {
		return "", err
	}

	return tokenString, nil
}

func (u *usecases) GetProfile(userID int) (*domain.User, error) {
	return u.repo.GetUserByID(userID)
}


type AIResponse struct {
	ConfidenceScore float64 `json:"confidence_score"`
	IsDuplicate     bool    `json:"is_duplicate"`
}

func (u *usecases) CreateStory(userID int, categoryID, communityID int, title, content string, audioURL *string, lat, lon *float64) (*domain.Story, error) {
	story := &domain.Story{
		UserID:            userID,
		CategoryID:        categoryID,
		CommunityID:       communityID,
		Title:             title,
		ContentText:       content,
		AudioURL:          audioURL,
		Latitude:          lat,
		Longitude:         lon,
		AIConfidenceScore: 0.0,
		Status:            "pending",
	}

	aiScore := u.getAIConfidenceScore(content)
	story.AIConfidenceScore = aiScore

	if aiScore >= 0.90 {
		story.Status = "approved"
	}

	err := u.repo.CreateStory(story)
	if err != nil {
		return nil, err
	}

	return story, nil
}

func (u *usecases) getAIConfidenceScore(content string) float64 {
	requestBody, _ := json.Marshal(map[string]string{
		"text": content,
	})

	url := fmt.Sprintf("%s/ai/analyze-text", u.cfg.AIServiceURL)
	resp, err := u.client.Post(url, "application/json", bytes.NewBuffer(requestBody))
	if err != nil {
		return 0.50
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0.50
	}

	var aiResp AIResponse
	if err := json.NewDecoder(resp.Body).Decode(&aiResp); err != nil {
		return 0.50
	}

	return aiResp.ConfidenceScore
}

func (u *usecases) GetStory(storyID int) (*domain.Story, error) {
	return u.repo.GetStoryByID(storyID)
}

func (u *usecases) ListStories(status string, categoryID, communityID int) ([]domain.Story, error) {
	return u.repo.ListStories(status, categoryID, communityID)
}

func (u *usecases) ToggleFavorite(userID, storyID int) error {
	isFav, err := u.repo.IsFavorite(userID, storyID)
	if err != nil {
		return err
	}

	if isFav {
		return u.repo.RemoveFavorite(userID, storyID)
	}
	return u.repo.AddFavorite(userID, storyID)
}

func (u *usecases) ValidateStory(userID int, storyID int, vote string, comment string) (*domain.Validation, error) {
	validator, err := u.repo.GetUserByID(userID)
	if err != nil {
		return nil, err
	}

	if validator.RoleName != "admin" {
		return nil, errors.New("only admins can validate stories")
	}

	val := &domain.Validation{
		StoryID: storyID,
		UserID:  userID,
		Vote:    vote,
		Comment: comment,
	}

	err = u.repo.CreateValidation(val)
	if err != nil {
		return nil, err
	}

	approvals, rejections, err := u.repo.CountValidations(storyID)
	if err == nil {
		if approvals-rejections >= 3 {
			_ = u.repo.UpdateStoryStatus(storyID, "approved")
		} else if rejections-approvals >= 3 {
			_ = u.repo.UpdateStoryStatus(storyID, "rejected")
		}
	}

	_ = u.repo.UpdateUserReputation(userID, 1)

	return val, nil
}


func (u *usecases) CreateEvent(userID int, title, description string, date time.Time, location string, lat, lon *float64) (*domain.Event, error) {
	creator, err := u.repo.GetUserByID(userID)
	if err != nil {
		return nil, err
	}

	if creator.RoleName != "admin" {
		return nil, errors.New("insufficient permissions to create cultural events")
	}

	event := &domain.Event{
		Title:       title,
		Description: description,
		EventDate:   date,
		Location:    location,
		Latitude:    lat,
		Longitude:   lon,
		CreatedBy:   userID,
	}

	err = u.repo.CreateEvent(event)
	if err != nil {
		return nil, err
	}

	return event, nil
}

func (u *usecases) ListEvents() ([]domain.Event, error) {
	return u.repo.ListEvents()
}
