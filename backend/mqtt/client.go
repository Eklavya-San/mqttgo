package mqtt

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/eclipse/paho.golang/packets"
	"github.com/eclipse/paho.golang/paho"
	mqttv3 "github.com/eclipse/paho.mqtt.golang"
)

type MqttClient struct {
	Config    ConnectionConfig
	Status    ConnectionStatus
	Client    *paho.Client
	v3Client  mqttv3.Client
	conn      net.Conn
	mu        sync.RWMutex
	onMessage func(*Message)
	onStatus  func(ConnectionStatus, string)
	ctx       context.Context
	cancel    context.CancelFunc
}

func NewMqttClient(config ConnectionConfig, onMessage func(*Message), onStatus func(ConnectionStatus, string)) *MqttClient {
	ctx, cancel := context.WithCancel(context.Background())
	return &MqttClient{
		Config:    config,
		Status:    StatusDisconnected,
		onMessage: onMessage,
		onStatus:  onStatus,
		ctx:       ctx,
		cancel:    cancel,
	}
}

func (c *MqttClient) emitStatus(status ConnectionStatus, errStr string) {
	if c.onStatus != nil {
		c.onStatus(status, errStr)
	}
}

func (c *MqttClient) emitMessage(msg *Message) {
	if c.onMessage != nil {
		c.onMessage(msg)
	}
}

func buildTLSConfig(cfg ConnectionConfig) (*tls.Config, error) {
	tlsConfig := &tls.Config{
		ServerName:         cfg.Host,
		MinVersion:         tls.VersionTLS12,
		InsecureSkipVerify: cfg.InsecureSkipVerify,
		NextProtos:         cfg.ALPNProtocols,
	}
	if cfg.CAFile != "" {
		caCert, err := os.ReadFile(cfg.CAFile)
		if err != nil {
			return nil, fmt.Errorf("failed to read CA file: %w", err)
		}
		caCertPool := x509.NewCertPool()
		if !caCertPool.AppendCertsFromPEM(caCert) {
			return nil, fmt.Errorf("failed to parse CA certificate PEM")
		}
		tlsConfig.RootCAs = caCertPool
	}
	if (cfg.CertFile != "") != (cfg.KeyFile != "") {
		return nil, fmt.Errorf("both client cert and key files must be provided")
	}
	if cfg.CertFile != "" && cfg.KeyFile != "" {
		cert, err := tls.LoadX509KeyPair(cfg.CertFile, cfg.KeyFile)
		if err != nil {
			return nil, fmt.Errorf("failed to load client cert/key: %w", err)
		}
		tlsConfig.Certificates = []tls.Certificate{cert}
	}
	return tlsConfig, nil
}

func (c *MqttClient) dial() (net.Conn, error) {
	if c.Config.Host == "" {
		return nil, fmt.Errorf("host is required")
	}
	if c.Config.Port < 1 || c.Config.Port > 65535 {
		return nil, fmt.Errorf("invalid port: %d", c.Config.Port)
	}
	address := net.JoinHostPort(c.Config.Host, strconv.Itoa(c.Config.Port))

	switch c.Config.Protocol {
	case "", "tcp":
		return net.DialTimeout("tcp", address, 10*time.Second)
	case "tls":
		tlsConfig, err := buildTLSConfig(c.Config)
		if err != nil {
			return nil, err
		}
		return tls.DialWithDialer(&net.Dialer{Timeout: 10 * time.Second}, "tcp", address, tlsConfig)
	case "ws", "wss":
		wsPath := c.Config.WsPath
		if wsPath == "" {
			wsPath = "/mqtt"
		}
		if wsPath[0] != '/' {
			wsPath = "/" + wsPath
		}
		rawURL := fmt.Sprintf("%s://%s%s", c.Config.Protocol, address, wsPath)
		var tlsConfig *tls.Config
		if c.Config.Protocol == "wss" {
			var err error
			tlsConfig, err = buildTLSConfig(c.Config)
			if err != nil {
				return nil, err
			}
		}
		return dialWebSocket(c.ctx, rawURL, tlsConfig)
	default:
		return nil, fmt.Errorf("unsupported protocol: %s", c.Config.Protocol)
	}
}

func buildConnectPacket(cfg ConnectionConfig) *paho.Connect {
	pkt := &paho.Connect{
		KeepAlive:    cfg.KeepAlive,
		ClientID:     cfg.ClientID,
		CleanStart:   cfg.CleanSession,
		UsernameFlag: cfg.Username != "",
		Username:     cfg.Username,
		PasswordFlag: cfg.Password != "",
		Password:     []byte(cfg.Password),
	}
	if cfg.LastWill != nil && cfg.LastWill.Topic != "" {
		pkt.WillMessage = &paho.WillMessage{
			Topic:   cfg.LastWill.Topic,
			Payload: []byte(cfg.LastWill.Payload),
			QoS:     cfg.LastWill.QoS,
			Retain:  cfg.LastWill.Retain,
		}
	}
	return pkt
}

func (c *MqttClient) Connect() error {
	if c.Config.Version == "3.1.1" {
		c.mu.Lock()
		c.Status = StatusConnecting
		c.mu.Unlock()
		c.emitStatus(StatusConnecting, "")
		if err := connectV3(c); err != nil {
			c.mu.Lock()
			c.Status = StatusError
			c.mu.Unlock()
			c.emitStatus(StatusError, err.Error())
			return err
		}
		return nil
	}

	c.mu.Lock()
	if c.cancel != nil {
		c.cancel()
	}
	c.ctx, c.cancel = context.WithCancel(context.Background())
	c.Status = StatusConnecting
	ctx := c.ctx
	c.mu.Unlock()
	c.emitStatus(StatusConnecting, "")

	conn, err := c.dial()
	if err != nil {
		c.mu.Lock()
		c.Status = StatusError
		c.mu.Unlock()
		c.emitStatus(StatusError, err.Error())
		return err
	}

	var auther paho.Auther
	pkt := buildConnectPacket(c.Config)
	if strings.HasPrefix(c.Config.AuthMethod, "SCRAM-") {
		scram, err := newScramAuther(c.Config.Username, c.Config.Password, c.Config.AuthMethod)
		if err != nil {
			c.mu.Lock()
			_ = conn.Close()
			c.Status = StatusError
			c.mu.Unlock()
			c.emitStatus(StatusError, err.Error())
			return err
		}
		auther = scram
		if pkt.Properties == nil {
			pkt.Properties = &paho.ConnectProperties{}
		}
		pkt.Properties.AuthMethod = c.Config.AuthMethod
		pkt.Properties.AuthData = scram.ClientFirstBytes()
	}

	client := paho.NewClient(paho.ClientConfig{
		Conn:        packets.NewThreadSafeConn(conn),
		AuthHandler: auther,
		Router: paho.NewSingleHandlerRouter(func(m *paho.Publish) { //nolint:staticcheck // intentional compat shim
			msg := &Message{
				Topic:      m.Topic,
				Payload:    m.Payload,
				QoS:        m.QoS,
				Retain:     m.Retain,
				Timestamp:  time.Now(),
				Direction:  "incoming",
				Properties: m.Properties,
			}
			c.emitMessage(msg)
		}),
		OnClientError: func(e error) {
			c.mu.Lock()
			if c.Client != nil {
				c.Status = StatusError
				c.mu.Unlock()
				c.emitStatus(StatusError, e.Error())
			} else {
				c.mu.Unlock()
			}
		},
		OnServerDisconnect: func(d *paho.Disconnect) {
			c.mu.Lock()
			if c.Client != nil {
				c.Status = StatusDisconnected
				c.mu.Unlock()
				c.emitStatus(StatusDisconnected, "")
			} else {
				c.mu.Unlock()
			}
		},
	})

	ca, err := client.Connect(ctx, pkt)

	fail := func(errStr string, err error) error {
		c.mu.Lock()
		_ = conn.Close()
		if c.Client == client {
			c.Client = nil
		}
		c.conn = nil
		c.Status = StatusError
		c.mu.Unlock()
		c.emitStatus(StatusError, errStr)
		return err
	}

	if err != nil {
		return fail(err.Error(), err)
	}
	if ca.ReasonCode != 0 {
		errStr := "failed to connect"
		if ca.Properties != nil && ca.Properties.ReasonString != "" {
			errStr = fmt.Sprintf("%s: %s", errStr, ca.Properties.ReasonString)
		}
		return fail(errStr, errors.New(errStr))
	}

	c.mu.Lock()
	canceled := ctx.Err() != nil
	if !canceled {
		c.conn = conn
		c.Client = client
		c.Status = StatusConnected
	}
	c.mu.Unlock()
	if canceled {
		_ = conn.Close()
		return ctx.Err()
	}
	c.emitStatus(StatusConnected, "")
	return nil
}

func (c *MqttClient) Disconnect() error {
	if c.Config.Version == "3.1.1" {
		return disconnectV3(c)
	}
	c.mu.Lock()
	client := c.Client
	conn := c.conn
	cancel := c.cancel
	c.Client = nil
	c.conn = nil
	c.cancel = nil
	c.Status = StatusDisconnected
	c.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	if client != nil {
		_ = client.Disconnect(&paho.Disconnect{ReasonCode: 0})
	}
	if conn != nil {
		_ = conn.Close()
	}

	c.emitStatus(StatusDisconnected, "")
	return nil
}

func (c *MqttClient) Publish(topic string, payload []byte, qos byte, retain bool, props *paho.PublishProperties) error {
	if c.Config.Version == "3.1.1" {
		return publishV3(c, topic, payload, qos, retain)
	}
	c.mu.RLock()
	status := c.Status
	client := c.Client
	ctx := c.ctx
	c.mu.RUnlock()

	if status != StatusConnected {
		return fmt.Errorf("client not connected")
	}
	if client == nil {
		return fmt.Errorf("client not initialized")
	}

	_, err := client.Publish(ctx, &paho.Publish{
		Topic:      topic,
		Payload:    payload,
		QoS:        qos,
		Retain:     retain,
		Properties: props,
	})

	if err == nil {
		msg := &Message{
			Topic:      topic,
			Payload:    payload,
			QoS:        qos,
			Retain:     retain,
			Timestamp:  time.Now(),
			Direction:  "outgoing",
			Properties: props,
		}
		c.emitMessage(msg)
	}

	return err
}

func (c *MqttClient) Subscribe(topic string, qos byte) error {
	if c.Config.Version == "3.1.1" {
		return subscribeV3(c, topic, qos)
	}
	c.mu.RLock()
	status := c.Status
	client := c.Client
	ctx := c.ctx
	c.mu.RUnlock()

	if status != StatusConnected {
		return fmt.Errorf("client not connected")
	}
	if client == nil {
		return fmt.Errorf("client not initialized")
	}

	_, err := client.Subscribe(ctx, &paho.Subscribe{
		Subscriptions: []paho.SubscribeOptions{
			{Topic: topic, QoS: qos},
		},
	})

	return err
}

func (c *MqttClient) Unsubscribe(topic string) error {
	if c.Config.Version == "3.1.1" {
		return unsubscribeV3(c, topic)
	}
	c.mu.RLock()
	status := c.Status
	client := c.Client
	ctx := c.ctx
	c.mu.RUnlock()

	if status != StatusConnected {
		return fmt.Errorf("client not connected")
	}
	if client == nil {
		return fmt.Errorf("client not initialized")
	}

	_, err := client.Unsubscribe(ctx, &paho.Unsubscribe{
		Topics: []string{topic},
	})

	return err
}
