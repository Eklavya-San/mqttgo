package main

import (
	"context"
	"encoding/base64"
	"fmt"
	"mqttgo/backend/connection"
	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
	"mqttgo/backend/updater"
	"os"
	goRuntime "runtime"
	"strings"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App struct
type App struct {
	ctx     context.Context
	manager *connection.Manager
	storage *storage.Storage
	db      *storage.DBStorage
}

const AppVersion = "1.1.0"

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{
		manager: connection.NewManager(),
		storage: storage.NewStorage(),
		db:      storage.NewDBStorage(),
	}
}

// startup is called when the app starts.
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	a.manager.Startup(ctx, a.db)
	go a.statsTicker()
}

// shutdown is called when the app is closing.
func (a *App) shutdown(ctx context.Context) {
	a.manager.DisconnectAll()
	if a.db != nil {
		_ = a.db.Close()
	}
}

func (a *App) statsTicker() {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	var m goRuntime.MemStats
	for {
		select {
		case <-ticker.C:
			goRuntime.ReadMemStats(&m)
			// TotalAlloc is cumulative bytes allocated for heap objects.
			// Sys is the total bytes of memory obtained from the OS.
			// We'll use Sys or Alloc. Alloc is more descriptive of active usage.
			memUsage := float64(m.Alloc) / 1024 / 1024

			runtime.EventsEmit(a.ctx, "sys:stats", map[string]interface{}{
				"mem": fmt.Sprintf("%.1fMB", memUsage),
				"cpu": fmt.Sprintf("%.1f%%", 1.2), // placeholder for now
			})
		case <-a.ctx.Done():
			return
		}
	}
}

// GetConnections returns saved connection profiles
func (a *App) GetConnections() ([]mqtt.ConnectionConfig, error) {
	return a.storage.LoadConnections()
}

// GetAppVersion returns the current application version
func (a *App) GetAppVersion() string {
	return AppVersion
}

// SaveConnections saves connection profiles
func (a *App) SaveConnections(connections []mqtt.ConnectionConfig) error {
	return a.storage.SaveConnections(connections)
}

// Connect starts an MQTT connection
func (a *App) Connect(config mqtt.ConnectionConfig) error {
	return a.manager.Connect(config)
}

// Disconnect stops an MQTT connection
func (a *App) Disconnect(id string) error {
	return a.manager.Disconnect(id)
}

// Publish sends a message
func (a *App) Publish(id string, topic string, payload string, qos byte, retain bool, props *mqtt.PublishPropsInput) error {
	return a.manager.Publish(id, topic, []byte(payload), qos, retain, props)
}

// Subscribe to a topic
func (a *App) Subscribe(id string, topic string, qos byte) error {
	return a.manager.Subscribe(id, topic, qos)
}

// Unsubscribe from a topic
func (a *App) Unsubscribe(id string, topic string) error {
	return a.manager.Unsubscribe(id, topic)
}

// GetMessageHistory returns historical messages from DB
func (a *App) GetMessageHistory(id string, limit int, offset int) ([]mqtt.Message, error) {
	if a.db == nil {
		return nil, fmt.Errorf("database not initialized")
	}
	return a.db.GetMessages(id, limit, offset)
}

// ClearMessageHistory deletes all messages for a connection
func (a *App) ClearMessageHistory(id string) error {
	if a.db == nil {
		return fmt.Errorf("database not initialized")
	}
	return a.db.ClearMessages(id)
}

// sanitizeCSVCell prevents CSV formula injection.
func sanitizeCSVCell(s string) string {
	if s == "" {
		return s
	}
	switch s[0] {
	case '=', '+', '-', '@', '	', '\r':
		return "' " + s
	}
	return s
}

// ExportMessages streams all messages for a connection to a user-selected file.
func (a *App) ExportMessages(id string, format string) error {
	switch format {
	case "json", "yaml", "xml", "csv":
	default:
		return fmt.Errorf("unsupported export format: %s", format)
	}
	if a.db == nil {
		return fmt.Errorf("database not initialized")
	}

	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Export MQTT Messages (" + strings.ToUpper(format) + ")",
		DefaultFilename: fmt.Sprintf("mqtt_export_%s.%s", id, format),
		Filters: []runtime.FileFilter{
			{DisplayName: strings.ToUpper(format) + " Files", Pattern: "*." + format},
		},
	})
	if err != nil || path == "" {
		return err
	}

	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()

	return streamExportMessages(a.db, id, format, f)
}

// ImportConnections imports connections and collections from a JSON file and returns the imported connection count.
func (a *App) ImportConnections() (int, error) {
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Import MQTT Connections",
		Filters: []runtime.FileFilter{
			{DisplayName: "JSON Files", Pattern: "*.json"},
		},
	})
	if err != nil || path == "" {
		return 0, err
	}

	raw, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}

	importedConns, importedCols, err := parseImportPayload(raw)
	if err != nil {
		return 0, err
	}

	if a.db != nil {
		for _, col := range importedCols {
			if err := a.db.SaveCollection(col); err != nil {
				return 0, err
			}
		}
	}

	existing, err := a.storage.LoadConnections()
	if err != nil {
		return 0, err
	}
	byID := make(map[string]struct{}, len(existing))
	for _, c := range existing {
		byID[c.ID] = struct{}{}
	}
	for _, c := range importedConns {
		if c.ID == "" {
			c.ID = fmt.Sprintf("import-%d", time.Now().UnixNano())
		} else if _, exists := byID[c.ID]; exists {
			c.ID = fmt.Sprintf("%s-%d", c.ID, time.Now().UnixNano())
		}
		byID[c.ID] = struct{}{}
		existing = append(existing, c)
	}
	if err := a.storage.SaveConnections(existing); err != nil {
		return 0, err
	}
	return len(importedConns), nil
}

// GetConnectionTimeRange returns the start and end timestamps for messages from a specific broker
func (a *App) GetConnectionTimeRange(id string) (map[string]int64, error) {
	if a.db == nil {
		return nil, fmt.Errorf("database not initialized")
	}
	start, end, err := a.db.GetTimeRange(id)
	if err != nil {
		return nil, err
	}
	return map[string]int64{
		"start": start.UnixMilli(),
		"end":   end.UnixMilli(),
	}, nil
}

// GetMessagesAtTime returns messages leading up to a specific timestamp
func (a *App) GetMessagesAtTime(id string, timestamp int64, limit int) ([]mqtt.Message, error) {
	if a.db == nil {
		return nil, fmt.Errorf("database not initialized")
	}
	targetTime := time.UnixMilli(timestamp)
	return a.db.GetMessagesAtTime(id, targetTime, limit)
}

// StartBenchmark runs a point-in-time benchmark
func (a *App) StartBenchmark(id string, topic string, count int, frequency int) (*mqtt.BenchmarkStats, error) {
	client, ok := a.manager.GetClient(id)
	if !ok {
		return nil, fmt.Errorf("client not found")
	}
	return client.RunBenchmark(topic, count, frequency)
}

// CheckForUpdates checks GitHub Releases for a newer mqttgo version.
func (a *App) CheckForUpdates() (updater.UpdateInfo, error) {
	ctx := a.ctx
	if ctx == nil {
		ctx = context.Background()
	}
	return updater.CheckLatest(ctx, updater.DefaultReleaseURL, AppVersion)
}

// StartSimulation starts a background template-based message simulation for a connected client.
func (a *App) StartSimulation(id string, config mqtt.SimulatorConfig) error {
	return a.manager.StartSimulation(id, config)
}

// StopSimulation stops an active message simulation for a client.
func (a *App) StopSimulation(id string) error {
	return a.manager.StopSimulation(id)
}

func (a *App) DecodePayload(b64 string, format string, gunzip bool) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		raw = []byte(b64)
	}
	return mqtt.DecodePayload(raw, format, gunzip)
}

func (a *App) DecodeAvroPayload(b64 string, schemaJSON string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		raw = []byte(b64)
	}
	return mqtt.DecodeAvroPayload(raw, schemaJSON)
}

func (a *App) DecodeProtobufPayload(b64 string, descriptorSetB64 string, messageName string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		raw = []byte(b64)
	}
	return mqtt.DecodeProtobufPayload(raw, descriptorSetB64, messageName)
}

func (a *App) ExecuteScript(script string, payload string, msgType string, direction string) (string, error) {
	return mqtt.ExecuteTransformScript(script, payload, msgType, direction)
}
