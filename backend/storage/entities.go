package storage

import (
	"database/sql"
	"errors"
	"time"
)

type Collection struct {
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	ParentID   string    `json:"parentId"`
	OrderIndex int       `json:"orderIndex"`
	CreatedAt  time.Time `json:"createdAt"`
}

type SavedWill struct {
	ID           string `json:"id"`
	ConnectionID string `json:"connectionId"`
	Topic        string `json:"topic"`
	Payload      string `json:"payload"`
	QoS          byte   `json:"qos"`
	Retain       bool   `json:"retain"`
}

type Script struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Type      string    `json:"type"`
	Code      string    `json:"code"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type TopicNode struct {
	ID            string    `json:"id"`
	ConnectionID  string    `json:"connectionId"`
	Topic         string    `json:"topic"`
	ParentID      string    `json:"parentId"`
	MessageCount  int       `json:"messageCount"`
	LastUpdatedAt time.Time `json:"lastUpdatedAt"`
}

func (s *DBStorage) SaveCollection(c Collection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if c.CreatedAt.IsZero() {
		c.CreatedAt = time.Now().UTC()
	}
	_, err := s.db.Exec(
		`INSERT INTO collections (id, name, parent_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET name=excluded.name, parent_id=excluded.parent_id, order_index=excluded.order_index`,
		c.ID, c.Name, c.ParentID, c.OrderIndex, c.CreatedAt,
	)
	return err
}

func (s *DBStorage) GetCollections() ([]Collection, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, name, parent_id, order_index, created_at FROM collections ORDER BY order_index ASC, name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Collection{}
	for rows.Next() {
		var c Collection
		if err := rows.Scan(&c.ID, &c.Name, &c.ParentID, &c.OrderIndex, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *DBStorage) DeleteCollection(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM collections WHERE id = ?`, id)
	return err
}

func (s *DBStorage) SaveWill(w SavedWill) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	retainInt := 0
	if w.Retain {
		retainInt = 1
	}
	_, err := s.db.Exec(
		`INSERT INTO saved_wills (id, connection_id, topic, payload, qos, retain) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET connection_id=excluded.connection_id, topic=excluded.topic, payload=excluded.payload, qos=excluded.qos, retain=excluded.retain`,
		w.ID, w.ConnectionID, w.Topic, w.Payload, w.QoS, retainInt,
	)
	return err
}

func (s *DBStorage) GetWills() ([]SavedWill, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, connection_id, topic, payload, qos, retain FROM saved_wills ORDER BY id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []SavedWill{}
	for rows.Next() {
		var w SavedWill
		var retainInt int
		if err := rows.Scan(&w.ID, &w.ConnectionID, &w.Topic, &w.Payload, &w.QoS, &retainInt); err != nil {
			return nil, err
		}
		w.Retain = retainInt == 1
		out = append(out, w)
	}
	return out, rows.Err()
}

func (s *DBStorage) DeleteWill(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM saved_wills WHERE id = ?`, id)
	return err
}

func (s *DBStorage) SaveScript(sc Script) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if sc.Type == "" {
		sc.Type = "javascript"
	}
	if sc.UpdatedAt.IsZero() {
		sc.UpdatedAt = time.Now().UTC()
	}
	_, err := s.db.Exec(
		`INSERT INTO scripts (id, name, type, code, updated_at) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET name=excluded.name, type=excluded.type, code=excluded.code, updated_at=excluded.updated_at`,
		sc.ID, sc.Name, sc.Type, sc.Code, sc.UpdatedAt,
	)
	return err
}

func (s *DBStorage) GetScripts() ([]Script, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, name, type, code, updated_at FROM scripts ORDER BY name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Script{}
	for rows.Next() {
		var sc Script
		if err := rows.Scan(&sc.ID, &sc.Name, &sc.Type, &sc.Code, &sc.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, sc)
	}
	return out, rows.Err()
}

func (s *DBStorage) DeleteScript(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM scripts WHERE id = ?`, id)
	return err
}

func (s *DBStorage) SetSetting(key, value string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, value)
	return err
}

func (s *DBStorage) GetSetting(key string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var val string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&val)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return val, err
}

func (s *DBStorage) GetAllSettings() (map[string]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT key, value FROM settings`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := map[string]string{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		out[k] = v
	}
	return out, rows.Err()
}

func (s *DBStorage) UpsertTopicNode(n TopicNode) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if n.LastUpdatedAt.IsZero() {
		n.LastUpdatedAt = time.Now().UTC()
	}
	_, err := s.db.Exec(
		`INSERT INTO topic_nodes (id, connection_id, topic, parent_id, message_count, last_updated_at) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET topic=excluded.topic, parent_id=excluded.parent_id, message_count=excluded.message_count, last_updated_at=excluded.last_updated_at`,
		n.ID, n.ConnectionID, n.Topic, n.ParentID, n.MessageCount, n.LastUpdatedAt,
	)
	return err
}

func (s *DBStorage) GetTopicNodes(connID string) ([]TopicNode, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows, err := s.db.Query(`SELECT id, connection_id, topic, parent_id, message_count, last_updated_at FROM topic_nodes WHERE connection_id = ? ORDER BY topic ASC`, connID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []TopicNode{}
	for rows.Next() {
		var n TopicNode
		if err := rows.Scan(&n.ID, &n.ConnectionID, &n.Topic, &n.ParentID, &n.MessageCount, &n.LastUpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

func (s *DBStorage) ClearTopicNodes(connID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM topic_nodes WHERE connection_id = ?`, connID)
	return err
}
