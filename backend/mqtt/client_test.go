package mqtt

import (
	"net"
	"os"
	"path/filepath"
	"sync"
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

func TestDisconnectCancelsContext(t *testing.T) {
	c := NewMqttClient(ConnectionConfig{
		Host: "127.0.0.1",
		Port: 1883,
	}, nil, nil)

	c.mu.RLock()
	ctx := c.ctx
	c.mu.RUnlock()

	if err := c.Disconnect(); err != nil {
		t.Fatalf("Disconnect() returned error: %v", err)
	}

	select {
	case <-ctx.Done():
	default:
		t.Fatalf("expected Disconnect() to cancel c.ctx")
	}
}

func TestConcurrentDisconnectConnectPublish(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()

	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			_ = conn.Close()
		}
	}()

	addr := ln.Addr().(*net.TCPAddr)
	c := NewMqttClient(ConnectionConfig{
		Host:     "127.0.0.1",
		Port:     addr.Port,
		Protocol: "tcp",
		ClientID: "test-concurrent",
	}, nil, func(status ConnectionStatus, errStr string) {})

	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(3)
		go func() {
			defer wg.Done()
			_ = c.Connect()
		}()
		go func() {
			defer wg.Done()
			_ = c.Publish("test/topic", []byte("payload"), 0, false, nil)
		}()
		go func() {
			defer wg.Done()
			_ = c.Disconnect()
		}()
	}
	wg.Wait()
	_ = c.Disconnect()
}
