package main

import (
	"flag"
	"fmt"
	"mqttgo/backend/mqtt"
	"os"
	"os/signal"
	"syscall"
	"time"
)

type cliOptions struct {
	Mode    string
	Config  mqtt.ConnectionConfig
	Topic   string
	Message string
	QoS     int
	Retain  bool
}

func parseArgs(args []string) (cliOptions, error) {
	if len(args) == 0 || (args[0] != "pub" && args[0] != "sub") {
		return cliOptions{}, fmt.Errorf("usage: mqttgo-cli <pub|sub> [flags]")
	}
	opts := cliOptions{Mode: args[0]}
	fs := flag.NewFlagSet(args[0], flag.ContinueOnError)
	fs.StringVar(&opts.Config.Host, "host", "localhost", "MQTT broker host")
	fs.IntVar(&opts.Config.Port, "port", 1883, "MQTT broker port")
	fs.StringVar(&opts.Config.Protocol, "protocol", "tcp", "Protocol: tcp or tls")
	fs.StringVar(&opts.Config.ClientID, "client-id", fmt.Sprintf("mqttgo-cli-%d", time.Now().UnixNano()), "Client ID")
	fs.StringVar(&opts.Config.Username, "username", "", "Username")
	fs.StringVar(&opts.Config.Password, "password", "", "Password")
	fs.StringVar(&opts.Config.CAFile, "ca", "", "CA certificate path")
	fs.StringVar(&opts.Config.CertFile, "cert", "", "Client certificate path")
	fs.StringVar(&opts.Config.KeyFile, "key", "", "Client private key path")
	fs.StringVar(&opts.Topic, "topic", "", "MQTT topic (required)")
	fs.IntVar(&opts.QoS, "qos", 0, "QoS level (0, 1, 2)")
	if opts.Mode == "pub" {
		fs.StringVar(&opts.Message, "message", "", "Payload message")
		fs.BoolVar(&opts.Retain, "retain", false, "Retain flag")
	}
	if err := fs.Parse(args[1:]); err != nil {
		return cliOptions{}, err
	}
	if opts.Topic == "" {
		return cliOptions{}, fmt.Errorf("--topic is required")
	}
	opts.Config.Version = "5.0"
	opts.Config.KeepAlive = 60
	opts.Config.CleanSession = true
	return opts, nil
}

func main() {
	opts, err := parseArgs(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}

	connected := make(chan error, 1)
	client := mqtt.NewMqttClient(
		opts.Config,
		func(msg *mqtt.Message) {
			fmt.Printf("[%s] %s: %s\n", msg.Timestamp.Format(time.RFC3339), msg.Topic, string(msg.Payload))
		},
		func(status mqtt.ConnectionStatus, errStr string) {
			if status == mqtt.StatusConnected {
				select {
				case connected <- nil:
				default:
				}
			} else if status == mqtt.StatusError {
				select {
				case connected <- fmt.Errorf("%s", errStr):
				default:
				}
			}
		},
	)

	if err := client.Connect(); err != nil {
		fmt.Fprintf(os.Stderr, "connect error: %v\n", err)
		os.Exit(1)
	}
	if err := <-connected; err != nil {
		fmt.Fprintf(os.Stderr, "connection failed: %v\n", err)
		os.Exit(1)
	}
	defer client.Disconnect()

	if opts.Mode == "pub" {
		if err := client.Publish(opts.Topic, []byte(opts.Message), byte(opts.QoS), opts.Retain, nil); err != nil {
			fmt.Fprintf(os.Stderr, "publish error: %v\n", err)
			os.Exit(1)
		}
		return
	}

	if err := client.Subscribe(opts.Topic, byte(opts.QoS)); err != nil {
		fmt.Fprintf(os.Stderr, "subscribe error: %v\n", err)
		os.Exit(1)
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh
}
