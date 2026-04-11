package storage

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"mqttgo/backend/mqtt"
	_ "modernc.org/sqlite"
)

type DBStorage struct {
	db *sql.DB
	mu sync.Mutex
}

func NewDBStorage() *DBStorage {
	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		configDir = "."
	}
	appDir := filepath.Join(configDir, "mqttgo")
	_ = os.MkdirAll(appDir, 0755)
	dbPath := filepath.Join(appDir, "messages.db")

	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		fmt.Printf("Error opening database: %v\n", err)
		return nil
	}

	// Create tables
	query := `
	CREATE TABLE IF NOT EXISTS messages (
		id TEXT PRIMARY KEY,
		connection_id TEXT,
		topic TEXT,
		payload BLOB,
		qos INTEGER,
		retain INTEGER,
		timestamp DATETIME,
		direction TEXT
	);
	CREATE INDEX IF NOT EXISTS idx_conn_id ON messages(connection_id);
	CREATE INDEX IF NOT EXISTS idx_timestamp ON messages(timestamp);
	`
	_, err = db.Exec(query)
	if err != nil {
		fmt.Printf("Error creating tables: %v\n", err)
	}

	return &DBStorage{db: db}
}

func (s *DBStorage) SaveMessage(connID string, msg *mqtt.Message) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	retainInt := 0
	if msg.Retain {
		retainInt = 1
	}

	_, err := s.db.Exec(
		"INSERT INTO messages (id, connection_id, topic, payload, qos, retain, timestamp, direction) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		msg.ID, connID, msg.Topic, msg.Payload, msg.QoS, retainInt, msg.Timestamp, msg.Direction,
	)
	return err
}

func (s *DBStorage) GetMessages(connID string, limit int, offset int) ([]mqtt.Message, error) {
	rows, err := s.db.Query(
		"SELECT id, topic, payload, qos, retain, timestamp, direction FROM messages WHERE connection_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?",
		connID, limit, offset,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var msgs []mqtt.Message
	for rows.Next() {
		var m mqtt.Message
		var retainInt int
		err := rows.Scan(&m.ID, &m.Topic, &m.Payload, &m.QoS, &retainInt, &m.Timestamp, &m.Direction)
		if err != nil {
			return nil, err
		}
		m.Retain = retainInt == 1
		msgs = append(msgs, m)
	}
	return msgs, nil
}

func (s *DBStorage) ClearMessages(connID string) error {
	_, err := s.db.Exec("DELETE FROM messages WHERE connection_id = ?", connID)
	return err
}

func (s *DBStorage) GetTimeRange(connID string) (time.Time, time.Time, error) {
	var start, end sql.NullTime
	err := s.db.QueryRow(
		"SELECT MIN(timestamp), MAX(timestamp) FROM messages WHERE connection_id = ?",
		connID,
	).Scan(&start, &end)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	return start.Time, end.Time, nil
}

func (s *DBStorage) GetMessagesAtTime(connID string, targetTime time.Time, limit int) ([]mqtt.Message, error) {
	rows, err := s.db.Query(
		"SELECT id, topic, payload, qos, retain, timestamp, direction FROM messages WHERE connection_id = ? AND timestamp <= ? ORDER BY timestamp DESC LIMIT ?",
		connID, targetTime, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var msgs []mqtt.Message
	for rows.Next() {
		var m mqtt.Message
		var retainInt int
		err := rows.Scan(&m.ID, &m.Topic, &m.Payload, &m.QoS, &retainInt, &m.Timestamp, &m.Direction)
		if err != nil {
			return nil, err
		}
		m.Retain = retainInt == 1
		msgs = append(msgs, m)
	}
	return msgs, nil
}

func (s *DBStorage) Close() error {
	return s.db.Close()
}
