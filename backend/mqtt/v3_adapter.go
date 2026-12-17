package mqtt

import (
	"fmt"
	"time"

	mqttv3 "github.com/eclipse/paho.mqtt.golang"
)

func connectV3(c *MqttClient) error {
	scheme := "tcp"
	switch c.Config.Protocol {
	case "tls":
		scheme = "ssl"
	case "ws", "wss":
		scheme = c.Config.Protocol
	}
	brokerURL := fmt.Sprintf("%s://%s:%d", scheme, c.Config.Host, c.Config.Port)
	if c.Config.Protocol == "ws" || c.Config.Protocol == "wss" {
		wsPath := c.Config.WsPath
		if wsPath == "" {
			wsPath = "/mqtt"
		}
		if wsPath[0] != '/' {
			wsPath = "/" + wsPath
		}
		brokerURL += wsPath
	}

	opts := mqttv3.NewClientOptions().
		AddBroker(brokerURL).
		SetClientID(c.Config.ClientID).
		SetCleanSession(c.Config.CleanSession).
		SetKeepAlive(time.Duration(c.Config.KeepAlive) * time.Second).
		SetProtocolVersion(4)

	if c.Config.Username != "" {
		opts.SetUsername(c.Config.Username)
	}
	if c.Config.Password != "" {
		opts.SetPassword(c.Config.Password)
	}
	if c.Config.Protocol == "tls" || c.Config.Protocol == "wss" {
		tlsCfg, err := buildTLSConfig(c.Config)
		if err != nil {
			return err
		}
		opts.SetTLSConfig(tlsCfg)
	}
	if c.Config.LastWill != nil && c.Config.LastWill.Topic != "" {
		opts.SetWill(c.Config.LastWill.Topic, c.Config.LastWill.Payload, c.Config.LastWill.QoS, c.Config.LastWill.Retain)
	}
	opts.SetDefaultPublishHandler(func(_ mqttv3.Client, m mqttv3.Message) {
		c.emitMessage(&Message{
			Topic:     m.Topic(),
			Payload:   m.Payload(),
			QoS:       m.Qos(),
			Retain:    m.Retained(),
			Timestamp: time.Now(),
			Direction: "incoming",
		})
	})
	opts.SetConnectionLostHandler(func(_ mqttv3.Client, err error) {
		c.mu.Lock()
		c.Status = StatusDisconnected
		c.mu.Unlock()
		errMsg := ""
		if err != nil {
			errMsg = err.Error()
		}
		c.emitStatus(StatusDisconnected, errMsg)
	})

	client := mqttv3.NewClient(opts)
	token := client.Connect()
	if !token.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("mqtt 3.1.1 connect timeout")
	}
	if err := token.Error(); err != nil {
		return err
	}
	c.mu.Lock()
	c.v3Client = client
	c.Status = StatusConnected
	c.mu.Unlock()
	c.emitStatus(StatusConnected, "")
	return nil
}

func disconnectV3(c *MqttClient) error {
	c.mu.Lock()
	v3 := c.v3Client
	c.v3Client = nil
	c.Status = StatusDisconnected
	c.mu.Unlock()
	if v3 != nil {
		v3.Disconnect(250)
	}
	c.emitStatus(StatusDisconnected, "")
	return nil
}

func publishV3(c *MqttClient, topic string, payload []byte, qos byte, retain bool) error {
	c.mu.RLock()
	v3 := c.v3Client
	c.mu.RUnlock()
	if v3 == nil {
		return fmt.Errorf("v3 client not initialized")
	}
	tok := v3.Publish(topic, qos, retain, payload)
	if !tok.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("v3 publish timeout")
	}
	if err := tok.Error(); err != nil {
		return err
	}
	c.emitMessage(&Message{
		Topic:     topic,
		Payload:   payload,
		QoS:       qos,
		Retain:    retain,
		Timestamp: time.Now(),
		Direction: "outgoing",
	})
	return nil
}

func subscribeV3(c *MqttClient, topic string, qos byte) error {
	c.mu.RLock()
	v3 := c.v3Client
	c.mu.RUnlock()
	if v3 == nil {
		return fmt.Errorf("v3 client not initialized")
	}
	tok := v3.Subscribe(topic, qos, nil)
	if !tok.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("v3 subscribe timeout")
	}
	return tok.Error()
}

func unsubscribeV3(c *MqttClient, topic string) error {
	c.mu.RLock()
	v3 := c.v3Client
	c.mu.RUnlock()
	if v3 == nil {
		return fmt.Errorf("v3 client not initialized")
	}
	tok := v3.Unsubscribe(topic)
	if !tok.WaitTimeout(10 * time.Second) {
		return fmt.Errorf("v3 unsubscribe timeout")
	}
	return tok.Error()
}
