import React, { useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import ConnectionModal from './ConnectionModal';

const TopNavBar = () => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const { addConnection, connections, activeConnectionId, statuses } = useMqttStore();
    const activeConn = connections.find(c => c.id === activeConnectionId);
    const isConnected = activeConnectionId && statuses[activeConnectionId] === 'CONNECTED';

    return (
        <header className="bg-[#171f33] dark:bg-[#171f33] flex justify-between items-center w-full px-2 h-10 shrink-0 z-50 border-b border-outline-variant/10">
            <div className="flex items-center gap-4">
                <span className="text-lg font-black tracking-tight text-[#adc6ff] font-headline">Observational Engine</span>
                <nav className="hidden md:flex gap-4 ml-6 items-center">
                    <a className="text-[#424754] hover:text-[#adc6ff] transition-colors text-sm font-bold font-body" href="#">Broker</a>
                    <a className="text-[#adc6ff] border-b-2 border-[#adc6ff] pb-1 text-sm font-bold font-body" href="#">Streams</a>
                    <a className="text-[#424754] hover:text-[#adc6ff] transition-colors text-sm font-bold font-body" href="#">Analytics</a>
                </nav>
            </div>
            <div className="flex items-center gap-2">
                {isConnected && (
                    <div className="flex items-center bg-surface-container-lowest px-2 py-0.5 rounded-lg border border-outline-variant/10">
                        <span className="material-symbols-outlined text-[#4edea3] scale-75 material-fill">hub</span>
                        <span className="text-[10px] font-mono ml-1 text-secondary uppercase tracking-tight">Active: {activeConn?.name}</span>
                    </div>
                )}
                
                <button 
                    onClick={() => setIsModalOpen(true)}
                    className="bg-gradient-to-br from-[#adc6ff] to-[#4d8eff] text-on-primary font-bold text-xs px-3 py-1 rounded-sm ml-2 active:opacity-80 active:scale-95 transition-all shadow-lg shadow-primary/10"
                >
                    Connect
                </button>
                <div className="flex items-center gap-1 ml-2">
                    <button className="material-symbols-outlined text-[#424754] hover:text-[#adc6ff] transition-colors">monitor_heart</button>
                    <button className="material-symbols-outlined text-[#424754] hover:text-[#adc6ff] transition-colors">settings</button>
                </div>
            </div>

            {isModalOpen && (
                <ConnectionModal 
                    onClose={() => setIsModalOpen(false)} 
                    onSave={(config) => addConnection(config)} 
                />
            )}
        </header>
    );
};

export default TopNavBar;
