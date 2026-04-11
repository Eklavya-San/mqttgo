package storage

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"

	"mqttgo/backend/mqtt"
)

type Storage struct {
	mu       sync.RWMutex
	filePath string
}

func NewStorage() *Storage {
	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		configDir = "."
	}
	appDir := filepath.Join(configDir, "mqttgo")
	_ = os.MkdirAll(appDir, 0755)

	return &Storage{
		filePath: filepath.Join(appDir, "connections.json"),
	}
}

func (s *Storage) SaveConnections(connections []mqtt.ConnectionConfig) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	data, err := json.MarshalIndent(connections, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(s.filePath, data, 0644)
}

func (s *Storage) LoadConnections() ([]mqtt.ConnectionConfig, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if _, err := os.Stat(s.filePath); os.IsNotExist(err) {
		return []mqtt.ConnectionConfig{}, nil
	}

	data, err := os.ReadFile(s.filePath)
	if err != nil {
		return nil, err
	}

	var connections []mqtt.ConnectionConfig
	err = json.Unmarshal(data, &connections)
	if err != nil {
		return nil, err
	}

	return connections, nil
}
