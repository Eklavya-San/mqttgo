package mqtt

import (
	"time"

	"github.com/eclipse/paho.golang/paho"
)

// ConnectionStatus represents the current state of an MQTT client
type ConnectionStatus string

const (
	StatusConnected    ConnectionStatus = "CONNECTED"
	StatusDisconnected ConnectionStatus = "DISCONNECTED"
	StatusConnecting   ConnectionStatus = "CONNECTING"
	StatusError        ConnectionStatus = "ERROR"
)

// ConnectionConfig defines parameters for an MQTT connection
type ConnectionConfig struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Host         string    `json:"host"`
	Port         int       `json:"port"`
	Protocol     string    `json:"protocol"` // tcp, tls, ws, wss
	ClientID     string    `json:"clientId"`
	KeepAlive    uint16    `json:"keepAlive"`
	CleanSession bool      `json:"cleanSession"`
	Username           string         `json:"username"`
	Password           string         `json:"password"`
	AuthMethod         string         `json:"authMethod,omitempty"`
	Version            string         `json:"version"` // 3.1.1 or 5.0
	CAFile             string         `json:"caFile,omitempty"`
	CertFile           string         `json:"certFile,omitempty"`
	KeyFile            string         `json:"keyFile,omitempty"`
	InsecureSkipVerify bool           `json:"insecureSkipVerify,omitempty"`
	ALPNProtocols      []string       `json:"alpnProtocols,omitempty"`
	WsPath             string         `json:"wsPath,omitempty"` // for ws/wss
	LastWill     *LastWill `json:"lastWill,omitempty"`
	Subscriptions []Subscription `json:"subscriptions"`
}

type Subscription struct {
	Topic   string `json:"topic"`
	QoS     byte   `json:"qos"`
	Enabled bool   `json:"enabled"`
}

type LastWill struct {
	Topic   string `json:"topic"`
	Payload string `json:"payload"`
	QoS     byte   `json:"qos"`
	Retain  bool   `json:"retain"`
}

// Message represents an MQTT message
type Message struct {
	ID         string            `json:"id"`
	Topic      string            `json:"topic"`
	Payload    []byte            `json:"payload"`
	QoS        byte              `json:"qos"`
	Retain     bool              `json:"retain"`
	Timestamp  time.Time         `json:"timestamp"`
	Direction  string            `json:"direction"` // incoming or outgoing
	Properties *paho.PublishProperties `json:"properties,omitempty"`
}

type UserPropertyKV struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type PublishPropsInput struct {
	ContentType     string           `json:"contentType,omitempty"`
	ResponseTopic   string           `json:"responseTopic,omitempty"`
	CorrelationData string           `json:"correlationData,omitempty"`
	UserProperties  []UserPropertyKV `json:"userProperties,omitempty"`
}

func (p *PublishPropsInput) ToPaho() *paho.PublishProperties {
	if p == nil {
		return nil
	}
	props := &paho.PublishProperties{
		ContentType:   p.ContentType,
		ResponseTopic: p.ResponseTopic,
	}
	if p.CorrelationData != "" {
		props.CorrelationData = []byte(p.CorrelationData)
	}
	for _, kv := range p.UserProperties {
		if kv.Key != "" {
			props.User = append(props.User, paho.UserProperty{Key: kv.Key, Value: kv.Value})
		}
	}
	if props.ContentType == "" && props.ResponseTopic == "" && len(props.CorrelationData) == 0 && len(props.User) == 0 {
		return nil
	}
	return props
}
