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
		fmt.Printf("Error getting config dir: %v\n", err)
		return nil
	}
	appDir := filepath.Join(configDir, "mqttgo")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		fmt.Printf("Error creating config dir: %v\n", err)
		return nil
	}
	if err := os.Chmod(appDir, 0700); err != nil {
		fmt.Printf("Error setting config dir permissions: %v\n", err)
		return nil
	}
	db, err := newDBStorageAtPath(filepath.Join(appDir, "messages.db"))
	if err != nil {
		fmt.Printf("Error opening database: %v\n", err)
		return nil
	}
	return db
}

func newDBStorageAtPath(dbPath string) (*DBStorage, error) {
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)

	pragmas := `
	PRAGMA journal_mode=WAL;
	PRAGMA busy_timeout=5000;
	PRAGMA synchronous=NORMAL;
	`
	if _, err := db.Exec(pragmas); err != nil {
		_ = db.Close()
		return nil, err
	}

	if err := runMigrations(db); err != nil {
		_ = db.Close()
		return nil, err
	}

	if err := os.Chmod(dbPath, 0600); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &DBStorage{db: db}, nil
}

type sqliteMigration struct {
	version int
	name    string
	sql     string
}

var sqliteMigrations = []sqliteMigration{
	{
		version: 1,
		name:    "init_messages",
		sql: `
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
		CREATE INDEX IF NOT EXISTS idx_conn_timestamp ON messages(connection_id, timestamp DESC);
		`,
	},
	{
		version: 2,
		name:    "add_collections_wills_scripts_settings_topics",
		sql: `
		CREATE TABLE IF NOT EXISTS collections (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			parent_id TEXT NOT NULL DEFAULT '',
			order_index INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE TABLE IF NOT EXISTS saved_wills (
			id TEXT PRIMARY KEY,
			connection_id TEXT NOT NULL DEFAULT '',
			topic TEXT NOT NULL,
			payload TEXT NOT NULL DEFAULT '',
			qos INTEGER NOT NULL DEFAULT 0,
			retain INTEGER NOT NULL DEFAULT 0
		);
		CREATE TABLE IF NOT EXISTS scripts (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			type TEXT NOT NULL DEFAULT 'javascript',
			code TEXT NOT NULL DEFAULT '',
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE TABLE IF NOT EXISTS settings (
			key TEXT PRIMARY KEY,
			value TEXT NOT NULL DEFAULT ''
		);
		CREATE TABLE IF NOT EXISTS topic_nodes (
			id TEXT PRIMARY KEY,
			connection_id TEXT NOT NULL,
			topic TEXT NOT NULL,
			parent_id TEXT NOT NULL DEFAULT '',
			message_count INTEGER NOT NULL DEFAULT 0,
			last_updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE INDEX IF NOT EXISTS idx_topic_nodes_conn ON topic_nodes(connection_id);
		`,
	},
}

func runMigrations(db *sql.DB) error {
	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`); err != nil {
		return err
	}
	for _, m := range sqliteMigrations {
		var count int
		if err := db.QueryRow(`SELECT COUNT(1) FROM schema_migrations WHERE version = ?`, m.version).Scan(&count); err != nil {
			return err
		}
		if count > 0 {
			continue
		}
		tx, err := db.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(m.sql); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("migration %d (%s) failed: %w", m.version, m.name, err)
		}
		if _, err := tx.Exec(`INSERT INTO schema_migrations (version, name) VALUES (?, ?)`, m.version, m.name); err != nil {
			_ = tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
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
	s.mu.Lock()
	defer s.mu.Unlock()

	rows, err := s.db.Query(
		"SELECT id, topic, payload, qos, retain, timestamp, direction FROM messages WHERE connection_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?",
		connID, limit, offset,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	msgs := []mqtt.Message{}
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
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return msgs, nil
}

func (s *DBStorage) ClearMessages(connID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	_, err := s.db.Exec("DELETE FROM messages WHERE connection_id = ?", connID)
	return err
}

func (s *DBStorage) GetTimeRange(connID string) (time.Time, time.Time, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	var start, end sql.NullTime
	err := s.db.QueryRow(
		"SELECT MIN(timestamp), MAX(timestamp) FROM messages WHERE connection_id = ?",
		connID,
	).Scan(&start, &end)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	var startTime, endTime time.Time
	if start.Valid {
		startTime = start.Time
	}
	if end.Valid {
		endTime = end.Time
	}
	return startTime, endTime, nil
}

func (s *DBStorage) GetMessagesAtTime(connID string, targetTime time.Time, limit int) ([]mqtt.Message, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	rows, err := s.db.Query(
		"SELECT id, topic, payload, qos, retain, timestamp, direction FROM messages WHERE connection_id = ? AND timestamp <= ? ORDER BY timestamp DESC LIMIT ?",
		connID, targetTime, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	msgs := []mqtt.Message{}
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
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return msgs, nil
}

func (s *DBStorage) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	return s.db.Close()
}

// NewDBStorageAtPathForTest opens a DBStorage at an explicit path for cross-package tests.
func NewDBStorageAtPathForTest(dbPath string) (*DBStorage, error) {
	return newDBStorageAtPath(dbPath)
}

// StreamMessages iterates over all messages for a connection in bounded batches without a row cap.
func (s *DBStorage) StreamMessages(connID string, batchSize int, fn func([]mqtt.Message) error) error {
	if batchSize <= 0 {
		batchSize = 500
	}
	offset := 0
	for {
		batch, err := s.GetMessages(connID, batchSize, offset)
		if err != nil {
			return err
		}
		if len(batch) == 0 {
			return nil
		}
		if err := fn(batch); err != nil {
			return err
		}
		if len(batch) < batchSize {
			return nil
		}
		offset += len(batch)
	}
}
