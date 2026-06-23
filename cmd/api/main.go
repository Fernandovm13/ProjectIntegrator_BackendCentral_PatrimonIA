package main

import (
	"bufio"
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"os"
	"patrimonia-api/internal/config"
	deliveryHTTP "patrimonia-api/internal/delivery/http"
	"patrimonia-api/internal/delivery/http/handler"
	"patrimonia-api/internal/repository"
	"patrimonia-api/internal/usecase"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

func loadEnv(filename string) {
	file, err := os.Open(filename)
	if err != nil {
		return 
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := scanner.Text()
		if len(line) == 0 || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) == 2 {
			key := strings.TrimSpace(parts[0])
			val := strings.TrimSpace(parts[1])
			os.Setenv(key, val)
		}
	}
}

func main() {
	loadEnv(".env")

	cfg := config.LoadConfig()

	db, err := sql.Open("mysql", cfg.DBDSN)
	if err != nil {
		log.Fatalf("Error opening database connection: %v", err)
	}
	defer db.Close()

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(25)
	db.SetConnMaxLifetime(5 * time.Minute)

	err = db.Ping()
	if err != nil {
		log.Printf("Warning: Database ping failed: %v. Database might not be ready yet.", err)
	} else {
		fmt.Println("Successfully connected to MySQL database!")
	}

	repo := repository.NewMySQLRepository(db)

	usecases := usecase.NewUsecases(repo, cfg)

	handlers := handler.NewHandlers(usecases, usecases, usecases)

	router := deliveryHTTP.NewRouter(handlers, cfg.JWTSecret)

	serverAddr := ":" + cfg.ServerPort
	fmt.Printf("PatrimonIA API running on port %s...\n", cfg.ServerPort)
	log.Fatal(http.ListenAndServe(serverAddr, router))
}
