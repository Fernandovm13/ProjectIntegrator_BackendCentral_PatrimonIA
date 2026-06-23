package config

import (
	"fmt"
	"os"
)

type Config struct {
	DBDSN        string
	ServerPort   string
	JWTSecret    string
	AIServiceURL string
}

func LoadConfig() *Config {
	dbUser := getEnv("DB_USER", "root")
	dbPassword := getEnv("DB_PASSWORD", "password")
	dbHost := getEnv("DB_HOST", "127.0.0.1")
	dbPort := getEnv("DB_PORT", "3306")
	dbName := getEnv("DB_NAME", "patrimonia_db")

	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?parseTime=true", dbUser, dbPassword, dbHost, dbPort, dbName)

	return &Config{
		DBDSN:        dsn,
		ServerPort:   getEnv("PORT", "8080"),
		JWTSecret:    getEnv("JWT_SECRET", "super-secret-patrimonia-key"),
		AIServiceURL: getEnv("AI_SERVICE_URL", "http://localhost:5000"),
	}
}

func getEnv(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok {
		return value
	}
	return fallback
}
