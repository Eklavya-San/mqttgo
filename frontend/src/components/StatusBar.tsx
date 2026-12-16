import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Cpu, HardDrive } from 'lucide-react';
import { useMqttStore } from '../store/useMqttStore';
import { EventsOn } from '../../wailsjs/runtime/runtime';
import { cn } from '@/lib/utils';

interface StatusBarProps {
    appVersion: string;
}

const THROUGHPUT_WINDOW_MS = 5000;

export function StatusBar({ appVersion }: StatusBarProps) {
    const connections = useMqttStore(s => s.connections);
    const statuses = useMqttStore(s => s.statuses);
    const activeConnectionId = useMqttStore(s => s.activeConnectionId);
    const messages = useMqttStore(s => s.messages);

    const [sysStats, setSysStats] = useState({ cpu: '0.0%', mem: '0MB' });
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const unlisten = EventsOn('sys:stats', (stats: any) => {
            if (stats) {
                setSysStats(stats);
            }
        });
        return () => unlisten();
    }, []);

    const activeConn = useMemo(
        () => connections.find(c => c.id === activeConnectionId),
        [connections, activeConnectionId]
    );

    const status = activeConnectionId ? statuses[activeConnectionId] : undefined;
    const isConnected = status === 'CONNECTED';
    const isConnecting = status === 'CONNECTING';
    const anyConnected = Object.values(statuses).some(s => s === 'CONNECTED');
    const anyConnecting = Object.values(statuses).some(s => s === 'CONNECTING');
    const systemStatus = isConnected || anyConnected
        ? 'OPERATIONAL'
        : (isConnecting || anyConnecting ? 'CONNECTING' : 'IDLE');

    const allOrActiveMessages = useMemo(() => {
        if (activeConnectionId) {
            return messages[activeConnectionId] ?? [];
        }
        return Object.values(messages).flat();
    }, [activeConnectionId, messages]);

    const latestTimestampMs = useMemo(() => {
        let latest = 0;
        for (const m of allOrActiveMessages) {
            const ts = m.timestampMs ?? 0;
            if (ts > latest) latest = ts;
        }
        return latest;
    }, [allOrActiveMessages]);

    useEffect(() => {
        const current = Date.now();
        setNow(current);
        if (latestTimestampMs === 0 || current - latestTimestampMs > THROUGHPUT_WINDOW_MS) {
            return;
        }
        const timer = setInterval(() => {
            const t = Date.now();
            setNow(t);
            if (t - latestTimestampMs > THROUGHPUT_WINDOW_MS) {
                clearInterval(timer);
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [latestTimestampMs]);

    const messageStats = useMemo(() => {
        let inCount = 0;
        let outCount = 0;
        const topicSet = new Set<string>();

        for (const m of allOrActiveMessages) {
            if (m.direction === 'outgoing') {
                outCount++;
            } else {
                inCount++;
            }
            if (m.topic) {
                topicSet.add(m.topic);
            }
        }

        return {
            inMsgs: inCount.toLocaleString(),
            outMsgs: outCount.toLocaleString(),
            topicCount: topicSet.size,
        };
    }, [allOrActiveMessages]);

    const throughput = useMemo(() => {
        if (allOrActiveMessages.length === 0) return '0 B/s';
        let totalBytes = 0;
        for (const m of allOrActiveMessages) {
            const ts = m.timestampMs ?? 0;
            if (ts > 0 && now - ts <= THROUGHPUT_WINDOW_MS) {
                totalBytes += m.payloadBytes ?? 0;
            }
        }
        if (totalBytes === 0) return '0 B/s';
        const bytesPerSec = totalBytes / (THROUGHPUT_WINDOW_MS / 1000);
        if (bytesPerSec < 1024) return `${bytesPerSec.toFixed(0)} B/s`;
        if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
        return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
    }, [allOrActiveMessages, now]);

    const cpuValue = useMemo(() => {
        const raw = sysStats.cpu || '0.0%';
        const num = parseFloat(raw.replace('%', '')) || 0;
        const color = num > 75 ? 'text-rose-700 dark:text-rose-400 font-bold' : num > 35 ? 'text-amber-700 dark:text-amber-400' : 'text-foreground';
        const text = raw.endsWith('%') ? raw : `${raw}%`;
        return { text: `CPU ${text}`, color };
    }, [sysStats.cpu]);

    const memDisplay = useMemo(() => {
        if (!sysStats.mem) return 'MEM 0.0 MB';
        const cleaned = sysStats.mem.trim();
        if (cleaned.endsWith('MB') && !cleaned.endsWith(' MB')) {
            return `MEM ${cleaned.replace('MB', ' MB')}`;
        }
        if (cleaned.endsWith('GB') && !cleaned.endsWith(' GB')) {
            return `MEM ${cleaned.replace('GB', ' GB')}`;
        }
        if (cleaned.endsWith('KB') && !cleaned.endsWith(' KB')) {
            return `MEM ${cleaned.replace('KB', ' KB')}`;
        }
        return `MEM ${cleaned}`;
    }, [sysStats.mem]);

    return (
        <footer className="h-7 bg-card border-t border-border px-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-muted-foreground select-none shrink-0 z-50">
            <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5">
                    <span
                        className={cn(
                            "font-semibold tracking-tight",
                            systemStatus === 'OPERATIONAL' && "text-emerald-700 dark:text-emerald-400",
                            systemStatus === 'CONNECTING' && "text-blue-700 dark:text-blue-400 animate-pulse",
                            systemStatus === 'IDLE' && "text-muted-foreground"
                        )}
                    >
                        ● {systemStatus}
                    </span>
                </div>

                <span className="h-3 w-px bg-border shrink-0" />

                <div className="flex items-center gap-1.5">
                    <Cpu className="w-3 h-3 text-muted-foreground" />
                    <span className={cn("font-medium tabular-nums", cpuValue.color)}>
                        {cpuValue.text}
                    </span>
                </div>

                <span className="h-3 w-px bg-border shrink-0" />

                <div className="flex items-center gap-1.5">
                    <HardDrive className="w-3 h-3 text-muted-foreground" />
                    <span className="text-foreground font-medium tabular-nums">
                        {memDisplay}
                    </span>
                </div>

                <span className="h-3 w-px bg-border shrink-0" />

                <div className="flex items-center gap-1.5">
                    <Activity className="w-3 h-3 text-muted-foreground" />
                    <span className="text-foreground font-medium tabular-nums">
                        {throughput}
                    </span>
                </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5 tabular-nums">
                    <span>IN: <span className="text-foreground font-medium">{messageStats.inMsgs}</span> msgs</span>
                    <span className="text-border">•</span>
                    <span>OUT: <span className="text-foreground font-medium">{messageStats.outMsgs}</span> msgs</span>
                </div>

                <span className="h-3 w-px bg-border shrink-0" />

                <div className="flex items-center gap-1 tabular-nums">
                    <span className="text-foreground font-medium">{messageStats.topicCount}</span>
                    <span>TOPICS</span>
                </div>

                <span className="h-3 w-px bg-border shrink-0" />

                <div className="flex items-center gap-1.5 tabular-nums">
                    <span>{appVersion.startsWith('v') ? appVersion : `v${appVersion}`}</span>
                    <span className="text-border">•</span>
                    {activeConn ? (
                        <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-[10px] text-foreground font-medium flex items-center gap-1.5 tabular-nums">
                            <span>{activeConn.host}:{activeConn.port}</span>
                            <span className="text-muted-foreground/60">•</span>
                            <span className="text-muted-foreground font-semibold">{(activeConn.protocol || 'tcp').toUpperCase()}</span>
                        </span>
                    ) : (
                        <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-[10px] text-muted-foreground font-medium">
                            NO BROKER
                        </span>
                    )}
                </div>
            </div>
        </footer>
    );
}

export default StatusBar;
