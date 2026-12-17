import React, { useMemo } from 'react';
import { useMqttStore } from '@/store/useMqttStore';

export const AnalyticsView: React.FC = () => {
    const messages = useMqttStore(s => s.messages);
    const connections = useMqttStore(s => s.connections);

    const stats = useMemo(() => {
        let total = 0;
        let bytes = 0;
        const perConn: Array<{ name: string; count: number; bytes: number }> = [];
        for (const c of connections) {
            const list = messages[c.id] ?? [];
            const cBytes = list.reduce((acc, m) => acc + (m.payloadBytes ?? 0), 0);
            total += list.length;
            bytes += cBytes;
            perConn.push({ name: c.name || c.host, count: list.length, bytes: cBytes });
        }
        return { total, bytes, perConn };
    }, [messages, connections]);

    return (
        <div className="flex-1 p-6 overflow-auto space-y-6">
            <h1 className="text-lg font-semibold">Traffic Monitor</h1>
            <div className="grid grid-cols-3 gap-4">
                <div className="p-4 rounded-lg border bg-card">
                    <div className="text-xs text-muted-foreground">Buffered Messages</div>
                    <div className="text-2xl font-mono font-bold mt-1">{stats.total}</div>
                </div>
                <div className="p-4 rounded-lg border bg-card">
                    <div className="text-xs text-muted-foreground">Total Payload Bytes</div>
                    <div className="text-2xl font-mono font-bold mt-1">{stats.bytes} B</div>
                </div>
                <div className="p-4 rounded-lg border bg-card">
                    <div className="text-xs text-muted-foreground">Configured Brokers</div>
                    <div className="text-2xl font-mono font-bold mt-1">{connections.length}</div>
                </div>
            </div>
            <div className="rounded-lg border bg-card divide-y">
                {stats.perConn.map((row) => (
                    <div key={row.name} className="px-4 py-2.5 flex justify-between text-sm">
                        <span className="font-medium">{row.name}</span>
                        <span className="font-mono text-muted-foreground">{row.count} msgs · {row.bytes} B</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default AnalyticsView;
