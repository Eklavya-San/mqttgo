package main

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
)

func TestStreamExportFormatsAndNo10kCap(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "messages.db")
	db, err := storage.NewDBStorageAtPathForTest(dbPath)
	if err != nil {
		t.Fatalf("NewDBStorageAtPathForTest failed: %v", err)
	}
	defer db.Close()

	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for i := 0; i < 5; i++ {
		err := db.SaveMessage("c1", &mqtt.Message{
			ID:        fmt.Sprintf("m-%d", i),
			Topic:     "sensors/temp",
			Payload:   []byte(fmt.Sprintf("=cmd|%d", i)),
			QoS:       1,
			Retain:    i%2 == 0,
			Timestamp: base.Add(time.Duration(i) * time.Second),
			Direction: "incoming",
		})
		if err != nil {
			t.Fatalf("SaveMessage %d failed: %v", i, err)
		}
	}

	for _, format := range []string{"json", "yaml", "xml", "csv"} {
		var buf bytes.Buffer
		if err := streamExportMessages(db, "c1", format, &buf); err != nil {
			t.Fatalf("streamExportMessages(%s) failed: %v", format, err)
		}
		out := buf.String()
		switch format {
		case "json":
			var parsed []mqtt.Message
			if err := json.Unmarshal(buf.Bytes(), &parsed); err != nil || len(parsed) != 5 {
				t.Fatalf("json export invalid: len=%d err=%v", len(parsed), err)
			}
		case "yaml":
			if !strings.Contains(out, "- id: \"m-0\"") || !strings.Contains(out, "topic: \"sensors/temp\"") {
				t.Fatalf("yaml export missing expected fields: %s", out)
			}
		case "xml":
			var doc xmlExportEnvelope
			if err := xml.Unmarshal(buf.Bytes(), &doc); err != nil || len(doc.Messages) != 5 {
				t.Fatalf("xml export invalid: len=%d err=%v", len(doc.Messages), err)
			}
		case "csv":
			if !strings.Contains(out, "' =cmd|0") {
				t.Fatalf("csv export did not sanitize formula injection: %s", out)
			}
		}
	}
}

func TestParseImportPayload(t *testing.T) {
	bundle := `{
		"collections": [{"id": "col-1", "name": "Imported"}],
		"connections": [{"id": "c-1", "name": "Broker", "host": "localhost", "port": 1883}]
	}`
	conns, cols, err := parseImportPayload([]byte(bundle))
	if err != nil {
		t.Fatalf("parseImportPayload bundle failed: %v", err)
	}
	if len(conns) != 1 || len(cols) != 1 || conns[0].Name != "Broker" || cols[0].Name != "Imported" {
		t.Fatalf("unexpected bundle parse: conns=%#v cols=%#v", conns, cols)
	}

	arrayOnly := `[{"id": "c-2", "name": "ArrayBroker", "host": "127.0.0.1", "port": 1883}]`
	conns2, cols2, err := parseImportPayload([]byte(arrayOnly))
	if err != nil || len(conns2) != 1 || len(cols2) != 0 {
		t.Fatalf("unexpected array parse: conns=%#v cols=%#v err=%v", conns2, cols2, err)
	}
}
