import React, { useMemo } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Badge } from '@/components/ui/badge';
import { Server, Activity, Signal, Database } from 'lucide-react';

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

    const currentStatus = activeConnectionId ? (statuses[activeConnectionId] || 'OFFLINE') : 'N/A';
    const statusVariant = currentStatus === 'CONNECTED' ? 'secondary' : currentStatus === 'CONNECTING' ? 'default' : currentStatus === 'ERROR' ? 'tertiary' : 'outline';

    return (
        <div className="p-2 grid grid-cols-4 gap-2 bg-surface-container-low shrink-0 border-b border-outline-variant/10">
            {/* Active Brokers */}
            <div className="bg-surface-container p-2.5 rounded-lg border border-outline-variant/10 flex flex-col justify-between hover:border-outline-variant/30 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                        <Server className="w-3.5 h-3.5 text-primary" />
                        <span className="text-[9px] font-bold text-outline uppercase tracking-wider">Brokers</span>
                    </div>
                    <Badge variant={activeNodes > 0 ? "default" : "muted"}>
                        {activeNodes > 0 ? `${activeNodes} active` : 'idle'}
                    </Badge>
                </div>
                <div className="text-xl font-headline font-black text-primary leading-none">
                    {activeNodes} <span className="text-[10px] font-mono text-outline-variant font-normal">/ {totalNodes}</span>
                </div>
            </div>

            {/* Throughput */}
            <div className="bg-surface-container p-2.5 rounded-lg border border-outline-variant/10 flex flex-col justify-between hover:border-outline-variant/30 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-secondary" />
                        <span className="text-[9px] font-bold text-outline uppercase tracking-wider">Throughput</span>
                    </div>
                    <Badge variant="secondary">live</Badge>
                </div>
                <div className="text-xl font-headline font-black text-secondary leading-none">
                    {throughput} <span className="text-[10px] font-mono text-outline-variant font-normal">kb/s</span>
                </div>
            </div>

            {/* Status Signal */}
            <div className="bg-surface-container p-2.5 rounded-lg border border-outline-variant/10 flex flex-col justify-between hover:border-outline-variant/30 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                        <Signal className="w-3.5 h-3.5 text-tertiary" />
                        <span className="text-[9px] font-bold text-outline uppercase tracking-wider">Signal</span>
                    </div>
                    <Badge variant={statusVariant}>{currentStatus}</Badge>
                </div>
                <div className="text-base font-headline font-black text-on-surface leading-none uppercase truncate">
                    {currentStatus}
                </div>
            </div>

            {/* RAM Cache */}
            <div className="bg-surface-container p-2.5 rounded-lg border border-outline-variant/10 flex flex-col justify-between hover:border-outline-variant/30 transition-colors">
                <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-primary-fixed-dim" />
                        <span className="text-[9px] font-bold text-outline uppercase tracking-wider">RAM Cache</span>
                    </div>
                    <Badge variant="outline">{totalCount}/200</Badge>
                </div>
                <div className="text-xl font-headline font-black text-primary-fixed-dim leading-none">
                    {totalCount} <span className="text-[10px] font-mono text-outline-variant font-normal">msgs</span>
                </div>
            </div>
        </div>
    );
};

export default MetricsGrid;

