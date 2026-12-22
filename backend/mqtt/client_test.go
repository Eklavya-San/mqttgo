package mqtt

import (
	"context"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/gorilla/websocket"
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

func TestBuildConnectPacketAuthFlags(t *testing.T) {
	pkt := buildConnectPacket(ConnectionConfig{
		ClientID: "c1",
		Username: "alice",
		Password: "secret",
	})
	if !pkt.UsernameFlag || !pkt.PasswordFlag {
		t.Fatalf("expected UsernameFlag=true and PasswordFlag=true, got %v/%v", pkt.UsernameFlag, pkt.PasswordFlag)
	}

	pktPassOnly := buildConnectPacket(ConnectionConfig{
		ClientID: "c2",
		Password: "token",
	})
	if pktPassOnly.UsernameFlag || !pktPassOnly.PasswordFlag {
		t.Fatalf("expected UsernameFlag=false and PasswordFlag=true, got %v/%v", pktPassOnly.UsernameFlag, pktPassOnly.PasswordFlag)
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

func TestBuildTLSConfigSupportsInsecureAndALPN(t *testing.T) {
	cfg := ConnectionConfig{
		Host:               "broker.example.com",
		Port:               8883,
		Protocol:           "tls",
		InsecureSkipVerify: true,
		ALPNProtocols:      []string{"mqtt", "x-amzn-mqtt-ca"},
	}

	tlsCfg, err := buildTLSConfig(cfg)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !tlsCfg.InsecureSkipVerify {
		t.Fatalf("expected InsecureSkipVerify=true")
	}
	if len(tlsCfg.NextProtos) != 2 || tlsCfg.NextProtos[0] != "mqtt" {
		t.Fatalf("unexpected NextProtos: %+v", tlsCfg.NextProtos)
	}
}

func TestDialWebSocketRoundTrip(t *testing.T) {
	upgrader := websocket.Upgrader{Subprotocols: []string{"mqtt"}}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		mt, msg, err := conn.ReadMessage()
		if err == nil {
			_ = conn.WriteMessage(mt, msg)
		}
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/mqtt"
	nc, err := dialWebSocket(context.Background(), wsURL, nil)
	if err != nil {
		t.Fatalf("dialWebSocket failed: %v", err)
	}
	defer nc.Close()

	if _, err := nc.Write([]byte("ping")); err != nil {
		t.Fatalf("write failed: %v", err)
	}
	buf := make([]byte, 4)
	if _, err := io.ReadFull(nc, buf); err != nil {
		t.Fatalf("read failed: %v", err)
	}
	if string(buf) != "ping" {
		t.Fatalf("expected ping, got %q", string(buf))
	}
}

func TestScramAutherClientFirstAndAlgorithms(t *testing.T) {
	for _, alg := range []string{"SCRAM-SHA-1", "SCRAM-SHA-256", "SCRAM-SHA-512"} {
		a, err := newScramAuther("alice", "secret", alg)
		if err != nil {
			t.Fatalf("newScramAuther(%s) failed: %v", alg, err)
		}
		first := a.ClientFirstBytes()
		if !strings.HasPrefix(string(first), "n,,n=alice,r=") {
			t.Fatalf("unexpected client-first for %s: %q", alg, string(first))
		}
	}
	if _, err := newScramAuther("alice", "secret", "SCRAM-MD5"); err == nil {
		t.Fatalf("expected error for unsupported SCRAM algorithm")
	}
}
