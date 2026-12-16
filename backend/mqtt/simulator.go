package mqtt

import (
	"bytes"
	"context"
	"fmt"
	"text/template"
	"time"
)

type SimulatorConfig struct {
	ID       string `json:"id"`
	Topic    string `json:"topic"`
	Template string `json:"template"`
	Interval int    `json:"interval"` // ms
}

func (c *MqttClient) StartSimulation(config SimulatorConfig, stopCtx context.Context) error {
	tmpl, err := template.New("sim").Parse(config.Template)
	if err != nil {
		return fmt.Errorf("failed to parse simulation template: %w", err)
	}
	if config.Interval <= 0 {
		config.Interval = 1000
	}

	c.mu.RLock()
	ctx := c.ctx
	c.mu.RUnlock()

	ticker := time.NewTicker(time.Duration(config.Interval) * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-stopCtx.Done():
			return nil
		case <-ctx.Done():
			return nil
		case t := <-ticker.C:
			var buf bytes.Buffer
			data := map[string]interface{}{
				"Time":  t.Format(time.RFC3339),
				"Value": time.Now().UnixNano() % 100,
			}
			_ = tmpl.Execute(&buf, data)

			_ = c.Publish(config.Topic, buf.Bytes(), 1, false, nil)
		}
	}
}
