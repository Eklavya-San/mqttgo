package mqtt

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDialRejectsInvalidCAAndPartialClientCert(t *testing.T) {
	tmpDir := t.TempDir()
	badCA := filepath.Join(tmpDir, "bad-ca.pem")
	if err := os.WriteFile(badCA, []byte("not-a-pem"), 0600); err != nil {
		t.Fatal(err)
	}

	c := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     8883,
		Protocol: "tls",
		CAFile:   badCA,
	}, nil, nil)
	if _, err := c.dial(); err == nil {
		t.Fatalf("expected error for invalid CA PEM")
	}

	cPartial := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     8883,
		Protocol: "tls",
		CertFile: "/tmp/only-cert.pem",
	}, nil, nil)
	if _, err := cPartial.dial(); err == nil {
		t.Fatalf("expected error when only CertFile is provided without KeyFile")
	}
}

func TestDialRejectsUnknownProtocol(t *testing.T) {
	c := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     1883,
		Protocol: "ftp",
	}, nil, nil)
	if _, err := c.dial(); err == nil {
		t.Fatalf("expected error for unsupported protocol")
	}
}
