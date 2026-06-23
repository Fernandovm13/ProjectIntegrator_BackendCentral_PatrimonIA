package http

import (
	"net/http"
	"patrimonia-api/internal/delivery/http/handler"
	"patrimonia-api/internal/delivery/http/middleware"
	"strings"
)

func NewRouter(h *handler.Handlers, jwtSecret string) http.Handler {
	mux := http.NewServeMux()
	authMiddleware := middleware.AuthMiddleware(jwtSecret)

	mux.HandleFunc("/api/auth/register", h.Register)
	mux.HandleFunc("/api/auth/login", h.Login)

	protectedMux := http.NewServeMux()
	
	protectedMux.HandleFunc("/api/users/profile", h.Profile)
	
	protectedMux.HandleFunc("/api/stories", h.HandleStories)
	
	protectedMux.HandleFunc("/api/stories/", func(w http.ResponseWriter, r *http.Request) {
		parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
		if len(parts) >= 4 {
			action := parts[3]
			switch action {
			case "favorite":
				h.ToggleFavorite(w, r)
			case "validate":
				h.ValidateStory(w, r)
			default:
				http.NotFound(w, r)
			}
		} else {
			h.HandleSingleStory(w, r)
		}
	})

	protectedMux.HandleFunc("/api/events", h.HandleEvents)

	protectedHandler := authMiddleware(protectedMux)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if strings.HasPrefix(r.URL.Path, "/api/auth/register") || strings.HasPrefix(r.URL.Path, "/api/auth/login") {
			mux.ServeHTTP(w, r)
		} else if strings.HasPrefix(r.URL.Path, "/api/") {
			protectedHandler.ServeHTTP(w, r)
		} else {
			http.NotFound(w, r)
		}
	})
}
