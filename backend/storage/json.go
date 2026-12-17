package storage

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	"mqttgo/backend/mqtt"
)

type Storage struct {
	mu       sync.RWMutex
	filePath string
	secrets  SecretStore
}

func NewStorage() *Storage {
	configDir, err := os.UserConfigDir()
	if err != nil || configDir == "" {
		fmt.Printf("Error getting config dir: %v\n", err)
		return &Storage{}
	}
	appDir := filepath.Join(configDir, "mqttgo")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		fmt.Printf("Error creating config dir: %v\n", err)
		return &Storage{}
	}
	if err := os.Chmod(appDir, 0700); err != nil {
		fmt.Printf("Error setting config dir permissions: %v\n", err)
		return &Storage{}
	}

	return &Storage{
		filePath: filepath.Join(appDir, "connections.json"),
		secrets:  NewDefaultSecretStore(appDir),
	}
}

// NewStorageWithSecrets creates a Storage bound to an explicit file path and SecretStore.
func NewStorageWithSecrets(filePath string, secrets SecretStore) *Storage {
	return &Storage{
		filePath: filePath,
		secrets:  secrets,
	}
}

func (s *Storage) SaveConnections(connections []mqtt.ConnectionConfig) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.saveConnectionsLocked(connections)
}

func (s *Storage) saveConnectionsLocked(connections []mqtt.ConnectionConfig) error {
	if s.filePath == "" {
		return os.ErrInvalid
	}

	sanitized := make([]mqtt.ConnectionConfig, len(connections))
	copy(sanitized, connections)
	if s.secrets != nil {
		for i := range sanitized {
			if sanitized[i].ID == "" {
				continue
			}
			if sanitized[i].Password != "" {
				if err := s.secrets.Set(sanitized[i].ID, sanitized[i].Password); err != nil {
					return err
				}
				sanitized[i].Password = ""
			} else {
				_ = s.secrets.Delete(sanitized[i].ID)
			}
		}
	}

	data, err := json.MarshalIndent(sanitized, "", "  ")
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
	if err := os.Rename(tmpPath, s.filePath); err != nil {
		return err
	}
	if dirFile, err := os.Open(dir); err == nil {
		_ = dirFile.Sync()
		_ = dirFile.Close()
	}
	return nil
}

func (s *Storage) LoadConnections() ([]mqtt.ConnectionConfig, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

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

	if s.secrets != nil {
		migrated := false
		for i := range connections {
			if connections[i].ID == "" {
				continue
			}
			if connections[i].Password != "" {
				if err := s.secrets.Set(connections[i].ID, connections[i].Password); err != nil {
					return nil, err
				}
				migrated = true
				continue
			}
			pw, err := s.secrets.Get(connections[i].ID)
			if err != nil {
				return nil, err
			}
			connections[i].Password = pw
		}
		if migrated {
			if err := s.saveConnectionsLocked(connections); err != nil {
				return nil, err
			}
		}
	}

	return connections, nil
}
