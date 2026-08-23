import React, { useEffect, useState, useMemo } from 'react';
import './App.css';
import { useMqttStore } from './store/useMqttStore';
import { mqtt } from '../wailsjs/go/models';
import { cn } from '@/lib/utils';
import AppSidebar from './components/AppSidebar';
import BrokerNavigationSidebar from './components/BrokerNavigationSidebar';
import MessageStream from './components/MessageStream';
import GlobalStream from './components/GlobalStream';
import CommandMenu from './components/CommandMenu';
import ConnectionModal from './components/ConnectionModal';
import { EventsOn } from '../wailsjs/runtime/runtime';
import appIcon from './assets/images/app_icon.png';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
    ChevronRight,
    AlertCircle,
    Plus,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';

function App() {
    const {
        loadConnections,
        currentView,
        activeConnectionId,
        connections,
        statuses,
        connectionErrors,
        disconnect,
        connect,
        addConnection,
        updateConnection,
        clearMessages,
        exportMessages,
        messages,
        selectedTopicFilter,
        theme,
        setPublisherOpen,
    } = useMqttStore();

    const [sysStats, setSysStats] = useState({ cpu: '0.0%', mem: '0MB' });
    const [appVersion, setAppVersion] = useState('0.0.0');
    const [isAddBrokerModalOpen, setIsAddBrokerModalOpen] = useState(false);
    const [editingBroker, setEditingBroker] = useState<mqtt.ConnectionConfig | null>(null);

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
    const activeError = activeConnectionId ? connectionErrors[activeConnectionId] : undefined;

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
        const color = num > 75 ? 'text-rose-500 font-bold' : num > 35 ? 'text-amber-500' : 'text-foreground';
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

    return (
        <TooltipProvider delayDuration={200}>
            <div className="bg-background text-foreground font-sans overflow-hidden h-screen flex flex-col antialiased">
                <div className="flex flex-1 overflow-hidden">
                    {/* 1st Column: Mini Icon Rail (w-12) */}
                    <AppSidebar />
                    
                    {/* Main Content Workspace */}
                    <main className="flex-1 flex flex-col bg-background overflow-hidden relative">
                        {currentView === 'connections' && (
                            <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
                                <ResizablePanel defaultSize={24} minSize={18} maxSize={40} collapsible>
                                    <BrokerNavigationSidebar />
                                </ResizablePanel>
                                <ResizableHandle withHandle />
                                <ResizablePanel defaultSize={76} minSize={50}>
                                    <div className="flex-1 flex flex-col h-full overflow-hidden">
                                        {!activeConnectionId ? (
                                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-card/20">
                                                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4 shadow-md bg-card/60 border border-border/70 p-2">
                                                    <img src={appIcon} alt="MQTTGO" className="w-full h-full object-contain rounded-xl" />
                                                </div>
                                                <h2 className="text-sm font-semibold text-foreground mb-1 tracking-tight">No Broker Selected</h2>
                                                <p className="text-xs text-muted-foreground max-w-xs leading-relaxed mb-4">
                                                    Select a configured connection from the sidebar or add a new broker to begin monitoring MQTT streams.
                                                </p>
                                                <Button
                                                    size="sm"
                                                    onClick={() => setIsAddBrokerModalOpen(true)}
                                                    className="gap-1.5"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                    <span>Add New Broker</span>
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="flex-1 flex flex-col h-full overflow-hidden">
                                                {/* Modern Breadcrumb Header */}
                                                <header className="h-12 border-b border-border bg-card/60 px-4 flex items-center justify-between shrink-0 select-none">
                                                    {/* Left: Breadcrumbs Trail & Status */}
                                                    <div className="flex items-center gap-2 min-w-0 flex-1 mr-3">
                                                        <span className="text-xs text-muted-foreground font-medium shrink-0">Brokers</span>
                                                        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                                                        <span className="text-xs font-semibold text-foreground truncate max-w-[200px]">
                                                            {activeConn?.name || `${activeConn?.host}:${activeConn?.port}`}
                                                        </span>
                                                        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                                                        <span className="text-xs font-mono text-muted-foreground truncate">
                                                            {selectedTopicFilter || 'Live Stream'}
                                                        </span>

                                                        {/* Status Pill */}
                                                        {isConnected ? (
                                                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium shrink-0 ml-1">
                                                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                                                Live (v{activeConn?.version || '5.0'})
                                                            </Badge>
                                                        ) : isConnecting ? (
                                                            <Badge variant="outline" className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium shrink-0 ml-1">
                                                                <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                                                                Connecting...
                                                            </Badge>
                                                        ) : isError ? (
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <Badge variant="outline" className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 gap-1.5 font-mono text-[10px] h-5 px-2 font-medium shrink-0 ml-1 cursor-help">
                                                                        <AlertCircle className="w-3 h-3 text-rose-500" />
                                                                        Error
                                                                    </Badge>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="bottom" className="max-w-xs text-xs">
                                                                    {activeError || "Connection error. Check credentials or host reachability."}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        ) : (
                                                            <Badge variant="outline" className="bg-muted text-muted-foreground border-border gap-1.5 font-mono text-[10px] h-5 px-2 font-medium shrink-0 ml-1">
                                                                <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground bg-transparent" />
                                                                Offline
                                                            </Badge>
                                                        )}
                                                    </div>

                                                    {/* Right: Actions */}
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <Button 
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => isConnected ? disconnect(activeConnectionId) : activeConn && connect(activeConn)}
                                                            className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent hover:text-accent-foreground"
                                                        >
                                                            {isConnected ? (
                                                                <>
                                                                    <Power className="w-3.5 h-3.5 text-rose-500" />
                                                                    <span>Disconnect</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Play className="w-3.5 h-3.5 text-emerald-500" />
                                                                    <span>Connect</span>
                                                                </>
                                                            )}
                                                        </Button>

                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => setPublisherOpen(true)}
                                                            className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent hover:text-accent-foreground"
                                                        >
                                                            <Send className="w-3.5 h-3.5 text-primary" />
                                                            <span>Publish</span>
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
                                                                            <Power className="h-3.5 w-3.5 text-rose-500" />
                                                                            <span>Disconnect</span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Play className="h-3.5 w-3.5 text-emerald-500" />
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

                                                {/* Main Stream View */}
                                                <div className="flex-1 flex flex-col h-full overflow-hidden">
                                                    <MessageStream />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </ResizablePanel>
                            </ResizablePanelGroup>
                        )}
                        
                        {currentView === 'global' && <GlobalStream />}
                    </main>
                </div>

                {/* Footer Status Bar */}
                <footer className="h-7 bg-card border-t border-border px-3 flex items-center justify-between text-[11px] font-mono text-muted-foreground select-none shrink-0 z-50">
                    {/* Left Section */}
                    <div className="flex items-center gap-3 shrink-0">
                        {/* System Operational Status */}
                        <div className="flex items-center gap-1.5">
                            <span
                                className={cn(
                                    "font-semibold tracking-tight",
                                    systemStatus === 'OPERATIONAL' && "text-emerald-500",
                                    systemStatus === 'CONNECTING' && "text-blue-500 animate-pulse",
                                    systemStatus === 'IDLE' && "text-muted-foreground"
                                )}
                            >
                                ● {systemStatus}
                            </span>
                        </div>

                        <span className="h-3 w-px bg-border shrink-0" />

                        {/* CPU Usage */}
                        <div className="flex items-center gap-1.5">
                            <Cpu className="w-3 h-3 text-muted-foreground" />
                            <span className={cn("font-medium", cpuValue.color)}>
                                {cpuValue.text}
                            </span>
                        </div>

                        <span className="h-3 w-px bg-border shrink-0" />

                        {/* Memory Footprint */}
                        <div className="flex items-center gap-1.5">
                            <HardDrive className="w-3 h-3 text-muted-foreground" />
                            <span className="text-foreground font-medium">
                                {memDisplay}
                            </span>
                        </div>

                        <span className="h-3 w-px bg-border shrink-0" />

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
                            <span className="text-border">•</span>
                            <span>OUT: <span className="text-foreground font-medium">{messageStats.outMsgs}</span> msgs</span>
                        </div>

                        <span className="h-3 w-px bg-border shrink-0" />

                        {/* Active Topics Counter */}
                        <div className="flex items-center gap-1">
                            <span className="text-foreground font-medium">{messageStats.topicCount}</span>
                            <span>TOPICS</span>
                        </div>

                        <span className="h-3 w-px bg-border shrink-0" />

                        {/* Version & Target Badge */}
                        <div className="flex items-center gap-1.5">
                            <span>{appVersion.startsWith('v') ? appVersion : `v${appVersion}`}</span>
                            <span className="text-border">•</span>
                            <span className="px-1.5 py-0.5 rounded bg-muted border border-border text-[10px] text-foreground font-medium flex items-center gap-1.5">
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

            <Toaster theme={theme === 'oled' || theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : 'system'} position="bottom-right" richColors />
        </TooltipProvider>
    );
}

export default App;
