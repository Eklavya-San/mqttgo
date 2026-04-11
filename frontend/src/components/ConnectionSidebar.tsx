import React, { useState, useRef } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import ConnectionModal from './ConnectionModal';

const ConnectionSidebar = () => {
    const { connections, statuses, setActiveConnection, activeConnectionId, connect, disconnect, addConnection, updateConnection, deleteConnection } = useMqttStore();
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingConfig, setEditingConfig] = useState<any>(null);

    // Resizable & Collapsible State
    const [width, setWidth] = useState(260);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const isResizing = useRef(false);

    const startResizing = (e: React.MouseEvent) => {
        isResizing.current = true;
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', stopResizing);
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (!isResizing.current) return;
        const newWidth = e.clientX - 64; // Offset for icon bar
        if (newWidth > 150 && newWidth < 500) {
            setWidth(newWidth);
        }
    };

    const stopResizing = () => {
        isResizing.current = false;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', stopResizing);
    };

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
        <div 
            style={{ width: isCollapsed ? '0px' : `${width}px` }}
            className={`bg-surface-container-low flex flex-col border-r border-outline-variant/10 h-full shrink-0 relative transition-[width] duration-300 ease-in-out ${isCollapsed ? 'overflow-hidden' : ''}`}
        >
            <div className="p-4 flex items-center justify-between border-b border-outline-variant/10 shrink-0 bg-surface-container/30">
                {!isCollapsed && <span className="text-[10px] font-black text-outline uppercase tracking-[0.2em]">Brokers</span>}
                <div className="flex items-center gap-2">
                    {!isCollapsed && (
                        <button 
                            onClick={() => setIsAddModalOpen(true)}
                            className="material-symbols-outlined text-primary hover:text-primary-fixed-dim transition-colors scale-90"
                            title="Add New Broker"
                        >
                            add_circle
                        </button>
                    )}
                    <button 
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        className={`material-symbols-outlined text-outline hover:text-primary transition-all scale-90 ${isCollapsed ? 'fixed left-16 top-4 z-[60] bg-surface-container p-1 rounded-full shadow-lg rotate-180' : ''}`}
                    >
                        {isCollapsed ? 'chevron_right' : 'chevron_left'}
                    </button>
                </div>
            </div>

            {!isCollapsed && (
                <>
                    <div className="flex-1 overflow-y-auto py-2">
                        {connections.length === 0 && (
                            <div className="px-4 py-8 text-center text-[10px] text-outline-variant uppercase font-bold italic flex flex-col items-center gap-2">
                                <span className="material-symbols-outlined text-2xl opacity-20">cloud_off</span>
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
                                                    className="material-symbols-outlined text-[16px] text-outline hover:text-primary p-1 rounded hover:bg-surface-container-highest"
                                                    title="Edit Config"
                                                >
                                                    edit
                                                </button>
                                                <button 
                                                    onClick={(e) => handleDelete(e, conn.id)}
                                                    className="material-symbols-outlined text-[16px] text-outline hover:text-tertiary p-1 rounded hover:bg-surface-container-highest"
                                                    title="Delete Connection"
                                                >
                                                    delete
                                                </button>
                                            </div>

                                            <button 
                                                onClick={(e) => handleToggle(e, conn)}
                                                className={`material-symbols-outlined text-[20px] transition-colors ml-1
                                                    ${isConnected ? 'text-tertiary hover:text-tertiary-fixed' : 'text-primary hover:text-primary-fixed-dim'}
                                                `}
                                                title={isConnected ? "Disconnect" : "Connect"}
                                            >
                                                {isConnected ? 'power_settings_new' : 'play_arrow'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Resize Handle */}
                    <div 
                        onMouseDown={startResizing}
                        className="absolute right-0 top-0 w-1 h-full cursor-col-resize hover:bg-primary/30 active:bg-primary transition-colors z-50"
                    />
                </>
            )}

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
