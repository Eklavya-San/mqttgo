package storage

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
)

const keychainServiceName = "com.mqttgo.credentials"

// SecretStore persists sensitive connection credentials outside connections.json.
type SecretStore interface {
	Set(id, secret string) error
	Get(id string) (string, error)
	Delete(id string) error
}

// NewDefaultSecretStore returns a macOS Keychain store on darwin or an AES-256-GCM file store elsewhere.
func NewDefaultSecretStore(appDir string) SecretStore {
	if runtime.GOOS == "darwin" {
		if _, err := exec.LookPath("/usr/bin/security"); err == nil {
			return &KeychainSecretStore{service: keychainServiceName}
		}
	}
	key, err := loadOrCreateMasterKey(filepath.Join(appDir, ".secret.key"))
	if err != nil {
		fmt.Printf("Error initializing secret key: %v\n", err)
		return nil
	}
	store, err := NewEncryptedFileSecretStore(filepath.Join(appDir, "secrets.enc"), key)
	if err != nil {
		fmt.Printf("Error initializing encrypted secret store: %v\n", err)
		return nil
	}
	return store
}

// KeychainSecretStore stores secrets in the macOS Keychain via /usr/bin/security (CGO-free).
type KeychainSecretStore struct {
	service string
}

func (k *KeychainSecretStore) Set(id, secret string) error {
	if id == "" {
		return fmt.Errorf("secret id is required")
	}
	if secret == "" {
		return k.Delete(id)
	}
	cmd := exec.Command("/usr/bin/security", "add-generic-password", "-U", "-s", k.service, "-a", id, "-w", secret)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("keychain set failed: %w (%s)", err, strings.TrimSpace(string(out)))
	}
	return nil
}

func (k *KeychainSecretStore) Get(id string) (string, error) {
	if id == "" {
		return "", nil
	}
	cmd := exec.Command("/usr/bin/security", "find-generic-password", "-s", k.service, "-a", id, "-w")
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if strings.Contains(stderr.String(), "could not be found") {
			return "", nil
		}
		return "", fmt.Errorf("keychain get failed: %w (%s)", err, strings.TrimSpace(stderr.String()))
	}
	return strings.TrimRight(stdout.String(), "\r\n"), nil
}

func (k *KeychainSecretStore) Delete(id string) error {
	if id == "" {
		return nil
	}
	cmd := exec.Command("/usr/bin/security", "delete-generic-password", "-s", k.service, "-a", id)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if strings.Contains(stderr.String(), "could not be found") {
			return nil
		}
		return fmt.Errorf("keychain delete failed: %w (%s)", err, strings.TrimSpace(stderr.String()))
	}
	return nil
}

// EncryptedFileSecretStore stores secrets in an AES-256-GCM encrypted JSON map on disk.
type EncryptedFileSecretStore struct {
	mu       sync.RWMutex
	filePath string
	key      [32]byte
}

func loadOrCreateMasterKey(keyPath string) ([]byte, error) {
	if raw, err := os.ReadFile(keyPath); err == nil {
		decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(raw)))
		if err == nil && len(decoded) == 32 {
			return decoded, nil
		}
	}
	key := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, key); err != nil {
		return nil, err
	}
	encoded := []byte(base64.StdEncoding.EncodeToString(key))
	if err := os.WriteFile(keyPath, encoded, 0600); err != nil {
		return nil, err
	}
	_ = os.Chmod(keyPath, 0600)
	return key, nil
}

// NewEncryptedFileSecretStore creates or opens an encrypted secret store with a 32-byte key.
func NewEncryptedFileSecretStore(filePath string, key []byte) (*EncryptedFileSecretStore, error) {
	if filePath == "" {
		return nil, fmt.Errorf("filePath is required")
	}
	var fixedKey [32]byte
	if len(key) == 32 {
		copy(fixedKey[:], key)
	} else {
		fixedKey = sha256.Sum256(key)
	}
	return &EncryptedFileSecretStore{
		filePath: filePath,
		key:      fixedKey,
	}, nil
}

func (s *EncryptedFileSecretStore) Set(id, secret string) error {
	if id == "" {
		return fmt.Errorf("secret id is required")
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	entries, err := s.readMapLocked()
	if err != nil {
		return err
	}
	if secret == "" {
		delete(entries, id)
	} else {
		entries[id] = secret
	}
	return s.writeMapLocked(entries)
}

func (s *EncryptedFileSecretStore) Get(id string) (string, error) {
	if id == "" {
		return "", nil
	}
	s.mu.RLock()
	defer s.mu.RUnlock()

	entries, err := s.readMapLocked()
	if err != nil {
		return "", err
	}
	return entries[id], nil
}

func (s *EncryptedFileSecretStore) Delete(id string) error {
	if id == "" {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	entries, err := s.readMapLocked()
	if err != nil {
		return err
	}
	delete(entries, id)
	return s.writeMapLocked(entries)
}

func (s *EncryptedFileSecretStore) readMapLocked() (map[string]string, error) {
	raw, err := os.ReadFile(s.filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return map[string]string{}, nil
		}
		return nil, err
	}
	if len(raw) == 0 {
		return map[string]string{}, nil
	}

	block, err := aes.NewCipher(s.key[:])
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonceSize := gcm.NonceSize()
	if len(raw) < nonceSize {
		return nil, fmt.Errorf("corrupt encrypted secret store")
	}
	nonce, ciphertext := raw[:nonceSize], raw[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return nil, err
	}
	entries := map[string]string{}
	if err := json.Unmarshal(plaintext, &entries); err != nil {
		return nil, err
	}
	return entries, nil
}

func (s *EncryptedFileSecretStore) writeMapLocked(entries map[string]string) error {
	plaintext, err := json.Marshal(entries)
	if err != nil {
		return err
	}
	block, err := aes.NewCipher(s.key[:])
	if err != nil {
		return err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return err
	}
	ciphertext := gcm.Seal(nonce, nonce, plaintext, nil)

	dir := filepath.Dir(s.filePath)
	tmpFile, err := os.CreateTemp(dir, "secrets-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()
	defer os.Remove(tmpPath)

	if err := tmpFile.Chmod(0600); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if _, err := tmpFile.Write(ciphertext); err != nil {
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
