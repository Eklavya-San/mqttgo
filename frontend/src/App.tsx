import React, { useEffect, useState } from 'react';
import './App.css';
import { useMqttStore } from './store/useMqttStore';
import SideNavBar from './components/SideNavBar';
import ConnectionSidebar from './components/ConnectionSidebar';
import SubscriptionSidebar from './components/SubscriptionSidebar';
import MessageStream from './components/MessageStream';
import MetricsGrid from './components/MetricsGrid';
import TelemetryStream from './components/TelemetryStream';
import StreamView from './components/StreamView';
import GlobalStream from './components/GlobalStream';
import { EventsOn } from '../wailsjs/runtime/runtime';

function App() {
    const { loadConnections, currentView, activeConnectionId, connections, statuses, disconnect, connect } = useMqttStore();
    const [sysStats, setSysStats] = useState({ cpu: '0.0%', mem: '0MB' });
    const [appVersion, setAppVersion] = useState('0.0.0');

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
        <div className="bg-surface text-on-surface font-body overflow-hidden h-screen flex flex-col">
            <div className="flex flex-1 overflow-hidden">
                {/* 1st Column: Icons */}
                <SideNavBar />
                
                {/* 2nd Column: Connections List */}
                <ConnectionSidebar />
                
                {/* 3rd Column: Main Content */}
                <main className="flex-1 flex flex-col bg-surface overflow-hidden relative">
                    {currentView === 'connections' && (
                        <>
                            {!activeConnectionId ? (
                                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-surface-container-lowest/30">
                                    <div className="w-20 h-20 bg-surface-container rounded-3xl flex items-center justify-center text-primary/40 border border-primary/10 mb-6">
                                        <span className="material-symbols-outlined text-4xl material-fill">hub</span>
                                    </div>
                                    <h2 className="text-xl font-headline font-black text-on-surface mb-2 tracking-tight uppercase">No Broker Selected</h2>
                                    <p className="text-sm text-outline max-w-xs leading-relaxed">
                                        Select a configured connection from the sidebar or add a new broker to begin monitoring MQTT streams.
                                    </p>
                                </div>
                            ) : (
                                <div className="flex-1 flex flex-col overflow-hidden">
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
                                            <button 
                                                onClick={() => isConnected ? disconnect(activeConnectionId) : activeConn && connect(activeConn)}
                                                className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all flex items-center gap-1.5 border
                                                    ${isConnected 
                                                        ? 'bg-tertiary/10 text-tertiary border-tertiary/20 hover:bg-tertiary/20' 
                                                        : 'bg-secondary/10 text-secondary border-secondary/20 hover:bg-secondary/20'
                                                    }
                                                `}
                                            >
                                                <span className="material-symbols-outlined text-[14px]">
                                                    {isConnected ? 'power_settings_new' : 'play_arrow'}
                                                </span>
                                                {isConnected ? 'Disconnect' : 'Connect'}
                                            </button>
                                            <button className="p-1.5 rounded hover:bg-surface-container-highest text-outline hover:text-on-surface transition-colors">
                                                <span className="material-symbols-outlined text-[18px]">settings</span>
                                            </button>
                                        </div>
                                    </header>

                                    {/* Subscriptions + Stream */}
                                    <div className="flex-1 flex overflow-hidden">
                                        <SubscriptionSidebar />
                                        <div className="flex-1 flex flex-col overflow-hidden">
                                            <MetricsGrid />
                                            <MessageStream />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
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
                    <div className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-secondary"></span>
                        <span className="text-secondary font-bold uppercase tracking-tighter">System Operational</span>
                    </div>
                    <div className="text-outline-variant border-l border-outline-variant/20 pl-4">
                        CPU: <span className="text-on-surface">{sysStats.cpu}</span>
                    </div>
                    <div className="text-outline-variant border-l border-outline-variant/20 pl-4">
                        MEM: <span className="text-on-surface">{sysStats.mem}</span>
                    </div>
                </div>
                <div className="text-[10px] font-mono text-outline-variant">
                    v{appVersion} | 127.0.0.1 | <span className="text-primary-fixed-dim font-bold">LOCAL_INSTANCE</span>
                </div>
            </footer>
        </div>
    );
}

export default App;
