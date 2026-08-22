import React, { useMemo } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { cn } from '@/lib/utils';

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
        // Estimate throughput: bytes transferred in the last 10 seconds / 10
        const now = new Date().getTime();
        const last10s = activeMessages.filter(m => (now - new Date(m.timestamp).getTime()) < 10000);
        const totalBytes = last10s.reduce((acc, m) => acc + (m.payload?.length || 0), 0);
        return (totalBytes / 1024 / 10).toFixed(1); // KB/s
    }, [activeMessages]);

    const currentStatus = activeConnectionId ? (statuses[activeConnectionId] || 'OFFLINE') : 'OFFLINE';

    const statusDisplay = useMemo(() => {
        switch (currentStatus) {
            case 'CONNECTED':
                return 'Connected';
            case 'CONNECTING':
                return 'Connecting';
            case 'ERROR':
                return 'Error';
            default:
                return 'Offline';
        }
    }, [currentStatus]);

    return (
        <div className="h-9 px-4 flex items-center divide-x divide-border border-b border-border bg-card/40 shrink-0 select-none overflow-x-auto">
            {/* Active Brokers */}
            <div className="flex items-center gap-2 pr-4 shrink-0">
                <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">Brokers</span>
                <span className="text-xs font-mono font-medium text-foreground">{activeNodes} / {totalNodes}</span>
            </div>

            {/* Throughput */}
            <div className="flex items-center gap-2 px-4 shrink-0">
                <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">Throughput</span>
                <span className="text-xs font-mono font-medium text-foreground">{throughput} KB/s</span>
            </div>

            {/* Status Signal */}
            <div className="flex items-center gap-2 px-4 shrink-0">
                <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">Signal</span>
                <div className="flex items-center gap-1.5">
                    <span
                        className={cn(
                            "h-1.5 w-1.5 rounded-full shrink-0",
                            currentStatus === 'CONNECTED' && "bg-emerald-500",
                            currentStatus === 'CONNECTING' && "bg-blue-500 animate-pulse",
                            currentStatus === 'ERROR' && "bg-rose-500",
                            (currentStatus !== 'CONNECTED' && currentStatus !== 'CONNECTING' && currentStatus !== 'ERROR') && "border border-zinc-500 bg-transparent"
                        )}
                    />
                    <span className="text-xs font-mono font-medium text-foreground">{statusDisplay}</span>
                </div>
            </div>

            {/* RAM Cache */}
            <div className="flex items-center gap-2 pl-4 shrink-0">
                <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">Cache</span>
                <span className="text-xs font-mono font-medium text-foreground">{totalCount} msgs</span>
            </div>
        </div>
    );
};

export default MetricsGrid;
