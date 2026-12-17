package main

import "testing"

func TestParseCLIArgsPub(t *testing.T) {
	opts, err := parseArgs([]string{
		"pub", "--host", "broker.emqx.io", "--port", "1883",
		"--topic", "sensors/temp", "--message", "22.5", "--qos", "1", "--retain",
	})
	if err != nil {
		t.Fatalf("parseArgs failed: %v", err)
	}
	if opts.Mode != "pub" || opts.Config.Host != "broker.emqx.io" || opts.Config.Port != 1883 {
		t.Fatalf("unexpected opts: %+v", opts)
	}
	if opts.Topic != "sensors/temp" || opts.Message != "22.5" || opts.QoS != 1 || !opts.Retain {
		t.Fatalf("unexpected pub fields: %+v", opts)
	}
}

func TestParseCLIArgsMissingTopic(t *testing.T) {
	if _, err := parseArgs([]string{"sub", "--host", "localhost"}); err == nil {
		t.Fatal("expected error when --topic is missing")
	}
}
