import React from 'react';
import { useMqttStore } from '../store/useMqttStore';

const TelemetrySidebar = () => {
    const { connections, statuses } = useMqttStore();
    const activeNodes = connections.filter(c => statuses[c.id] === 'CONNECTED');

    return (
        <section className="w-56 bg-surface-container-low border-l border-outline-variant/10 flex flex-col shrink-0">
            <div className="p-3 border-b border-outline-variant/10 bg-surface-container">
                <h2 className="font-headline text-[10px] font-bold uppercase tracking-widest text-primary-fixed-dim">Telemetry</h2>
            </div>
            
            <div className="p-3 space-y-4">
                {/* Network Stats */}
                <div className="space-y-3">
                    <div>
                        <div className="flex justify-between items-end mb-1">
                            <span className="text-[9px] text-outline uppercase font-bold">Latency</span>
                            <span className="text-sm font-headline font-bold text-secondary">24ms</span>
                        </div>
                        <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                            <div className="bg-secondary h-full w-[20%] transition-all duration-1000"></div>
                        </div>
                    </div>
                    <div>
                        <div className="flex justify-between items-end mb-1">
                            <span className="text-[9px] text-outline uppercase font-bold">Throughput</span>
                            <span className="text-sm font-headline font-bold text-primary">12.4 MB/s</span>
                        </div>
                        <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                            <div className="bg-primary h-full w-[45%] transition-all duration-1000"></div>
                        </div>
                    </div>
                    <div>
                        <div className="flex justify-between items-end mb-1">
                            <span className="text-[9px] text-outline uppercase font-bold">Heap Usage</span>
                            <span className="text-sm font-headline font-bold text-on-surface">642 MB</span>
                        </div>
                        <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                            <div className="bg-outline h-full w-[60%] transition-all duration-1000"></div>
                        </div>
                    </div>
                </div>

                {/* Broker Status */}
                <div className="pt-4 border-t border-outline-variant/5">
                    <span className="text-[9px] text-outline uppercase font-bold block mb-2">Active Cluster Nodes</span>
                    <div className="space-y-1.5 overflow-y-auto max-h-40 pr-1">
                        {connections.map((node) => (
                            <div key={node.id} className="flex items-center justify-between text-[10px] font-mono">
                                <span className={`flex items-center gap-1.5 truncate ${statuses[node.id] === 'CONNECTED' ? 'text-on-surface' : 'text-outline-variant'}`}>
                                    <span className={`w-1 h-1 rounded-full ${statuses[node.id] === 'CONNECTED' ? 'bg-secondary' : 'bg-outline'}`}></span> 
                                    {node.name}
                                </span>
                                <span className={statuses[node.id] === 'CONNECTED' ? 'text-secondary font-bold' : 'text-outline'}>
                                    {statuses[node.id] || 'OFFLINE'}
                                </span>
                            </div>
                        ))}
                        {connections.length === 0 && (
                            <div className="text-[9px] text-outline italic">No nodes configured</div>
                        )}
                    </div>
                </div>

                {/* Sparkline Mockup (SVG) */}
                <div className="pt-4">
                    <span className="text-[9px] text-outline uppercase font-bold block mb-2">Traffic Distribution (60s)</span>
                    <div className="h-12 w-full bg-surface-container-lowest rounded p-1 border border-outline-variant/5">
                        <svg className="w-full h-full text-primary opacity-60" viewBox="0 0 100 30" preserveAspectRatio="none">
                            <path 
                                d="M0 20 L10 15 L20 22 L30 10 L40 18 L50 5 L60 12 L70 25 L80 15 L90 20 L100 10" 
                                fill="none" 
                                stroke="currentColor" 
                                strokeLinecap="round" 
                                strokeLinejoin="round" 
                                strokeWidth="1.5"
                            ></path>
                        </svg>
                    </div>
                </div>
            </div>

            <div className="mt-auto p-3 bg-surface-container-lowest/50 border-t border-outline-variant/5">
                <div className="flex items-center justify-between text-[9px] mb-1">
                    <span className="text-outline uppercase">Engine Version</span>
                    <span className="text-primary font-mono font-bold">v1.2.0-std</span>
                </div>
                <div className="flex items-center justify-between text-[9px]">
                    <span className="text-outline uppercase">Node Uptime</span>
                    <span className="text-on-surface-variant font-mono">14d 02h 11m</span>
                </div>
            </div>
        </section>
    );
};

export default TelemetrySidebar;
