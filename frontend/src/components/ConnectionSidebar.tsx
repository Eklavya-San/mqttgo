import React, { useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import ConnectionModal from './ConnectionModal';
import { PlusCircle, Edit2, Trash2, Play, Power, CloudOff } from 'lucide-react';

const ConnectionSidebar = () => {
    const { connections, statuses, setActiveConnection, activeConnectionId, connect, disconnect, addConnection, updateConnection, deleteConnection } = useMqttStore();
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingConfig, setEditingConfig] = useState<any>(null);

    const handleToggle = (e: React.MouseEvent, config: any) => {
        e.stopPropagation();
        if (statuses[config.id] === 'CONNECTED') {
            disconnect(config.id);
        } else {
            connect(config);
        }
    };

    const handleEdit = (e: React.MouseEvent, config: any) => {
        e.stopPropagation();
        setEditingConfig(config);
    };

    const handleDelete = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (confirm('Are you sure you want to delete this connection?')) {
            deleteConnection(id);
        }
    };

    return (
        <div className="bg-surface-container-low flex flex-col border-r border-outline-variant/10 h-full w-full select-none overflow-hidden">
            <div className="p-3.5 flex items-center justify-between border-b border-outline-variant/10 shrink-0 bg-surface-container/30">
                <span className="text-[10px] font-black text-outline uppercase tracking-[0.2em]">Brokers</span>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setIsAddModalOpen(true)}
                        className="text-primary hover:text-primary-fixed-dim transition-colors p-1 rounded hover:bg-surface-container-highest flex items-center justify-center"
                        title="Add New Broker"
                        aria-label="Add New Broker"
                    >
                        <PlusCircle className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto py-2">
                {connections.length === 0 && (
                    <div className="px-4 py-8 text-center text-[10px] text-outline-variant uppercase font-bold italic flex flex-col items-center gap-2">
                        <CloudOff className="w-6 h-6 opacity-20" />
                        No brokers configured
                    </div>
                )}
                
                {connections.map((conn) => {
                    const isConnected = statuses[conn.id] === 'CONNECTED';
                    const isConnecting = statuses[conn.id] === 'CONNECTING';
                    const isError = statuses[conn.id] === 'ERROR';
                    const isActive = activeConnectionId === conn.id;

                    return (
                        <div 
                            key={conn.id}
                            onClick={() => setActiveConnection(conn.id)}
                            className={`px-4 py-3 cursor-pointer group transition-all relative border-b border-outline-variant/5
                                ${isActive ? 'bg-surface-container-highest border-r-2 border-primary' : 'hover:bg-surface-container'}
                            `}
                        >
                            <div className="flex items-center justify-between mb-1">
                                <span className={`text-xs font-bold truncate flex-1 ${isActive ? 'text-primary' : 'text-on-surface'}`}>
                                    {conn.name || `${conn.host}:${conn.port}`}
                                </span>
                                <div className={`w-2 h-2 rounded-full shrink-0 ml-2 ${isConnected ? 'bg-secondary shadow-[0_0_8px_#4edea3]' : isError ? 'bg-tertiary' : isConnecting ? 'bg-primary animate-pulse' : 'bg-outline/30'}`}></div>
                            </div>
                            
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-mono text-outline-variant truncate mr-2 opacity-70">
                                    {conn.host}
                                </span>
                                
                                <div className="flex items-center gap-1">
                                    <div className={`flex items-center gap-0.5 transition-all duration-200 ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                                        <button 
                                            onClick={(e) => handleEdit(e, conn)}
                                            className="text-outline hover:text-primary p-1 rounded hover:bg-surface-container-highest transition-colors flex items-center justify-center"
                                            title="Edit Config"
                                            aria-label="Edit Config"
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button 
                                            onClick={(e) => handleDelete(e, conn.id)}
                                            className="text-outline hover:text-tertiary p-1 rounded hover:bg-surface-container-highest transition-colors flex items-center justify-center"
                                            title="Delete Connection"
                                            aria-label="Delete Connection"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    <button 
                                        onClick={(e) => handleToggle(e, conn)}
                                        className={`p-1 rounded transition-colors ml-1 hover:bg-surface-container-highest flex items-center justify-center
                                            ${isConnected ? 'text-tertiary hover:text-tertiary-fixed' : 'text-primary hover:text-primary-fixed-dim'}
                                        `}
                                        title={isConnected ? "Disconnect" : "Connect"}
                                        aria-label={isConnected ? "Disconnect" : "Connect"}
                                    >
                                        {isConnected ? <Power className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {isAddModalOpen && (
                <ConnectionModal 
                    onClose={() => setIsAddModalOpen(false)} 
                    onSave={(config) => addConnection(config)} 
                />
            )}

            {editingConfig && (
                <ConnectionModal 
                    onClose={() => setEditingConfig(null)} 
                    initialConfig={editingConfig}
                    onSave={(config) => updateConnection(config)} 
                />
            )}
        </div>
    );
};

export default ConnectionSidebar;
