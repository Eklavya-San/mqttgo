import React, { useEffect, useRef } from 'react';
import { useMqttStore } from '../store/useMqttStore';

const TelemetryStream = () => {
    const { messages, activeConnectionId } = useMqttStore();
    const scrollRef = useRef<HTMLDivElement>(null);

    // Get all messages from all connections or just the active one?
    // Template says "GLOBAL", so let's flatten all messages and sort by time
    const allMessages = Object.values(messages).flat().sort((a, b) => 
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [allMessages]);

    return (
        <div className="h-48 bg-surface-container-lowest flex flex-col border-t border-outline-variant/20 shrink-0">
            <div className="flex justify-between items-center px-2 py-0.5 bg-surface-container-high shrink-0">
                <span className="text-[10px] font-bold text-outline flex items-center gap-2">
                    <span className="material-symbols-outlined text-[12px] text-secondary">terminal</span>
                    GLOBAL TELEMETRY STREAM
                </span>
                <div className="flex gap-4 text-[10px] font-mono">
                    <span className="text-secondary">AUTO-SCROLL: ON</span>
                    <span className="text-primary">LEVEL: VERBOSE</span>
                    <button className="text-outline hover:text-white uppercase font-bold">Clear Logs</button>
                </div>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-1 font-mono text-[10px] leading-tight space-y-0.5">
                {allMessages.length === 0 && (
                    <div className="text-outline-variant italic">Waiting for telemetry data...</div>
                )}
                {allMessages.map((msg) => (
                    <div key={msg.id} className="flex gap-2 group hover:bg-surface-container-low transition-colors px-1">
                        <span className="text-outline shrink-0">
                            [{new Date(msg.timestamp).toLocaleTimeString('en-GB', { hour12: false })}.{new Date(msg.timestamp).getMilliseconds().toString().padStart(3, '0')}]
                        </span>
                        <span className={`${msg.direction === 'incoming' ? 'text-secondary' : 'text-primary'} shrink-0 font-bold w-8`}>
                            {msg.direction === 'incoming' ? 'PUB' : 'SUB'}
                        </span>
                        <span className="text-primary-container truncate max-w-[200px]" title={msg.topic}>
                            {msg.topic}
                        </span>
                        <span className="text-on-surface-variant truncate flex-1">
                            {msg.payload}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default TelemetryStream;
