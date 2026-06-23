package handler

import (
	"encoding/json"
	"net/http"
	"patrimonia-api/internal/delivery/http/middleware"
	"patrimonia-api/internal/usecase"
	"strconv"
	"strings"
	"time"
)

type Handlers struct {
	auth   usecase.AuthUsecase
	story  usecase.StoryUsecase
	event  usecase.EventUsecase
}

func NewHandlers(auth usecase.AuthUsecase, story usecase.StoryUsecase, event usecase.EventUsecase) *Handlers {
	return &Handlers{
		auth:   auth,
		story:  story,
		event:  event,
	}
}

func respondWithJSON(w http.ResponseWriter, code int, payload interface{}) {
	response, _ := json.Marshal(payload)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	w.Write(response)
}

func respondWithError(w http.ResponseWriter, code int, message string) {
	respondWithJSON(w, code, map[string]string{"error": message})
}


type RegisterRequest struct {
	Username  string `json:"username"`
	Email     string `json:"email"`
	Password  string `json:"password"`
	RoleID    int    `json:"role_id"`
	IsPremium bool   `json:"is_premium"`
}

func (h *Handlers) Register(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	var req RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Username == "" || req.Email == "" || req.Password == "" || req.RoleID == 0 {
		respondWithError(w, http.StatusBadRequest, "Missing required fields")
		return
	}

	user, err := h.auth.Register(req.Username, req.Email, req.Password, req.RoleID, req.IsPremium)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusCreated, user)
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *Handlers) Login(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	token, err := h.auth.Login(req.Email, req.Password)
	if err != nil {
		respondWithError(w, http.StatusUnauthorized, err.Error())
		return
	}

	respondWithJSON(w, http.StatusOK, map[string]string{"token": token})
}

func (h *Handlers) Profile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	userID, ok := middleware.GetUserIDFromContext(r.Context())
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}

	profile, err := h.auth.GetProfile(userID)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusOK, profile)
}


type CreateStoryRequest struct {
	CategoryID  int      `json:"category_id"`
	CommunityID int      `json:"community_id"`
	Title       string   `json:"title"`
	ContentText string   `json:"content_text"`
	AudioURL    *string  `json:"audio_url"`
	Latitude    *float64 `json:"latitude"`
	Longitude   *float64 `json:"longitude"`
}

func (h *Handlers) HandleStories(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodPost:
		h.createStory(w, r)
	case http.MethodGet:
		h.listStories(w, r)
	default:
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (h *Handlers) createStory(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserIDFromContext(r.Context())
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}

	var req CreateStoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Title == "" || req.ContentText == "" || req.CategoryID == 0 || req.CommunityID == 0 {
		respondWithError(w, http.StatusBadRequest, "Missing required fields")
		return
	}

	story, err := h.story.CreateStory(userID, req.CategoryID, req.CommunityID, req.Title, req.ContentText, req.AudioURL, req.Latitude, req.Longitude)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusCreated, story)
}

func (h *Handlers) listStories(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	status := q.Get("status")
	categoryID, _ := strconv.Atoi(q.Get("category_id"))
	communityID, _ := strconv.Atoi(q.Get("community_id"))

	stories, err := h.story.ListStories(status, categoryID, communityID)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusOK, stories)
}

func (h *Handlers) HandleSingleStory(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 {
		respondWithError(w, http.StatusBadRequest, "Invalid story ID")
		return
	}
	storyID, err := strconv.Atoi(parts[2])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid story ID")
		return
	}

	switch r.Method {
	case http.MethodGet:
		story, err := h.story.GetStory(storyID)
		if err != nil {
			respondWithError(w, http.StatusNotFound, err.Error())
			return
		}
		respondWithJSON(w, http.StatusOK, story)

	default:
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (h *Handlers) ToggleFavorite(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	userID, ok := middleware.GetUserIDFromContext(r.Context())
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}

	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 {
		respondWithError(w, http.StatusBadRequest, "Invalid story ID")
		return
	}
	storyID, err := strconv.Atoi(parts[2])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid story ID")
		return
	}

	err = h.story.ToggleFavorite(userID, storyID)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Favorite status toggled successfully"})
}

type ValidateStoryRequest struct {
	Vote    string `json:"vote"` 
	Comment string `json:"comment"`
}

func (h *Handlers) ValidateStory(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
		return
	}

	userID, ok := middleware.GetUserIDFromContext(r.Context())
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}

	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 {
		respondWithError(w, http.StatusBadRequest, "Invalid story ID")
		return
	}
	storyID, err := strconv.Atoi(parts[2])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid story ID")
		return
	}

	var req ValidateStoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Vote != "approve" && req.Vote != "reject" {
		respondWithError(w, http.StatusBadRequest, "Vote must be either 'approve' or 'reject'")
		return
	}

	val, err := h.story.ValidateStory(userID, storyID, req.Vote, req.Comment)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusOK, val)
}


type CreateEventRequest struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	EventDate   string   `json:"event_date"` 
	Location    string   `json:"location"`
	Latitude    *float64 `json:"latitude"`
	Longitude   *float64 `json:"longitude"`
}

func (h *Handlers) HandleEvents(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodPost:
		h.createEvent(w, r)
	case http.MethodGet:
		h.listEvents(w, r)
	default:
		respondWithError(w, http.StatusMethodNotAllowed, "Method not allowed")
	}
}

func (h *Handlers) createEvent(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserIDFromContext(r.Context())
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "Unauthorized")
		return
	}

	var req CreateEventRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Title == "" || req.Description == "" || req.EventDate == "" || req.Location == "" {
		respondWithError(w, http.StatusBadRequest, "Missing required fields")
		return
	}

	eventTime, err := time.Parse("2006-01-02 15:04:05", req.EventDate)
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid date format. Use 'YYYY-MM-DD HH:MM:SS'")
		return
	}

	event, err := h.event.CreateEvent(userID, req.Title, req.Description, eventTime, req.Location, req.Latitude, req.Longitude)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusCreated, event)
}

func (h *Handlers) listEvents(w http.ResponseWriter, r *http.Request) {
	events, err := h.event.ListEvents()
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, err.Error())
		return
	}

	respondWithJSON(w, http.StatusOK, events)
}
