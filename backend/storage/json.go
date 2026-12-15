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
		return &Storage{}
	}
	appDir := filepath.Join(configDir, "mqttgo")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		return &Storage{}
	}

	return &Storage{
		filePath: filepath.Join(appDir, "connections.json"),
	}
}

func (s *Storage) SaveConnections(connections []mqtt.ConnectionConfig) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.filePath == "" {
		return os.ErrInvalid
	}

	data, err := json.MarshalIndent(connections, "", "  ")
	if err != nil {
		return err
	}

	dir := filepath.Dir(s.filePath)
	tmpFile, err := os.CreateTemp(dir, "connections-*.json.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	if err := tmpFile.Chmod(0600); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if _, err := tmpFile.Write(data); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Sync(); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Close(); err != nil {
		return err
	}
	return os.Rename(tmpPath, s.filePath)
}

func (s *Storage) LoadConnections() ([]mqtt.ConnectionConfig, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if s.filePath == "" {
		return []mqtt.ConnectionConfig{}, os.ErrInvalid
	}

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
