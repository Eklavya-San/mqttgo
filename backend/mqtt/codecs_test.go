package mqtt

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"strings"
	"testing"

	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/descriptorpb"
)

func TestEncodeDecodeCBORAndMsgPack(t *testing.T) {
	input := `{"temp":22.5,"unit":"C"}`
	for _, format := range []string{"cbor", "msgpack"} {
		encoded, err := EncodePayload(input, format)
		if err != nil {
			t.Fatalf("EncodePayload(%s) failed: %v", format, err)
		}
		decoded, err := DecodePayload(encoded, format, false)
		if err != nil {
			t.Fatalf("DecodePayload(%s) failed: %v", format, err)
		}
		if !strings.Contains(decoded, `"unit":"C"`) {
			t.Fatalf("unexpected %s decoded output: %s", format, decoded)
		}
	}
}

func TestDecodePayloadWithGzip(t *testing.T) {
	var buf bytes.Buffer
	gw := gzip.NewWriter(&buf)
	_, _ = gw.Write([]byte(`{"ok":true}`))
	_ = gw.Close()

	decoded, err := DecodePayload(buf.Bytes(), "plaintext", true)
	if err != nil {
		t.Fatalf("DecodePayload gunzip failed: %v", err)
	}
	if decoded != `{"ok":true}` {
		t.Fatalf("expected {\"ok\":true}, got %q", decoded)
	}
}

func TestExecuteTransformScript(t *testing.T) {
	script := `execute((val, msgType, dir) => ({ ...val, tag: dir }))`
	out, err := ExecuteTransformScript(script, `{"a":1}`, "JSON", "publish")
	if err != nil {
		t.Fatalf("ExecuteTransformScript failed: %v", err)
	}
	if !strings.Contains(out, `"tag":"publish"`) {
		t.Fatalf("unexpected script output: %s", out)
	}
}

func TestDecodeProtobufPayloadSimple(t *testing.T) {
	strType := descriptorpb.FieldDescriptorProto_TYPE_STRING
	optLabel := descriptorpb.FieldDescriptorProto_LABEL_OPTIONAL
	fds := &descriptorpb.FileDescriptorSet{
		File: []*descriptorpb.FileDescriptorProto{
			{
				Name:    proto.String("sensor.proto"),
				Package: proto.String("telemetry"),
				Syntax:  proto.String("proto3"),
				MessageType: []*descriptorpb.DescriptorProto{
					{
						Name: proto.String("Reading"),
						Field: []*descriptorpb.FieldDescriptorProto{
							{
								Name:     proto.String("device"),
								Number:   proto.Int32(1),
								Label:    &optLabel,
								Type:     &strType,
								JsonName: proto.String("device"),
							},
						},
					},
				},
			},
		},
	}
	fdsBytes, _ := proto.Marshal(fds)
	fdsB64 := base64.StdEncoding.EncodeToString(fdsBytes)

	raw := []byte{0x0a, 0x05, 's', 'e', 'n', 's', '1'}
	out, err := DecodeProtobufPayload(raw, fdsB64, "telemetry.Reading")
	if err != nil {
		t.Fatalf("DecodeProtobufPayload failed: %v", err)
	}
	if !strings.Contains(out, `"sens1"`) {
		t.Fatalf("unexpected protobuf output: %s", out)
	}
}
