package mqtt

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/base64"
	"fmt"
	"hash"
	"strconv"
	"strings"

	"github.com/eclipse/paho.golang/paho"
	"golang.org/x/crypto/pbkdf2"
)

type scramAuther struct {
	username    string
	password    string
	algorithm   string
	clientNonce string
	clientFirst string
}

func newScramAuther(username, password, algorithm string) (*scramAuther, error) {
	switch algorithm {
	case "SCRAM-SHA-1", "SCRAM-SHA-256", "SCRAM-SHA-512":
	default:
		return nil, fmt.Errorf("unsupported SCRAM algorithm: %s", algorithm)
	}
	nonceBytes := make([]byte, 24)
	if _, err := rand.Read(nonceBytes); err != nil {
		return nil, err
	}
	nonce := base64.StdEncoding.EncodeToString(nonceBytes)
	prepUser := strings.ReplaceAll(strings.ReplaceAll(username, "=", "=3D"), ",", "=2C")
	return &scramAuther{
		username:    username,
		password:    password,
		algorithm:   algorithm,
		clientNonce: nonce,
		clientFirst: fmt.Sprintf("n,,n=%s,r=%s", prepUser, nonce),
	}, nil
}

func (s *scramAuther) ClientFirstBytes() []byte {
	return []byte(s.clientFirst)
}

func (s *scramAuther) hashFunc() (func() hash.Hash, int) {
	switch s.algorithm {
	case "SCRAM-SHA-1":
		return sha1.New, sha1.Size
	case "SCRAM-SHA-512":
		return sha512.New, sha512.Size
	default:
		return sha256.New, sha256.Size
	}
}

func (s *scramAuther) Authenticate(a *paho.Auth) *paho.Auth {
	if a == nil || a.Properties == nil || len(a.Properties.AuthData) == 0 {
		return &paho.Auth{ReasonCode: 0x18}
	}
	serverFirst := string(a.Properties.AuthData)
	kv := map[string]string{}
	for _, part := range strings.Split(serverFirst, ",") {
		if idx := strings.IndexByte(part, '='); idx > 0 {
			kv[part[:idx]] = part[idx+1:]
		}
	}
	rNonce := kv["r"]
	if !strings.HasPrefix(rNonce, s.clientNonce) {
		return &paho.Auth{ReasonCode: 0x87}
	}
	salt, err := base64.StdEncoding.DecodeString(kv["s"])
	if err != nil {
		return &paho.Auth{ReasonCode: 0x87}
	}
	iters, err := strconv.Atoi(kv["i"])
	if err != nil || iters <= 0 {
		return &paho.Auth{ReasonCode: 0x87}
	}

	hFn, hLen := s.hashFunc()
	prepPass := strings.ReplaceAll(strings.ReplaceAll(s.password, "=", "=3D"), ",", "=2C")
	salted := pbkdf2.Key([]byte(prepPass), salt, iters, hLen, hFn)

	macClient := hmac.New(hFn, salted)
	macClient.Write([]byte("Client Key"))
	clientKey := macClient.Sum(nil)

	h := hFn()
	h.Write(clientKey)
	storedKey := h.Sum(nil)

	withoutProof := "c=biws,r=" + rNonce
	authMsg := s.clientFirst[3:] + "," + serverFirst + "," + withoutProof

	macSig := hmac.New(hFn, storedKey)
	macSig.Write([]byte(authMsg))
	clientSig := macSig.Sum(nil)

	proof := make([]byte, len(clientKey))
	for i := range clientKey {
		proof[i] = clientKey[i] ^ clientSig[i]
	}
	finalMsg := withoutProof + ",p=" + base64.StdEncoding.EncodeToString(proof)

	return &paho.Auth{
		ReasonCode: 0x18,
		Properties: &paho.AuthProperties{
			AuthMethod: s.algorithm,
			AuthData:   []byte(finalMsg),
		},
	}
}

func (s *scramAuther) Authenticated() {}
