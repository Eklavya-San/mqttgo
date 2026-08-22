import React, { useEffect, useState } from 'react';
import './App.css';
import { useMqttStore } from './store/useMqttStore';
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
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { Network, Power, Play, Settings, Activity, Cpu, HardDrive } from 'lucide-react';
import { Toaster } from 'sonner';

function App() {
    const { loadConnections, currentView, activeConnectionId, connections, statuses, disconnect, connect, addConnection } = useMqttStore();
    const [sysStats, setSysStats] = useState({ cpu: '0.0%', mem: '0MB' });
    const [appVersion, setAppVersion] = useState('0.0.0');
    const [isAddBrokerModalOpen, setIsAddBrokerModalOpen] = useState(false);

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
    const isConnected = activeConnectionId && statuses[activeConnectionId] === 'CONNECTED';

    return (
        <TooltipProvider delayDuration={200}>
            <div className="bg-surface text-on-surface font-body overflow-hidden h-screen flex flex-col">
                <div className="flex flex-1 overflow-hidden">
                    {/* 1st Column: App Sidebar */}
                    <AppSidebar />
                    
                    {/* Main Content */}
                    <main className="flex-1 flex flex-col bg-surface overflow-hidden relative">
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
                                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-surface-container-lowest/30">
                                                <div className="w-20 h-20 bg-surface-container rounded-3xl flex items-center justify-center text-primary/40 border border-primary/10 mb-6">
                                                    <Network className="w-10 h-10 text-primary/40" />
                                                </div>
                                                <h2 className="text-xl font-headline font-black text-on-surface mb-2 tracking-tight uppercase">No Broker Selected</h2>
                                                <p className="text-sm text-outline max-w-xs leading-relaxed">
                                                    Select a configured connection from the sidebar or add a new broker to begin monitoring MQTT streams.
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="flex-1 flex flex-col h-full overflow-hidden">
                                                {/* Active Connection Header */}
                                                <header className="h-12 border-b border-outline-variant/10 bg-surface-container-high/30 flex items-center justify-between px-4 shrink-0">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-secondary shadow-[0_0_8px_#4edea3]' : 'bg-outline animate-pulse'}`}></div>
                                                        <div className="flex flex-col">
                                                            <span className="text-xs font-black text-on-surface uppercase tracking-tight leading-none mb-0.5">
                                                                {activeConn?.name || 'Unnamed Connection'}
                                                            </span>
                                                            <span className="text-[10px] font-mono text-outline leading-none">
                                                                {activeConn?.host}:{activeConn?.port}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <Button 
                                                            size="sm"
                                                            variant={isConnected ? 'tertiary' : 'secondary'}
                                                            onClick={() => isConnected ? disconnect(activeConnectionId) : activeConn && connect(activeConn)}
                                                            className="gap-1.5"
                                                        >
                                                            {isConnected ? (
                                                                <Power className="w-3.5 h-3.5" />
                                                            ) : (
                                                                <Play className="w-3.5 h-3.5" />
                                                            )}
                                                            {isConnected ? 'Disconnect' : 'Connect'}
                                                        </Button>
                                                        <Button 
                                                            variant="ghost" 
                                                            size="icon" 
                                                            className="h-7 w-7 text-outline hover:text-on-surface"
                                                            aria-label="Settings"
                                                        >
                                                            <Settings className="w-4 h-4" />
                                                        </Button>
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
                            <div className="flex-1 flex items-center justify-center text-outline uppercase font-black tracking-widest text-2xl opacity-20">
                                {currentView} view coming soon
                            </div>
                        )}
                    </main>
                </div>

                <footer className="h-6 bg-surface-container-lowest border-t border-outline-variant/10 flex items-center justify-between px-3 shrink-0 z-50">
                    <div className="flex items-center gap-4 text-[10px] font-mono">
                        <div className="flex items-center gap-1.5">
                            <Activity className="w-3 h-3 text-secondary animate-pulse" />
                            <span className="text-secondary font-bold uppercase tracking-tighter">System Operational</span>
                        </div>
                        <div className="text-outline-variant border-l border-outline-variant/20 pl-4 flex items-center gap-1">
                            <Cpu className="w-3 h-3 text-outline" />
                            <span>CPU:</span> <span className="text-on-surface">{sysStats.cpu}</span>
                        </div>
                        <div className="text-outline-variant border-l border-outline-variant/20 pl-4 flex items-center gap-1">
                            <HardDrive className="w-3 h-3 text-outline" />
                            <span>MEM:</span> <span className="text-on-surface">{sysStats.mem}</span>
                        </div>
                    </div>
                    <div className="text-[10px] font-mono text-outline-variant">
                        v{appVersion} | 127.0.0.1 | <span className="text-primary-fixed-dim font-bold">LOCAL_INSTANCE</span>
                    </div>
                </footer>
            </div>
            <CommandMenu onOpenAddBroker={() => setIsAddBrokerModalOpen(true)} />
            {isAddBrokerModalOpen && (
                <ConnectionModal 
                    onClose={() => setIsAddBrokerModalOpen(false)} 
                    onSave={(config) => addConnection(config)} 
                />
            )}
            <Toaster theme="dark" position="bottom-right" richColors />
        </TooltipProvider>
    );
}

export default App;
