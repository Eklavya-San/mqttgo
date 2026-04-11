import React, { useEffect, useRef } from 'react';
import { useMqttStore } from '../store/useMqttStore';

const MessageViewer = () => {
    const { activeConnectionId, messages } = useMqttStore();
    const scrollRef = useRef<HTMLDivElement>(null);

    const activeMessages = activeConnectionId ? messages[activeConnectionId] || [] : [];

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [activeMessages]);

    if (!activeConnectionId) {
        return (
            <div className="message-viewer" style={{ justifyContent: 'center', alignItems: 'center', color: 'var(--text-dim)' }}>
                Select a connection to view messages
            </div>
        );
    }

    return (
        <div className="message-viewer" ref={scrollRef}>
            {activeMessages.length === 0 && (
                <div style={{ textAlign: 'center', color: 'var(--text-dim)', marginTop: '20px' }}>
                    No messages yet on this connection.
                </div>
            )}
            {activeMessages.map((msg, i) => (
                <div key={i} className="message-item">
                    <div className="message-header">
                        <span className="message-topic">[{msg.direction.toUpperCase()}] {msg.topic}</span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="message-payload">
                        {msg.payload}
                    </div>
                    {msg.properties && Object.keys(msg.properties).length > 0 && (
                        <div style={{ fontSize: '0.7rem', color: 'var(--accent-green)', marginTop: '4px' }}>
                            Properties: {JSON.stringify(msg.properties)}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
};

export default MessageViewer;
