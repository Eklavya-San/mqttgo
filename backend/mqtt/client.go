package mqtt

import (
	"crypto/tls"
	"crypto/x509"
	"errors"
	"context"
	"fmt"
	"net"
	"os"
	"strconv"
	"sync"
	"time"

	"github.com/eclipse/paho.golang/paho"
)

type MqttClient struct {
	Config     ConnectionConfig
	Status     ConnectionStatus
	Client     *paho.Client
	conn       net.Conn
	mu         sync.RWMutex
	onMessage  func(*Message)
	onStatus   func(ConnectionStatus, string)
	ctx        context.Context
	cancel     context.CancelFunc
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

func (c *MqttClient) dial() (net.Conn, error) {
	address := net.JoinHostPort(c.Config.Host, strconv.Itoa(c.Config.Port))

	if c.Config.Protocol == "tls" || c.Config.Protocol == "wss" {
		tlsConfig := &tls.Config{
			ServerName: c.Config.Host,
		}

		if c.Config.CAFile != "" {
			caCert, err := os.ReadFile(c.Config.CAFile)
			if err != nil {
				return nil, fmt.Errorf("failed to read CA file: %w", err)
			}
			caCertPool := x509.NewCertPool()
			caCertPool.AppendCertsFromPEM(caCert)
			tlsConfig.RootCAs = caCertPool
		}

		if c.Config.CertFile != "" && c.Config.KeyFile != "" {
			cert, err := tls.LoadX509KeyPair(c.Config.CertFile, c.Config.KeyFile)
			if err != nil {
				return nil, fmt.Errorf("failed to load client cert/key: %w", err)
			}
			tlsConfig.Certificates = []tls.Certificate{cert}
		}

		if c.Config.Protocol == "tls" {
			return tls.DialWithDialer(&net.Dialer{Timeout: 10 * time.Second}, "tcp", address, tlsConfig)
		}
		
		// WebSocket handling placeholder
		return nil, fmt.Errorf("websocket (wss) protocol not yet fully implemented in dialer")
	}

	if c.Config.Protocol == "ws" {
		return nil, fmt.Errorf("websocket (ws) protocol not yet fully implemented in dialer")
	}

	return net.DialTimeout("tcp", address, 10*time.Second)
}

func (c *MqttClient) Connect() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	c.Status = StatusConnecting
	c.emitStatus(c.Status, "")

	conn, err := c.dial()
	if err != nil {
		c.Status = StatusError
		c.emitStatus(c.Status, err.Error())
		return err
	}
	c.conn = conn

	c.Client = paho.NewClient(paho.ClientConfig{
		Conn: c.conn,
		Router: paho.NewSingleHandlerRouter(func(m *paho.Publish) {
			msg := &Message{
				Topic:     m.Topic,
				Payload:   m.Payload,
				QoS:       m.QoS,
				Retain:    m.Retain,
				Timestamp: time.Now(),
				Direction: "incoming",
				Properties: m.Properties,
			}
			c.emitMessage(msg)
		}),
	})

	cp := &paho.Connect{
		KeepAlive:  c.Config.KeepAlive,
		ClientID:   c.Config.ClientID,
		CleanStart: c.Config.CleanSession,
		Username:   c.Config.Username,
		Password:   []byte(c.Config.Password),
	}

	ca, err := c.Client.Connect(c.ctx, cp)
	if err != nil {
		c.Status = StatusError
		_ = c.conn.Close()
		c.conn = nil
		c.Client = nil
		c.emitStatus(c.Status, err.Error())
		return err
	}

	if ca.ReasonCode != 0 {
		c.Status = StatusError
		errStr := "failed to connect"
		if ca.Properties != nil && ca.Properties.ReasonString != "" {
			errStr = fmt.Sprintf("%s: %s", errStr, ca.Properties.ReasonString)
		}
		_ = c.conn.Close()
		c.conn = nil
		c.Client = nil
		c.emitStatus(c.Status, errStr)
		return errors.New(errStr)
	}

	c.Status = StatusConnected
	c.emitStatus(c.Status, "")
	return nil
}

func (c *MqttClient) Disconnect() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.cancel != nil {
		c.cancel()
		c.cancel = nil
	}

	if c.Client != nil {
		_ = c.Client.Disconnect(&paho.Disconnect{ReasonCode: 0})
		c.Client = nil
	}
	if c.conn != nil {
		_ = c.conn.Close()
		c.conn = nil
	}

	c.Status = StatusDisconnected
	c.emitStatus(c.Status, "")
	return nil
}

func (c *MqttClient) Publish(topic string, payload []byte, qos byte, retain bool, props *paho.PublishProperties) error {
	c.mu.RLock()
	defer c.mu.RUnlock()

	if c.Status != StatusConnected {
		return fmt.Errorf("client not connected")
	}
	if c.Client == nil {
		return fmt.Errorf("client not initialized")
	}

	_, err := c.Client.Publish(c.ctx, &paho.Publish{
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
	c.mu.RLock()
	defer c.mu.RUnlock()

	if c.Status != StatusConnected {
		return fmt.Errorf("client not connected")
	}
	if c.Client == nil {
		return fmt.Errorf("client not initialized")
	}

	_, err := c.Client.Subscribe(c.ctx, &paho.Subscribe{
		Subscriptions: []paho.SubscribeOptions{
			{Topic: topic, QoS: qos},
		},
	})

	return err
}

func (c *MqttClient) Unsubscribe(topic string) error {
	c.mu.RLock()
	defer c.mu.RUnlock()

	if c.Status != StatusConnected {
		return fmt.Errorf("client not connected")
	}
	if c.Client == nil {
		return fmt.Errorf("client not initialized")
	}

	_, err := c.Client.Unsubscribe(c.ctx, &paho.Unsubscribe{
		Topics: []string{topic},
	})

	return err
}
