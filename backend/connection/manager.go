package connection

import (
	"context"
	"fmt"
	"sync"

	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type Manager struct {
	ctx      context.Context
	clients  map[string]*mqtt.MqttClient
	db       *storage.DBStorage
	mu       sync.RWMutex
}

func NewManager() *Manager {
	return &Manager{
		clients: make(map[string]*mqtt.MqttClient),
	}
}

func (m *Manager) Startup(ctx context.Context, db *storage.DBStorage) {
	m.ctx = ctx
	m.db = db
}

func (m *Manager) emit(event string, payload interface{}) {
	if m.ctx == nil {
		return
	}
	runtime.EventsEmit(m.ctx, event, payload)
}

func (m *Manager) Connect(config mqtt.ConnectionConfig) error {
	m.mu.Lock()
	oldClient, ok := m.clients[config.ID]
	if ok {
		delete(m.clients, config.ID)
	}
	m.mu.Unlock()

	if oldClient != nil {
		_ = oldClient.Disconnect()
	}

	client := mqtt.NewMqttClient(
		config,
		func(msg *mqtt.Message) {
			// Persist to DB
			if m.db != nil {
				_ = m.db.SaveMessage(config.ID, msg)
			}
			// On Message
			m.emit(fmt.Sprintf("mqtt:message:%s", config.ID), msg)
		},
		func(status mqtt.ConnectionStatus, errStr string) {
			// On Status Change
			m.emit(fmt.Sprintf("mqtt:status:%s", config.ID), map[string]interface{}{
				"status": status,
				"error":  errStr,
			})
		},
	)

	if err := client.Connect(); err != nil {
		return err
	}

	m.mu.Lock()
	m.clients[config.ID] = client
	m.mu.Unlock()

	return nil
}

func (m *Manager) Disconnect(id string) error {
	m.mu.Lock()
	client, ok := m.clients[id]
	if ok {
		delete(m.clients, id)
	}
	m.mu.Unlock()

	if ok {
		return client.Disconnect()
	}
	return fmt.Errorf("client not found")
}

func (m *Manager) Publish(id string, topic string, payload []byte, qos byte, retain bool) error {
	m.mu.RLock()
	client, ok := m.clients[id]
	m.mu.RUnlock()

	if !ok {
		return fmt.Errorf("client not found")
	}

	return client.Publish(topic, payload, qos, retain, nil)
}

func (m *Manager) Subscribe(id string, topic string, qos byte) error {
	m.mu.RLock()
	client, ok := m.clients[id]
	m.mu.RUnlock()

	if !ok {
		return fmt.Errorf("client not found")
	}

	return client.Subscribe(topic, qos)
}

func (m *Manager) Unsubscribe(id string, topic string) error {
	m.mu.RLock()
	client, ok := m.clients[id]
	m.mu.RUnlock()

	if !ok {
		return fmt.Errorf("client not found")
	}

	return client.Unsubscribe(topic)
}

func (m *Manager) GetClient(id string) (*mqtt.MqttClient, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	client, ok := m.clients[id]
	return client, ok
}
