import React from 'react';
import { Radio, Server, Globe, Settings, Activity } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useMqttStore } from '../store/useMqttStore';

export const AppSidebar: React.FC = () => {
    const { connections, currentView, setView, activeConnectionId, statuses, messages } = useMqttStore();

    const activeConn = connections.find(c => c.id === activeConnectionId);
    const activeStatus = activeConnectionId ? statuses[activeConnectionId] : undefined;

    const activeMessages = activeConnectionId ? (messages[activeConnectionId] || []) : [];
    const inCount = activeMessages.filter(m => m.direction === 'incoming').length;
    const outCount = activeMessages.filter(m => m.direction === 'outgoing').length;

    const renderStatusIndicator = (status?: string) => {
        switch (status) {
            case 'CONNECTED':
                return <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" title="Connected" />;
            case 'CONNECTING':
                return <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse shrink-0" title="Connecting" />;
            case 'ERROR':
                return <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" title="Error" />;
            default:
                return <span className="h-2 w-2 rounded-full border border-zinc-600 bg-transparent shrink-0" title="Offline" />;
        }
    };

    return (
        <aside className="bg-card text-card-foreground flex flex-col h-full w-56 shrink-0 z-40 border-r border-border select-none justify-between overflow-hidden">
            {/* Header */}
            <div className="h-12 px-3 border-b border-border flex items-center justify-between shrink-0 bg-card/50">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                        <Radio className="w-4 h-4" />
                    </div>
                    <span className="font-headline font-bold text-sm tracking-tight text-foreground">
                        MQTTGO
                    </span>
                </div>
                <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0 text-muted-foreground border-border">
                    LOCAL
                </Badge>
            </div>

            {/* Main Navigation & Workspace Summary */}
            <div className="flex-1 flex flex-col justify-between overflow-y-auto py-2">
                {/* Navigation Group */}
                <nav className="px-2 space-y-1">
                    <button
                        onClick={() => setView('connections')}
                        className={cn(
                            "w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer",
                            currentView === 'connections'
                                ? "bg-accent text-accent-foreground font-semibold"
                                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                        )}
                        aria-label="Brokers View"
                    >
                        <div className="flex items-center gap-2.5">
                            <Server className="w-4 h-4 shrink-0" />
                            <span>Brokers</span>
                        </div>
                        <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-mono">
                            {connections.length}
                        </Badge>
                    </button>

                    <button
                        onClick={() => setView('global')}
                        className={cn(
                            "w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer",
                            currentView === 'global'
                                ? "bg-accent text-accent-foreground font-semibold"
                                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                        )}
                        aria-label="Global Stream View"
                    >
                        <div className="flex items-center gap-2.5">
                            <Globe className="w-4 h-4 shrink-0" />
                            <span>Global Stream</span>
                        </div>
                    </button>
                </nav>

                {/* Workspace / Stats Summary Section */}
                <div className="mx-2 my-2 rounded-md border border-border bg-card/60 p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center justify-between">
                        <span>Workspace</span>
                        {renderStatusIndicator(activeStatus)}
                    </div>
                    <div className="text-xs font-medium text-foreground truncate" title={activeConn?.name || (activeConn ? `${activeConn.host}:${activeConn.port}` : "No Broker Selected")}>
                        {activeConn ? (activeConn.name || `${activeConn.host}:${activeConn.port}`) : "No Broker Selected"}
                    </div>
                    {activeConn && (
                        <div className="text-[11px] font-mono text-muted-foreground truncate mb-1">
                            {activeConn.host}:{activeConn.port}
                        </div>
                    )}
                    <div className="mt-2 pt-2 border-t border-border/60 grid grid-cols-2 gap-2 text-[11px] font-mono">
                        <div className="flex flex-col">
                            <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-sans">In</span>
                            <span className="text-foreground font-semibold">{inCount} msgs</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-sans">Out</span>
                            <span className="text-foreground font-semibold">{outCount} msgs</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="p-2 border-t border-border flex items-center justify-between shrink-0 bg-card/50">
                <div className="flex items-center gap-2 px-2 text-[11px] text-muted-foreground">
                    <Activity className="h-3 w-3 text-emerald-500 shrink-0" />
                    <span className="font-mono text-[10px] text-muted-foreground">ONLINE</span>
                </div>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            aria-label="Settings"
                        >
                            <Settings className="w-4 h-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                        Settings
                    </TooltipContent>
                </Tooltip>
            </div>
        </aside>
    );
};

export default AppSidebar;
