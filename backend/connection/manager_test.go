package connection

import (
	"testing"

	"mqttgo/backend/mqtt"
)

func TestManagerSimulationErrorsWhenClientMissing(t *testing.T) {
	m := NewManager()

	if err := m.StartSimulation("missing-id", mqtt.SimulatorConfig{Topic: "t", Template: "{{.Value}}", Interval: 500}); err == nil {
		t.Fatalf("expected error for missing client on StartSimulation")
	}

	if err := m.StopSimulation("missing-id"); err == nil {
		t.Fatalf("expected error for missing simulation on StopSimulation")
	}
}
