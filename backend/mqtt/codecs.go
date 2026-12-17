package mqtt

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"github.com/fxamacker/cbor/v2"
	"github.com/hamba/avro/v2"
	"github.com/vmihailenco/msgpack/v5"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protodesc"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"
	"google.golang.org/protobuf/types/dynamicpb"
)

func DecodePayload(raw []byte, format string, gunzip bool) (string, error) {
	data := raw
	if gunzip {
		gr, err := gzip.NewReader(bytes.NewReader(raw))
		if err != nil {
			return "", fmt.Errorf("gzip decode failed: %w", err)
		}
		defer gr.Close()
		data, err = io.ReadAll(io.LimitReader(gr, 10<<20))
		if err != nil {
			return "", fmt.Errorf("gzip read failed: %w", err)
		}
	}

	switch strings.ToLower(format) {
	case "", "plaintext", "json":
		return string(data), nil
	case "cbor":
		var v interface{}
		if err := cbor.Unmarshal(data, &v); err != nil {
			return "", err
		}
		b, err := json.Marshal(v)
		return string(b), err
	case "msgpack":
		var v interface{}
		if err := msgpack.Unmarshal(data, &v); err != nil {
			return "", err
		}
		b, err := json.Marshal(v)
		return string(b), err
	default:
		return "", fmt.Errorf("unsupported decode format: %s", format)
	}
}

func DecodeAvroPayload(raw []byte, schemaJSON string) (string, error) {
	schema, err := avro.Parse(schemaJSON)
	if err != nil {
		return "", fmt.Errorf("invalid avro schema: %w", err)
	}
	var out interface{}
	if err := avro.Unmarshal(schema, raw, &out); err != nil {
		return "", fmt.Errorf("avro decode failed: %w", err)
	}
	b, err := json.MarshalIndent(out, "", "  ")
	return string(b), err
}

func DecodeProtobufPayload(raw []byte, descriptorSetB64 string, messageName string) (string, error) {
	fdsBytes, err := base64.StdEncoding.DecodeString(descriptorSetB64)
	if err != nil {
		return "", fmt.Errorf("invalid base64 descriptor set: %w", err)
	}
	var fds descriptorpb.FileDescriptorSet
	if err := proto.Unmarshal(fdsBytes, &fds); err != nil {
		return "", fmt.Errorf("invalid FileDescriptorSet: %w", err)
	}
	files, err := protodesc.NewFiles(&fds)
	if err != nil {
		return "", fmt.Errorf("failed to build proto registry: %w", err)
	}
	desc, err := files.FindDescriptorByName(protoreflect.FullName(messageName))
	if err != nil {
		return "", fmt.Errorf("message %q not found: %w", messageName, err)
	}
	md, ok := desc.(protoreflect.MessageDescriptor)
	if !ok {
		return "", fmt.Errorf("%q is not a message descriptor", messageName)
	}
	msg := dynamicpb.NewMessage(md)
	if err := proto.Unmarshal(raw, msg); err != nil {
		return "", fmt.Errorf("protobuf unmarshal failed: %w", err)
	}
	out, err := protojson.MarshalOptions{Multiline: true, Indent: "  "}.Marshal(msg)
	return string(out), err
}

func EncodePayload(text string, format string) ([]byte, error) {
	switch strings.ToLower(format) {
	case "", "plaintext", "json":
		return []byte(text), nil
	case "cbor":
		var v interface{}
		if err := json.Unmarshal([]byte(text), &v); err != nil {
			return nil, err
		}
		return cbor.Marshal(v)
	case "msgpack":
		var v interface{}
		if err := json.Unmarshal([]byte(text), &v); err != nil {
			return nil, err
		}
		return msgpack.Marshal(v)
	default:
		return nil, fmt.Errorf("unsupported encode format: %s", format)
	}
}
