import React, { useEffect, useState, useMemo } from 'react';
import './App.css';
import { useMqttStore } from './store/useMqttStore';
import { mqtt } from '../wailsjs/go/models';
import { cn } from '@/lib/utils';
import AppSidebar from './components/AppSidebar';
import ConnectionSidebar from './components/ConnectionSidebar';
import SubscriptionSidebar from './components/SubscriptionSidebar';
import MessageStream from './components/MessageStream';
import MetricsGrid from './components/MetricsGrid';
import StreamView from './components/StreamView';
import GlobalStream from './components/GlobalStream';
import CommandMenu from './components/CommandMenu';
import ConnectionModal from './components/ConnectionModal';
import { EventsOn } from '../wailsjs/runtime/runtime';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import {
    Network,
    Power,
    Play,
    Settings,
    Activity,
    Cpu,
    HardDrive,
    MoreVertical,
    Send,
    Download,
    RotateCcw,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';

function App() {
    const {
        loadConnections,
        currentView,
        activeConnectionId,
        connections,
        statuses,
        disconnect,
        connect,
        addConnection,
        updateConnection,
        clearMessages,
        exportMessages,
        publish,
        messages,
    } = useMqttStore();

    const [sysStats, setSysStats] = useState({ cpu: '0.0%', mem: '0MB' });
    const [appVersion, setAppVersion] = useState('0.0.0');
    const [isAddBrokerModalOpen, setIsAddBrokerModalOpen] = useState(false);
    const [editingBroker, setEditingBroker] = useState<mqtt.ConnectionConfig | null>(null);

    // Quick Publish State
    const [isQuickPublishOpen, setIsQuickPublishOpen] = useState(false);
    const [quickPubTopic, setQuickPubTopic] = useState('test/topic');
    const [quickPubPayload, setQuickPubPayload] = useState('{"status": "ok"}');
    const [quickPubQos, setQuickPubQos] = useState(1);
    const [quickPubRetain, setQuickPubRetain] = useState(false);

    useEffect(() => {
        loadConnections();
        
        // Fetch version from backend
        import('../wailsjs/go/main/App').then(Backend => {
            Backend.GetAppVersion().then(setAppVersion);
        });

        const unlisten = EventsOn('sys:stats', (stats: any) => {
            setSysStats(stats);
        });
        return () => unlisten();
    }, []);

    const activeConn = connections.find(c => c.id === activeConnectionId);
    const status = activeConnectionId ? statuses[activeConnectionId] : undefined;
    const isConnected = status === 'CONNECTED';
    const isConnecting = status === 'CONNECTING';
    const isError = status === 'ERROR';

    const allOrActiveMessages = useMemo(() => {
        if (activeConnectionId && messages[activeConnectionId]) {
            return messages[activeConnectionId];
        }
        return Object.values(messages).flat();
    }, [activeConnectionId, messages]);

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
        const now = Date.now();
        const windowMs = 5000;
        const recent = allOrActiveMessages.filter(m => {
            if (!m.timestamp) return false;
            return (now - new Date(m.timestamp).getTime()) <= windowMs;
        });
        if (recent.length === 0) return '0 B/s';
        const totalBytes = recent.reduce((acc, m) => acc + (m.payload?.length || 0), 0);
        const bytesPerSec = totalBytes / (windowMs / 1000);
        if (bytesPerSec === 0) return '0 B/s';
        if (bytesPerSec < 1024) return `${bytesPerSec.toFixed(0)} B/s`;
        if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
        return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
    }, [allOrActiveMessages]);

    const anyConnected = Object.values(statuses).some(s => s === 'CONNECTED');
    const anyConnecting = Object.values(statuses).some(s => s === 'CONNECTING');
    const systemStatus = isConnected || anyConnected
        ? 'OPERATIONAL'
        : (isConnecting || anyConnecting ? 'CONNECTING' : 'IDLE');

    const cpuValue = useMemo(() => {
        const raw = sysStats.cpu || '0.0%';
        const num = parseFloat(raw.replace('%', '')) || 0;
        const color = num > 75 ? 'text-rose-400' : num > 35 ? 'text-amber-400' : 'text-foreground';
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

    const handleExportCsv = async () => {
        if (!activeConnectionId) return;
        try {
            await exportMessages(activeConnectionId, 'csv');
            toast.success("Messages exported to CSV");
        } catch (err: any) {
            toast.error(`Export failed: ${err?.message || err}`);
        }
    };

    const handleExportJson = async () => {
        if (!activeConnectionId) return;
        try {
            await exportMessages(activeConnectionId, 'json');
            toast.success("Messages exported to JSON");
        } catch (err: any) {
            toast.error(`Export failed: ${err?.message || err}`);
        }
    };

    const handleQuickPublish = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeConnectionId || !quickPubTopic) return;
        try {
            await publish(activeConnectionId, quickPubTopic, quickPubPayload, quickPubQos, quickPubRetain);
            toast.success(`Published message to ${quickPubTopic}`);
            setIsQuickPublishOpen(false);
        } catch (err: any) {
            toast.error(`Publish failed: ${err?.message || err}`);
        }
    };

    return (
        <TooltipProvider delayDuration={200}>
            <div className="bg-background text-foreground font-sans overflow-hidden h-screen flex flex-col">
                <div className="flex flex-1 overflow-hidden">
                    {/* 1st Column: App Sidebar */}
                    <AppSidebar />
                    
                    {/* Main Content */}
                    <main className="flex-1 flex flex-col bg-background overflow-hidden relative">
                        {currentView === 'connections' && (
                            <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
                                <ResizablePanel defaultSize={20} minSize={15} maxSize={35} collapsible>
                                    <ConnectionSidebar />
                                </ResizablePanel>
                                <ResizableHandle withHandle />
                                <ResizablePanel defaultSize={20} minSize={15} maxSize={35} collapsible>
                                    <SubscriptionSidebar />
                                </ResizablePanel>
                                <ResizableHandle withHandle />
                                <ResizablePanel defaultSize={60} minSize={40}>
                                    <div className="flex-1 flex flex-col h-full overflow-hidden">
                                        {!activeConnectionId ? (
                                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-card/20">
                                                <div className="w-14 h-14 bg-muted/30 rounded-xl flex items-center justify-center text-muted-foreground border border-border mb-4">
                                                    <Network className="w-7 h-7" />
                                                </div>
                                                <h2 className="text-sm font-semibold text-foreground mb-1 tracking-tight">No Broker Selected</h2>
                                                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                                                    Select a configured connection from the sidebar or add a new broker to begin monitoring MQTT streams.
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="flex-1 flex flex-col h-full overflow-hidden">
                                                {/* Active Connection Header */}
                                                <header className="h-12 border-b border-border bg-card/60 px-4 flex items-center justify-between shrink-0 select-none">
                                                    {/* Left: Dot, Name, Host:Port, Status Badge */}
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        {isConnected ? (
                                                            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" title="Connected" />
                                                        ) : isConnecting ? (
                                                            <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse shrink-0" title="Connecting" />
                                                        ) : isError ? (
                                                            <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" title="Error" />
                                                        ) : (
                                                            <span className="h-2 w-2 rounded-full border border-zinc-600 bg-transparent shrink-0" title="Offline" />
                                                        )}
                                                        <div className="flex flex-col min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs font-semibold text-foreground truncate">
                                                                    {activeConn?.name || `${activeConn?.host}:${activeConn?.port}`}
                                                                </span>
                                                                {isConnected ? (
                                                                    <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium">
                                                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                                                        Live (v{activeConn?.version || '5.0'})
                                                                    </Badge>
                                                                ) : isConnecting ? (
                                                                    <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/20 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium">
                                                                        <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                                                                        Connecting...
                                                                    </Badge>
                                                                ) : isError ? (
                                                                    <Badge variant="outline" className="bg-rose-500/10 text-rose-400 border-rose-500/20 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium">
                                                                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                                                                        Error
                                                                    </Badge>
                                                                ) : (
                                                                    <Badge variant="outline" className="bg-zinc-500/10 text-muted-foreground border-zinc-700/30 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium">
                                                                        <span className="h-1.5 w-1.5 rounded-full border border-zinc-500 bg-transparent" />
                                                                        Offline
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            <span className="text-[11px] font-mono text-muted-foreground truncate">
                                                                {activeConn?.host}:{activeConn?.port}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Right: Actions */}
                                                    <div className="flex items-center gap-2">
                                                        <Button 
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => isConnected ? disconnect(activeConnectionId) : activeConn && connect(activeConn)}
                                                            className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent hover:text-accent-foreground"
                                                        >
                                                            {isConnected ? (
                                                                <>
                                                                    <Power className="w-3.5 h-3.5 text-rose-400" />
                                                                    <span>Disconnect</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                                                                    <span>Connect</span>
                                                                </>
                                                            )}
                                                        </Button>

                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => setIsQuickPublishOpen(true)}
                                                            className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent hover:text-accent-foreground"
                                                        >
                                                            <Send className="w-3.5 h-3.5 text-primary" />
                                                            <span>Quick Publish</span>
                                                        </Button>

                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button 
                                                                    variant="ghost" 
                                                                    size="icon" 
                                                                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                                                    aria-label="Broker options"
                                                                >
                                                                    <MoreVertical className="w-4 h-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" className="w-48">
                                                                <DropdownMenuItem
                                                                    onClick={() => isConnected ? disconnect(activeConnectionId) : activeConn && connect(activeConn)}
                                                                    className="cursor-pointer gap-2"
                                                                >
                                                                    {isConnected ? (
                                                                        <>
                                                                            <Power className="h-3.5 w-3.5 text-rose-400" />
                                                                            <span>Disconnect</span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Play className="h-3.5 w-3.5 text-emerald-400" />
                                                                            <span>Connect</span>
                                                                        </>
                                                                    )}
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() => setEditingBroker(activeConn || null)}
                                                                    className="cursor-pointer gap-2"
                                                                >
                                                                    <Settings className="h-3.5 w-3.5" />
                                                                    <span>Broker Settings</span>
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={handleExportCsv}
                                                                    className="cursor-pointer gap-2"
                                                                >
                                                                    <Download className="h-3.5 w-3.5" />
                                                                    <span>Export to CSV</span>
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={handleExportJson}
                                                                    className="cursor-pointer gap-2"
                                                                >
                                                                    <Download className="h-3.5 w-3.5" />
                                                                    <span>Export to JSON</span>
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() => {
                                                                        if (activeConnectionId) {
                                                                            clearMessages(activeConnectionId);
                                                                            toast.success("Message buffer cleared");
                                                                        }
                                                                    }}
                                                                    className="cursor-pointer gap-2"
                                                                >
                                                                    <RotateCcw className="h-3.5 w-3.5" />
                                                                    <span>Clear Buffer</span>
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </header>

                                                {/* Metrics and Stream */}
                                                <div className="flex-1 flex flex-col h-full overflow-hidden">
                                                    <MetricsGrid />
                                                    <MessageStream />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </ResizablePanel>
                            </ResizablePanelGroup>
                        )}
                        
                        {currentView === 'global' && <GlobalStream />}
                        
                        {currentView === 'streams' && <StreamView />}

                        {(currentView === 'analytics' || currentView === 'logs') && (
                            <div className="flex-1 flex items-center justify-center text-muted-foreground uppercase font-semibold tracking-wider text-sm opacity-50">
                                {currentView} view coming soon
                            </div>
                        )}
                    </main>
                </div>

                <footer className="h-7 bg-card/90 border-t border-border/40 px-3 flex items-center justify-between text-[11px] font-mono text-muted-foreground select-none shrink-0 z-50">
                    {/* Left Section */}
                    <div className="flex items-center gap-3 shrink-0">
                        {/* System Operational Status */}
                        <div className="flex items-center gap-1.5">
                            <span
                                className={cn(
                                    "font-semibold tracking-tight",
                                    systemStatus === 'OPERATIONAL' && "text-emerald-400",
                                    systemStatus === 'CONNECTING' && "text-blue-400 animate-pulse",
                                    systemStatus === 'IDLE' && "text-zinc-400"
                                )}
                            >
                                ● {systemStatus}
                            </span>
                        </div>

                        <span className="h-3 w-px bg-border/40 shrink-0" />

                        {/* CPU Usage */}
                        <div className="flex items-center gap-1.5">
                            <Cpu className="w-3 h-3 text-muted-foreground" />
                            <span className={cn("font-medium", cpuValue.color)}>
                                {cpuValue.text}
                            </span>
                        </div>

                        <span className="h-3 w-px bg-border/40 shrink-0" />

                        {/* Memory Footprint */}
                        <div className="flex items-center gap-1.5">
                            <HardDrive className="w-3 h-3 text-muted-foreground" />
                            <span className="text-foreground font-medium">
                                {memDisplay}
                            </span>
                        </div>

                        <span className="h-3 w-px bg-border/40 shrink-0" />

                        {/* Active Broker Throughput */}
                        <div className="flex items-center gap-1.5">
                            <Activity className="w-3 h-3 text-muted-foreground" />
                            <span className="text-foreground font-medium">
                                {throughput}
                            </span>
                        </div>
                    </div>

                    {/* Right Section */}
                    <div className="flex items-center gap-3 shrink-0">
                        {/* Message Stats */}
                        <div className="flex items-center gap-1.5">
                            <span>IN: <span className="text-foreground font-medium">{messageStats.inMsgs}</span> msgs</span>
                            <span className="text-border/80">•</span>
                            <span>OUT: <span className="text-foreground font-medium">{messageStats.outMsgs}</span> msgs</span>
                        </div>

                        <span className="h-3 w-px bg-border/40 shrink-0" />

                        {/* Active Topics Counter */}
                        <div className="flex items-center gap-1">
                            <span className="text-foreground font-medium">{messageStats.topicCount}</span>
                            <span>TOPICS</span>
                        </div>

                        <span className="h-3 w-px bg-border/40 shrink-0" />

                        {/* Version & Target Badge */}
                        <div className="flex items-center gap-1.5">
                            <span>{appVersion.startsWith('v') ? appVersion : `v${appVersion}`}</span>
                            <span className="text-border/80">•</span>
                            <span className="px-1.5 py-0.5 rounded bg-muted/50 border border-border/50 text-[10px] text-foreground font-medium flex items-center gap-1.5">
                                <span>127.0.0.1</span>
                                <span className="text-muted-foreground/60">•</span>
                                <span className="text-muted-foreground font-semibold">LOCAL</span>
                            </span>
                        </div>
                    </div>
                </footer>
            </div>
            
            <CommandMenu onOpenAddBroker={() => setIsAddBrokerModalOpen(true)} />
            
            {/* Add Broker Modal */}
            {isAddBrokerModalOpen && (
                <ConnectionModal 
                    onClose={() => setIsAddBrokerModalOpen(false)} 
                    onSave={(config) => addConnection(config)} 
                />
            )}

            {/* Edit Broker Modal */}
            {editingBroker && (
                <ConnectionModal 
                    initialConfig={editingBroker}
                    onClose={() => setEditingBroker(null)} 
                    onSave={(config) => updateConnection(config)} 
                />
            )}

            {/* Quick Publish Dialog */}
            <Dialog open={isQuickPublishOpen} onOpenChange={setIsQuickPublishOpen}>
                <DialogContent className="sm:max-w-[480px]">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-semibold text-foreground tracking-normal font-sans">Quick Publish</DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Publish an MQTT message directly to {activeConn?.name || 'the active broker'}.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleQuickPublish} className="space-y-3.5 py-1">
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-foreground">Topic</label>
                            <Input
                                placeholder="e.g. sensors/temperature"
                                value={quickPubTopic}
                                onChange={(e) => setQuickPubTopic(e.target.value)}
                                required
                                className="font-mono text-xs"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-foreground">QoS Level</label>
                                <select
                                    value={quickPubQos}
                                    onChange={(e) => setQuickPubQos(Number(e.target.value))}
                                    className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground ring-offset-background focus:outline-none focus:ring-1 focus:ring-ring"
                                >
                                    <option value={0}>0 - At most once</option>
                                    <option value={1}>1 - At least once</option>
                                    <option value={2}>2 - Exactly once</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-2 pt-6">
                                <input
                                    type="checkbox"
                                    id="quick-pub-retain"
                                    checked={quickPubRetain}
                                    onChange={(e) => setQuickPubRetain(e.target.checked)}
                                    className="h-4 w-4 rounded border-input text-primary focus:ring-1 focus:ring-ring"
                                />
                                <label htmlFor="quick-pub-retain" className="text-xs font-medium text-foreground cursor-pointer">
                                    Retain Message
                                </label>
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-foreground">Payload</label>
                            <Textarea
                                placeholder='{"status": "ok", "value": 42}'
                                value={quickPubPayload}
                                onChange={(e) => setQuickPubPayload(e.target.value)}
                                rows={4}
                                className="font-mono text-xs resize-none"
                            />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => setIsQuickPublishOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" size="sm" className="gap-1.5">
                                <Send className="w-3.5 h-3.5" />
                                Publish
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Toaster theme="dark" position="bottom-right" richColors />
        </TooltipProvider>
    );
}

export default App;
