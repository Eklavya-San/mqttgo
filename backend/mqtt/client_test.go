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

func TestBuildConnectPacketIncludesLastWill(t *testing.T) {
	cfg := ConnectionConfig{
		ClientID:     "mqttgo-test",
		KeepAlive:    60,
		CleanSession: true,
		Username:     "user",
		Password:     "pass",
		LastWill: &LastWill{
			Topic:   "devices/1/status",
			Payload: "offline",
			QoS:     1,
			Retain:  true,
		},
	}

	pkt := buildConnectPacket(cfg)
	if pkt.WillMessage == nil {
		t.Fatalf("expected WillMessage to be populated")
	}
	if pkt.WillMessage.Topic != "devices/1/status" || string(pkt.WillMessage.Payload) != "offline" {
		t.Fatalf("unexpected will message: %+v", pkt.WillMessage)
	}
	if pkt.WillMessage.QoS != 1 || !pkt.WillMessage.Retain {
		t.Fatalf("unexpected will QoS/Retain: qos=%d retain=%v", pkt.WillMessage.QoS, pkt.WillMessage.Retain)
	}
}

func TestPublishPropsInputToPaho(t *testing.T) {
	in := &PublishPropsInput{
		ContentType:     "application/json",
		ResponseTopic:   "reply/topic",
		CorrelationData: "corr-123",
		UserProperties: []UserPropertyKV{
			{Key: "env", Value: "prod"},
			{Key: "", Value: "ignored"},
		},
	}

	out := in.ToPaho()
	if out == nil {
		t.Fatalf("expected non-nil paho.PublishProperties")
	}
	if out.ContentType != "application/json" || out.ResponseTopic != "reply/topic" {
		t.Fatalf("unexpected properties: %+v", out)
	}
	if string(out.CorrelationData) != "corr-123" {
		t.Fatalf("unexpected correlation data: %q", string(out.CorrelationData))
	}
	if len(out.User) != 1 || out.User[0].Key != "env" || out.User[0].Value != "prod" {
		t.Fatalf("unexpected user properties: %+v", out.User)
	}
}
