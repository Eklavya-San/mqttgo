import React from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Power, PlusCircle, Hash, Trash2, Bell } from 'lucide-react';
import ConnectionModal from './ConnectionModal';
import SubscribeModal from './SubscribeModal';

const Sidebar = () => {
    const { 
        connections, activeConnectionId, statuses, 
        setActiveConnection, connect, disconnect, 
        addConnection, addSubscription, removeSubscription, toggleSubscription 
    } = useMqttStore();
    
    const [isConnModalOpen, setIsConnModalOpen] = React.useState(false);
    const [isSubModalOpen, setIsSubModalOpen] = React.useState(false);

    const handleConnectToggle = (e: React.MouseEvent, config: any) => {
        e.stopPropagation();
        if (statuses[config.id] === 'CONNECTED') {
            disconnect(config.id);
        } else {
            connect(config);
        }
    };

    return (
        <div className="sidebar">
            <div className="sidebar-header">
                <span className="sidebar-title">MQTTGO</span>
                <div className="flex gap-2">
                    <button className="icon-btn" onClick={() => setIsConnModalOpen(true)} title="Add Connection">
                        <PlusCircle size={20} color="var(--accent-green)" />
                    </button>
                    <button 
                        className="icon-btn" 
                        onClick={() => setIsSubModalOpen(true)} 
                        title="Add Subscription"
                        disabled={!activeConnectionId}
                        style={{ opacity: activeConnectionId ? 1 : 0.3 }}
                    >
                        <Bell size={20} color="var(--accent-orange)" />
                    </button>
                </div>
            </div>
            
            {isConnModalOpen && (
                <ConnectionModal 
                    onClose={() => setIsConnModalOpen(false)} 
                    onSave={(config) => addConnection(config)} 
                />
            )}

            {isSubModalOpen && activeConnectionId && (
                <SubscribeModal 
                    onClose={() => setIsSubModalOpen(false)} 
                    onSave={(topic, qos) => addSubscription(activeConnectionId, topic, qos)} 
                />
            )}

            <div className="connection-list">
                {connections.length === 0 && (
                    <div style={{ padding: '20px', fontSize: '0.8rem', color: 'var(--text-dim)', textAlign: 'center' }}>
                        Add a connection to get started
                    </div>
                )}
                {connections.map((conn) => (
                    <div key={conn.id}>
                        <div
                            className={`connection-item ${activeConnectionId === conn.id ? 'active' : ''}`}
                            onClick={() => setActiveConnection(conn.id)}
                        >
                            <div className="connection-info">
                                <div style={{ flex: 1 }}>
                                    <div className="connection-name">{conn.name}</div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                                        {conn.host}
                                    </div>
                                </div>
                                <div className="flex items-center">
                                    <div className={`status-dot ${statuses[conn.id]?.toLowerCase() || 'disconnected'}`} />
                                    <button 
                                        className="icon-btn" 
                                        onClick={(e) => handleConnectToggle(e, conn)}
                                        style={{ marginLeft: '10px' }}
                                    >
                                        <Power size={14} color={statuses[conn.id] === 'CONNECTED' ? 'var(--accent-red)' : 'var(--text-dim)'} />
                                    </button>
                                </div>
                            </div>
                        </div>
                        
                        {/* Topics List */}
                        {activeConnectionId === conn.id && (
                            <div className="topic-list">
                                {(conn.subscriptions || []).map((sub) => (
                                    <div key={sub.topic} className="topic-item">
                                        <div className="flex items-center gap-2" style={{ flex: 1 }}>
                                            <Hash size={12} color={sub.enabled ? 'var(--accent-green)' : 'var(--text-dim)'} />
                                            <span className="topic-name" title={sub.topic}>{sub.topic}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <input 
                                                type="checkbox" 
                                                className="topic-toggle"
                                                checked={sub.enabled}
                                                onChange={() => toggleSubscription(conn.id, sub.topic)}
                                            />
                                            <button 
                                                className="icon-btn-hover" 
                                                onClick={() => removeSubscription(conn.id, sub.topic)}
                                            >
                                                <Trash2 size={12} color="var(--accent-red)" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                {(!conn.subscriptions || conn.subscriptions.length === 0) && (
                                    <div className="topic-empty">No subscriptions</div>
                                )}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default Sidebar;
