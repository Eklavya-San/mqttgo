import React, { useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import SubscribeModal from './SubscribeModal';
import { PlusCircle, PauseCircle, PlayCircle, Trash2, Hash } from 'lucide-react';

const SubscriptionSidebar = () => {
    const { connections, activeConnectionId, addSubscription, toggleSubscription, removeSubscription } = useMqttStore();
    const [isModalOpen, setIsModalOpen] = useState(false);

    const activeConn = connections.find(c => c.id === activeConnectionId);
    const subscriptions = activeConn?.subscriptions || [];

    return (
        <section className="bg-surface-container-low flex flex-col border-r border-outline-variant/10 h-full w-full select-none overflow-hidden">
            <div className="p-3.5 border-b border-outline-variant/10 flex justify-between items-center bg-surface-container/50 shrink-0">
                <h2 className="font-headline text-[10px] font-bold uppercase tracking-widest text-primary">Topics</h2>
                <div className="flex items-center gap-1">
                    <button 
                        className="text-primary hover:text-primary-fixed-dim transition-colors p-1 rounded hover:bg-surface-container-highest disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center"
                        onClick={() => activeConnectionId && setIsModalOpen(true)}
                        disabled={!activeConnectionId}
                        title="Add Subscription"
                        aria-label="Add Subscription"
                    >
                        <PlusCircle className="w-4 h-4" />
                    </button>
                </div>
            </div>
            
            <div className="flex-1 overflow-y-auto">
                {subscriptions.length === 0 && (
                    <div className="p-8 text-[10px] text-outline/50 text-center italic flex flex-col items-center gap-2">
                        <Hash className="w-6 h-6 opacity-20" />
                        {activeConnectionId ? 'No topics subscribed.' : 'Select a broker to view subscriptions.'}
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
                                    className={`transition-colors p-1 rounded hover:bg-surface-container-highest flex items-center justify-center
                                        ${sub.enabled ? 'text-secondary hover:text-secondary-fixed' : 'text-outline hover:text-on-surface'}
                                    `}
                                    title={sub.enabled ? "Stop Stream" : "Start Stream"}
                                    aria-label={sub.enabled ? "Stop Stream" : "Start Stream"}
                                >
                                    {sub.enabled ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                                </button>
                                <button 
                                    onClick={() => activeConnectionId && removeSubscription(activeConnectionId, sub.topic)}
                                    className="text-outline hover:text-tertiary transition-colors p-1 rounded hover:bg-surface-container-highest flex items-center justify-center"
                                    title="Remove Topic"
                                    aria-label="Remove Topic"
                                >
                                    <Trash2 className="w-4 h-4" />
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
