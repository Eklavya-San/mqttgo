package connection

import (
	"context"
	"fmt"
	"sync"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
)

type Manager struct {
	ctx         context.Context
	clients     map[string]*mqtt.MqttClient
	connecting  map[string]struct{}
	simulations map[string]context.CancelFunc
	db          *storage.DBStorage
	mu          sync.RWMutex
}

func NewManager() *Manager {
	return &Manager{
		clients:     make(map[string]*mqtt.MqttClient),
		connecting:  make(map[string]struct{}),
		simulations: make(map[string]context.CancelFunc),
	}
}

func (m *Manager) Startup(ctx context.Context, db *storage.DBStorage) {
	m.mu.Lock()
	defer m.mu.Unlock()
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
	if _, inFlight := m.connecting[config.ID]; inFlight {
		m.mu.Unlock()
		return fmt.Errorf("connection already in progress for %q", config.ID)
	}
	m.connecting[config.ID] = struct{}{}
	oldClient, ok := m.clients[config.ID]
	if ok {
		delete(m.clients, config.ID)
	}
	m.mu.Unlock()

	defer func() {
		m.mu.Lock()
		delete(m.connecting, config.ID)
		m.mu.Unlock()
	}()

	if oldClient != nil {
		_ = oldClient.Disconnect()
	}

	client := mqtt.NewMqttClient(
		config,
		func(msg *mqtt.Message) {
			// Persist to DB
			if m.db != nil {
				if err := m.db.SaveMessage(config.ID, msg); err != nil {
					fmt.Printf("SaveMessage error: %v\n", err)
				}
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

func (m *Manager) DisconnectAll() {
	m.mu.Lock()
	cancels := make([]context.CancelFunc, 0, len(m.simulations))
	for id, cancel := range m.simulations {
		cancels = append(cancels, cancel)
		delete(m.simulations, id)
	}
	clients := make([]*mqtt.MqttClient, 0, len(m.clients))
	for id, c := range m.clients {
		clients = append(clients, c)
		delete(m.clients, id)
	}
	m.mu.Unlock()

	for _, cancel := range cancels {
		cancel()
	}
	for _, c := range clients {
		_ = c.Disconnect()
	}
}

func (m *Manager) Disconnect(id string) error {
	m.mu.Lock()
	cancel, hasSim := m.simulations[id]
	if hasSim {
		delete(m.simulations, id)
	}
	client, ok := m.clients[id]
	if ok {
		delete(m.clients, id)
	}
	m.mu.Unlock()

	if hasSim {
		cancel()
	}
	if ok {
		return client.Disconnect()
	}
	return fmt.Errorf("client not found")
}

func (m *Manager) Publish(id string, topic string, payload []byte, qos byte, retain bool, props *mqtt.PublishPropsInput) error {
	m.mu.RLock()
	client, ok := m.clients[id]
	m.mu.RUnlock()

	if !ok {
		return fmt.Errorf("client not found")
	}

	return client.Publish(topic, payload, qos, retain, props.ToPaho())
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

func (m *Manager) StartSimulation(id string, config mqtt.SimulatorConfig) error {
	m.mu.Lock()
	client, ok := m.clients[id]
	if !ok {
		m.mu.Unlock()
		return fmt.Errorf("client not found")
	}
	if prevCancel, running := m.simulations[id]; running {
		prevCancel()
		delete(m.simulations, id)
	}
	baseCtx := m.ctx
	if baseCtx == nil {
		baseCtx = context.Background()
	}
	simCtx, cancel := context.WithCancel(baseCtx)
	m.simulations[id] = cancel
	m.mu.Unlock()

	go func() {
		defer func() {
			cancel()
			m.mu.Lock()
			delete(m.simulations, id)
			m.mu.Unlock()
		}()
		if err := client.StartSimulation(config, simCtx); err != nil {
			m.emit(fmt.Sprintf("mqtt:simulation:error:%s", id), err.Error())
		}
	}()

	return nil
}

func (m *Manager) StopSimulation(id string) error {
	m.mu.Lock()
	cancel, ok := m.simulations[id]
	if ok {
		delete(m.simulations, id)
	}
	m.mu.Unlock()

	if !ok {
		return fmt.Errorf("simulation not running")
	}
	cancel()
	return nil
}
