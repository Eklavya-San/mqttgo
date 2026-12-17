import React, { useEffect, useRef, useState } from 'react';
import './App.css';
import { useMqttStore } from './store/useMqttStore';
import { mqtt } from '../wailsjs/go/models';
import { cn } from '@/lib/utils';
import AppSidebar from './components/AppSidebar';
import BrokerNavigationSidebar from './components/BrokerNavigationSidebar';
import MessageStream from './components/MessageStream';
import GlobalStream from './components/GlobalStream';
import PayloadInspector from './components/PayloadInspector';
import CommandMenu from './components/CommandMenu';
import ConnectionModal from './components/ConnectionModal';
import StatusBar from './components/StatusBar';
import AnalyticsView from './components/AnalyticsView';
import LogsView from './components/LogsView';
import SettingsView from './components/SettingsView';
import ScriptsView from './components/ScriptsView';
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
import type { ImperativePanelHandle } from 'react-resizable-panels';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import {
    Network,
    Power,
    Play,
    Settings,
    MoreVertical,
    Send,
    Download,
    ChevronRight,
    AlertCircle,
    Plus,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { EventsOn } from '../wailsjs/runtime/runtime';

function App() {
    const loadConnections = useMqttStore(s => s.loadConnections);
    const currentView = useMqttStore(s => s.currentView);
    const activeConnectionId = useMqttStore(s => s.activeConnectionId);
    const connections = useMqttStore(s => s.connections);
    const statuses = useMqttStore(s => s.statuses);
    const connectionErrors = useMqttStore(s => s.connectionErrors);
    const disconnect = useMqttStore(s => s.disconnect);
    const connect = useMqttStore(s => s.connect);
    const addConnection = useMqttStore(s => s.addConnection);
    const updateConnection = useMqttStore(s => s.updateConnection);
    const exportMessages = useMqttStore(s => s.exportMessages);
    const selectedTopicFilter = useMqttStore(s => s.selectedTopicFilter);
    const theme = useMqttStore(s => s.theme);
    const setPublisherOpen = useMqttStore(s => s.setPublisherOpen);
    const togglePublisher = useMqttStore(s => s.togglePublisher);
    const isExplorerOpen = useMqttStore(s => s.isExplorerOpen);
    const toggleExplorer = useMqttStore(s => s.toggleExplorer);
    const isInspectorOpen = useMqttStore(s => s.isInspectorOpen);
    const setInspectorOpen = useMqttStore(s => s.setInspectorOpen);
    const toggleInspector = useMqttStore(s => s.toggleInspector);

    const explorerPanelRef = useRef<ImperativePanelHandle>(null);

    const [appVersion, setAppVersion] = useState('0.0.0');
    const [isAddBrokerModalOpen, setIsAddBrokerModalOpen] = useState(false);
    const [editingBroker, setEditingBroker] = useState<mqtt.ConnectionConfig | null>(null);
    const [isDesktop, setIsDesktop] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth >= 1100 : true
    );

    useEffect(() => {
        const mq = window.matchMedia('(min-width: 1100px)');
        const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
        setIsDesktop(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
                const key = e.key.toLowerCase();
                if (key === 'i') {
                    e.preventDefault();
                    toggleInspector();
                } else if (key === 'b') {
                    e.preventDefault();
                    toggleExplorer();
                } else if (key === 'p') {
                    e.preventDefault();
                    if (currentView === 'connections' && activeConnectionId) {
                        togglePublisher();
                    }
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [toggleInspector, toggleExplorer, togglePublisher, currentView, activeConnectionId]);

    useEffect(() => {
        const panel = explorerPanelRef.current;
        if (!panel) return;
        if (isExplorerOpen && panel.isCollapsed()) {
            panel.expand();
        } else if (!isExplorerOpen && !panel.isCollapsed()) {
            panel.collapse();
        }
    }, [isExplorerOpen, currentView]);

    useEffect(() => {
        loadConnections();
        
        // Fetch version from backend
        import('../wailsjs/go/main/App').then(Backend => {
            Backend.GetAppVersion().then(setAppVersion);
        });
    }, []);

    useEffect(() => {
        const unsubs = [
            EventsOn('menu:toggle-explorer', () => toggleExplorer()),
            EventsOn('menu:toggle-inspector', () => toggleInspector()),
            EventsOn('menu:toggle-publisher', () => togglePublisher()),
            EventsOn('menu:new-connection', () => setIsAddBrokerModalOpen(true)),
            EventsOn('menu:export-messages', () => {
                if (activeConnectionId) {
                    exportMessages(activeConnectionId, 'json');
                }
            }),
            EventsOn('menu:check-updates', () => {
                toast.info('Checking for updates...');
            }),
        ];
        return () => unsubs.forEach(unsub => unsub());
    }, [activeConnectionId, exportMessages, toggleExplorer, toggleInspector, togglePublisher]);

    const activeConn = connections.find(c => c.id === activeConnectionId);
    const status = activeConnectionId ? statuses[activeConnectionId] : undefined;
    const isConnected = status === 'CONNECTED';
    const isConnecting = status === 'CONNECTING';
    const isError = status === 'ERROR';
    const activeError = activeConnectionId ? connectionErrors[activeConnectionId] : undefined;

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
                                <ResizablePanel
                                    ref={explorerPanelRef}
                                    id="sidebar"
                                    order={1}
                                    defaultSize={24}
                                    minSize={18}
                                    maxSize={40}
                                    collapsible
                                    onCollapse={() => {
                                        if (useMqttStore.getState().isExplorerOpen) {
                                            toggleExplorer();
                                        }
                                    }}
                                    onExpand={() => {
                                        if (!useMqttStore.getState().isExplorerOpen) {
                                            toggleExplorer();
                                        }
                                    }}
                                >
                                    <BrokerNavigationSidebar />
                                </ResizablePanel>
                                <ResizableHandle withHandle />
                                <ResizablePanel id="stream" order={2} defaultSize={76} minSize={35}>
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
                                {isDesktop && isInspectorOpen && (
                                    <>
                                        <ResizableHandle withHandle />
                                        <ResizablePanel
                                            id="inspector"
                                            order={3}
                                            defaultSize={30}
                                            minSize={22}
                                            maxSize={45}
                                            collapsible
                                            onCollapse={() => setInspectorOpen(false)}
                                        >
                                            <PayloadInspector />
                                        </ResizablePanel>
                                    </>
                                )}
                            </ResizablePanelGroup>
                        )}
                        
                        {currentView === 'global' && (
                            <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
                                <ResizablePanel id="global-stream" order={1} defaultSize={isDesktop && isInspectorOpen ? 70 : 100} minSize={40}>
                                    <GlobalStream />
                                </ResizablePanel>
                                {isDesktop && isInspectorOpen && (
                                    <>
                                        <ResizableHandle withHandle />
                                        <ResizablePanel
                                            id="global-inspector"
                                            order={2}
                                            defaultSize={30}
                                            minSize={22}
                                            maxSize={45}
                                            collapsible
                                            onCollapse={() => setInspectorOpen(false)}
                                        >
                                            <PayloadInspector />
                                        </ResizablePanel>
                                    </>
                                )}
                            </ResizablePanelGroup>
                        )}

                        {currentView === 'analytics' && <AnalyticsView />}
                        {currentView === 'logs' && <LogsView />}
                        {currentView === 'scripts' && <ScriptsView />}
                        {currentView === 'settings' && <SettingsView />}

                        {!isDesktop && (
                            <Sheet open={isInspectorOpen} onOpenChange={setInspectorOpen}>
                                <SheetContent
                                    side="right"
                                    className="w-full sm:max-w-lg p-0 flex flex-col gap-0 bg-background border-l border-border h-full overflow-hidden [&>button]:hidden"
                                >
                                    <SheetTitle className="sr-only">Payload Inspector</SheetTitle>
                                    <SheetDescription className="sr-only">Inspect MQTT message payload, hex, and diff</SheetDescription>
                                    <PayloadInspector />
                                </SheetContent>
                            </Sheet>
                        )}
                    </main>
                </div>

                <StatusBar appVersion={appVersion} />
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
