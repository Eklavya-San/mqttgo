import React, { useMemo } from 'react';
import { useMqttStore } from '../store/useMqttStore';

const MetricsGrid = () => {
    const { connections, statuses, activeConnectionId, messages } = useMqttStore();
    
    const activeNodes = connections.filter(c => statuses[c.id] === 'CONNECTED').length;
    const totalNodes = connections.length;

    const activeMessages = useMemo(() => {
        if (!activeConnectionId) return [];
        return messages[activeConnectionId] || [];
    }, [messages, activeConnectionId]);

    const totalCount = activeMessages.length;
    
    const throughput = useMemo(() => {
        if (activeMessages.length < 2) return '0.0';
        // Simple throughput estimate: sum of payloads in the last 10 seconds / 10
        const now = new Date().getTime();
        const last10s = activeMessages.filter(m => (now - new Date(m.timestamp).getTime()) < 10000);
        const totalBytes = last10s.reduce((acc, m) => acc + (m.payload?.length || 0), 0);
        return (totalBytes / 1024 / 10).toFixed(1); // kb/s
    }, [activeMessages]);

    const errRate = useMemo(() => {
        // Just a placeholder since we don't track errors per message yet
        const isError = activeConnectionId && statuses[activeConnectionId] === 'ERROR';
        return isError ? '100.0' : '0.00';
    }, [statuses, activeConnectionId]);

    return (
        <div className="p-2 grid grid-cols-4 gap-2 bg-surface-container-low shrink-0 border-b border-outline-variant/10">
            <div className="bg-surface-container p-2 border-l-2 border-primary rounded-r-lg">
                <div className="text-[9px] font-bold text-outline uppercase tracking-wider mb-0.5">Active Brokers</div>
                <div className="text-xl font-headline font-black text-primary leading-none">
                    {activeNodes} <span className="text-[10px] font-mono text-outline-variant font-normal">/ {totalNodes}</span>
                </div>
            </div>
            <div className="bg-surface-container p-2 border-l-2 border-secondary rounded-r-lg">
                <div className="text-[9px] font-bold text-outline uppercase tracking-wider mb-0.5">Est. Throughput</div>
                <div className="text-xl font-headline font-black text-secondary leading-none">
                    {throughput} <span className="text-[10px] font-mono text-outline-variant font-normal">kb/s</span>
                </div>
            </div>
            <div className="bg-surface-container p-2 border-l-2 border-tertiary rounded-r-lg">
                <div className="text-[9px] font-bold text-outline uppercase tracking-wider mb-0.5">Status Signal</div>
                <div className="text-xl font-headline font-black text-tertiary leading-none uppercase">
                    {activeConnectionId ? (statuses[activeConnectionId] || 'OFFLINE') : 'N/A'}
                </div>
            </div>
            <div className="bg-surface-container p-2 border-l-2 border-primary-container rounded-r-lg">
                <div className="text-[9px] font-bold text-outline uppercase tracking-wider mb-0.5">RAM Cache</div>
                <div className="text-xl font-headline font-black text-primary-container leading-none">
                    {totalCount} <span className="text-[10px] font-mono text-outline-variant font-normal">msgs</span>
                </div>
            </div>
        </div>
    );
};

export default MetricsGrid;
