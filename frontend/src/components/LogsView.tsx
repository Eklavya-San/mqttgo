import React from 'react';
import { useMqttStore } from '@/store/useMqttStore';

export const LogsView: React.FC = () => {
    const connections = useMqttStore(s => s.connections);
    const statuses = useMqttStore(s => s.statuses);
    const connectionErrors = useMqttStore(s => s.connectionErrors);

    return (
        <div className="flex-1 p-6 overflow-auto space-y-4">
            <h1 className="text-lg font-semibold">Connection Logs</h1>
            <div className="rounded-lg border bg-card divide-y font-mono text-xs">
                {connections.map((c) => (
                    <div key={c.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <span className="font-semibold">{c.name || c.host}</span>
                        <span className="text-muted-foreground">{statuses[c.id] || 'DISCONNECTED'}</span>
                        <span className="text-destructive truncate max-w-md">{connectionErrors[c.id] || '—'}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default LogsView;
