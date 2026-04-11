package mqtt

import (
	"fmt"
	"sync"
	"time"
)

type BenchmarkStats struct {
	MessagesSent int     `json:"messagesSent"`
	SuccessCount int     `json:"successCount"`
	FailureCount int     `json:"failureCount"`
	Latency      float64 `json:"latency"` // Mean latency in ms
	Throughput   float64 `json:"throughput"` // messages/sec
}

func (c *MqttClient) RunBenchmark(topic string, count int, frequency int) (*BenchmarkStats, error) {
	if c.Status != StatusConnected {
		return nil, fmt.Errorf("client not connected")
	}
	if count <= 0 {
		return &BenchmarkStats{}, nil
	}
	if frequency <= 0 {
		return nil, fmt.Errorf("frequency must be greater than zero")
	}

	stats := &BenchmarkStats{}
	interval := time.Second / time.Duration(frequency)
	var wg sync.WaitGroup
	var mu sync.Mutex

	startTime := time.Now()

	for i := 0; i < count; i++ {
		wg.Add(1)
		go func(index int) {
			defer wg.Done()

			startPub := time.Now()
			err := c.Publish(topic, []byte(fmt.Sprintf("bench-msg-%d", index)), 1, false, nil)

			mu.Lock()
			stats.MessagesSent++
			if err != nil {
				stats.FailureCount++
			} else {
				stats.SuccessCount++
				stats.Latency = (stats.Latency*float64(stats.SuccessCount-1) + float64(time.Since(startPub).Milliseconds())) / float64(stats.SuccessCount)
			}
			mu.Unlock()
		}(i)

		time.Sleep(interval)
	}

	wg.Wait()
	duration := time.Since(startTime).Seconds()
	if duration > 0 {
		stats.Throughput = float64(stats.MessagesSent) / duration
	}

	return stats, nil
}
