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
	Latency      float64 `json:"latency"`    // Mean latency in ms
	Throughput   float64 `json:"throughput"` // messages/sec
}

func (c *MqttClient) RunBenchmark(topic string, count int, frequency int) (*BenchmarkStats, error) {
	c.mu.RLock()
	status := c.Status
	ctx := c.ctx
	c.mu.RUnlock()

	if status != StatusConnected {
		return nil, fmt.Errorf("client not connected")
	}
	if count <= 0 {
		return nil, fmt.Errorf("count must be positive")
	}
	if frequency <= 0 {
		return nil, fmt.Errorf("frequency must be greater than zero")
	}

	stats := &BenchmarkStats{}
	interval := time.Second / time.Duration(frequency)
	var wg sync.WaitGroup
	var mu sync.Mutex
	sem := make(chan struct{}, 64)

	startTime := time.Now()

	for i := 0; i < count; i++ {
		if ctx.Err() != nil {
			break
		}

		select {
		case sem <- struct{}{}:
		case <-ctx.Done():
			break
		}
		if ctx.Err() != nil {
			break
		}

		wg.Add(1)
		go func(index int) {
			defer wg.Done()
			defer func() { <-sem }()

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

		if i < count-1 && interval > 0 {
			select {
			case <-ctx.Done():
			case <-time.After(interval):
			}
		}
	}

	wg.Wait()
	duration := time.Since(startTime).Seconds()
	if duration > 0 {
		stats.Throughput = float64(stats.MessagesSent) / duration
	}

	return stats, nil
}
