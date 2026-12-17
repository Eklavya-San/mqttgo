package main

import (
	"encoding/csv"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"mqttgo/backend/mqtt"
	"mqttgo/backend/storage"
)

type xmlExportEnvelope struct {
	XMLName  xml.Name           `xml:"messages"`
	Messages []xmlExportMessage `xml:"message"`
}

type xmlExportMessage struct {
	ID        string `xml:"id"`
	Topic     string `xml:"topic"`
	Payload   string `xml:"payload"`
	QoS       byte   `xml:"qos"`
	Retain    bool   `xml:"retain"`
	Timestamp string `xml:"timestamp"`
	Direction string `xml:"direction"`
}

type importBundle struct {
	Connections []mqtt.ConnectionConfig `json:"connections"`
	Collections []storage.Collection    `json:"collections"`
}

func streamExportMessages(db *storage.DBStorage, connID, format string, w io.Writer) error {
	switch format {
	case "json":
		return streamExportJSON(db, connID, w)
	case "yaml":
		return streamExportYAML(db, connID, w)
	case "xml":
		return streamExportXML(db, connID, w)
	case "csv":
		return streamExportCSV(db, connID, w)
	default:
		return fmt.Errorf("unsupported export format: %s", format)
	}
}

func streamExportJSON(db *storage.DBStorage, connID string, w io.Writer) error {
	if _, err := io.WriteString(w, "[\n"); err != nil {
		return err
	}
	first := true
	err := db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			if !first {
				if _, err := io.WriteString(w, ",\n"); err != nil {
					return err
				}
			}
			first = false
			b, err := json.MarshalIndent(m, "  ", "  ")
			if err != nil {
				return err
			}
			if _, err := io.WriteString(w, "  "); err != nil {
				return err
			}
			if _, err := w.Write(b); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return err
	}
	_, err = io.WriteString(w, "\n]\n")
	return err
}

func streamExportYAML(db *storage.DBStorage, connID string, w io.Writer) error {
	return db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			entry := fmt.Sprintf(
				"- id: %s\n  topic: %s\n  payload: %s\n  qos: %d\n  retain: %t\n  timestamp: %s\n  direction: %s\n",
				strconv.Quote(m.ID),
				strconv.Quote(m.Topic),
				strconv.Quote(string(m.Payload)),
				m.QoS,
				m.Retain,
				strconv.Quote(m.Timestamp.Format(time.RFC3339)),
				strconv.Quote(m.Direction),
			)
			if _, err := io.WriteString(w, entry); err != nil {
				return err
			}
		}
		return nil
	})
}

func streamExportXML(db *storage.DBStorage, connID string, w io.Writer) error {
	if _, err := io.WriteString(w, xml.Header+"<messages>\n"); err != nil {
		return err
	}
	enc := xml.NewEncoder(w)
	enc.Indent("  ", "  ")
	err := db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			item := xmlExportMessage{
				ID:        m.ID,
				Topic:     m.Topic,
				Payload:   string(m.Payload),
				QoS:       m.QoS,
				Retain:    m.Retain,
				Timestamp: m.Timestamp.Format(time.RFC3339),
				Direction: m.Direction,
			}
			if err := enc.EncodeElement(item, xml.StartElement{Name: xml.Name{Local: "message"}}); err != nil {
				return err
			}
		}
		return enc.Flush()
	})
	if err != nil {
		return err
	}
	_, err = io.WriteString(w, "\n</messages>\n")
	return err
}

func streamExportCSV(db *storage.DBStorage, connID string, w io.Writer) error {
	writer := csv.NewWriter(w)
	if err := writer.Write([]string{"ID", "Topic", "Payload", "QoS", "Retain", "Timestamp", "Direction"}); err != nil {
		return err
	}
	err := db.StreamMessages(connID, 500, func(batch []mqtt.Message) error {
		for _, m := range batch {
			if err := writer.Write([]string{
				m.ID,
				sanitizeCSVCell(m.Topic),
				sanitizeCSVCell(string(m.Payload)),
				fmt.Sprintf("%d", m.QoS),
				fmt.Sprintf("%v", m.Retain),
				m.Timestamp.Format(time.RFC3339),
				m.Direction,
			}); err != nil {
				return err
			}
		}
		writer.Flush()
		return writer.Error()
	})
	if err != nil {
		return err
	}
	writer.Flush()
	return writer.Error()
}

func parseImportPayload(raw []byte) ([]mqtt.ConnectionConfig, []storage.Collection, error) {
	trimmed := strings.TrimSpace(string(raw))
	if strings.HasPrefix(trimmed, "[") {
		var conns []mqtt.ConnectionConfig
		if err := json.Unmarshal(raw, &conns); err != nil {
			return nil, nil, err
		}
		return conns, nil, nil
	}
	var bundle importBundle
	if err := json.Unmarshal(raw, &bundle); err != nil {
		return nil, nil, err
	}
	return bundle.Connections, bundle.Collections, nil
}
