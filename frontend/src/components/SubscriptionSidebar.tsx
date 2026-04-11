import React, { useState, useRef } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import SubscribeModal from './SubscribeModal';

const SubscriptionSidebar = () => {
    const { connections, activeConnectionId, addSubscription, toggleSubscription, removeSubscription } = useMqttStore();
    const [isModalOpen, setIsModalOpen] = useState(false);
    
    // Resizable State
    const [width, setWidth] = useState(240);
    const isResizing = useRef(false);

    const startResizing = (e: React.MouseEvent) => {
        isResizing.current = true;
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', stopResizing);
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (!isResizing.current) return;
        // Calculation is slightly different since it's on the right of the brokers bar
        // We'll just use a relative delta or approximate based on viewport
        const newWidth = e.clientX - 320; // Rough offset
        if (newWidth > 150 && newWidth < 500) {
            setWidth(newWidth);
        }
    };

    const stopResizing = () => {
        isResizing.current = false;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', stopResizing);
    };

    const activeConn = connections.find(c => c.id === activeConnectionId);
    const subscriptions = activeConn?.subscriptions || [];

    return (
        <section 
            style={{ width: `${width}px` }}
            className="bg-surface-container-low flex flex-col border-r border-outline-variant/10 shrink-0 relative"
        >
            <div className="p-3 border-b border-outline-variant/10 flex justify-between items-center bg-surface-container/50">
                <h2 className="font-headline text-[10px] font-bold uppercase tracking-widest text-primary">Topics</h2>
                <div className="flex items-center gap-1">
                    <button 
                        className="material-symbols-outlined text-primary scale-90 hover:text-primary-fixed-dim transition-colors"
                        onClick={() => activeConnectionId && setIsModalOpen(true)}
                        title="Add Subscription"
                    >
                        add_box
                    </button>
                </div>
            </div>
            
            <div className="flex-1 overflow-y-auto">
                {subscriptions.length === 0 && (
                    <div className="p-8 text-[10px] text-outline/50 text-center italic flex flex-col items-center gap-2">
                        <span className="material-symbols-outlined text-2xl opacity-20">topic</span>
                        No topics subscribed.
                    </div>
                )}
                
                {subscriptions.map((sub) => (
                    <div 
                        key={sub.topic} 
                        className={`group p-3 border-b border-outline-variant/5 transition-all duration-200
                            ${sub.enabled ? 'bg-surface-container-highest/10' : 'bg-surface-container-lowest/20 grayscale opacity-60'}
                        `}
                    >
                        <div className="flex justify-between items-start mb-2 gap-2">
                            <div className="flex flex-col flex-1 min-w-0">
                                <span className={`text-[11px] font-mono truncate font-bold ${sub.enabled ? 'text-primary' : 'text-outline'}`} title={sub.topic}>
                                    {sub.topic}
                                </span>
                                <span className="text-[9px] text-outline-variant font-mono">QoS {sub.qos}</span>
                            </div>
                            
                            <div className="flex items-center gap-1 shrink-0">
                                <button 
                                    onClick={() => activeConnectionId && toggleSubscription(activeConnectionId, sub.topic)}
                                    className={`material-symbols-outlined text-[18px] transition-colors p-1 rounded hover:bg-surface-container-highest
                                        ${sub.enabled ? 'text-secondary hover:text-secondary-fixed' : 'text-outline hover:text-on-surface'}
                                    `}
                                    title={sub.enabled ? "Stop Stream" : "Start Stream"}
                                >
                                    {sub.enabled ? 'pause_circle' : 'play_circle'}
                                </button>
                                <button 
                                    onClick={() => activeConnectionId && removeSubscription(activeConnectionId, sub.topic)}
                                    className="material-symbols-outlined text-[18px] text-outline hover:text-tertiary transition-colors p-1 rounded hover:bg-surface-container-highest"
                                    title="Remove Topic"
                                >
                                    delete_outline
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className={`w-1.5 h-1.5 rounded-full ${sub.enabled ? 'bg-secondary animate-pulse' : 'bg-outline/30'}`}></div>
                                <span className="text-[9px] font-bold uppercase tracking-tighter text-outline">
                                    {sub.enabled ? 'Streaming' : 'Paused'}
                                </span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Resize Handle */}
            <div 
                onMouseDown={startResizing}
                className="absolute right-0 top-0 w-1 h-full cursor-col-resize hover:bg-primary/30 active:bg-primary transition-colors z-50"
            />

            {isModalOpen && activeConnectionId && (
                <SubscribeModal 
                    onClose={() => setIsModalOpen(false)} 
                    onSave={(topic, qos) => {
                        addSubscription(activeConnectionId, topic, qos);
                        setIsModalOpen(false);
                    }} 
                />
            )}
        </section>
    );
};

export default SubscriptionSidebar;
