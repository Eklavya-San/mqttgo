import React, { useState, useMemo, useRef } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Virtuoso } from 'react-virtuoso';

const GlobalStream = () => {
    const { messages, connections, clearMessages, globalPaused, toggleGlobalPause } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [filter, setFilter] = useState('');
    const virtuosoRef = useRef<any>(null);

    const allMessages = useMemo(() => {
        const flattened = Object.entries(messages).flatMap(([connId, msgs]) => {
            const conn = connections.find(c => c.id === connId);
            return msgs.map(m => ({ ...m, connName: conn?.name || connId, connId }));
        });
        
        const sorted = flattened.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        
        if (!filter) return sorted;
        return sorted.filter(m => 
            m.topic.toLowerCase().includes(filter.toLowerCase()) || 
            m.payload.toLowerCase().includes(filter.toLowerCase()) ||
            m.connName.toLowerCase().includes(filter.toLowerCase())
        );
    }, [messages, connections, filter]);

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
    };

    return (
        <section className="flex-1 flex flex-col bg-surface overflow-hidden">
            {/* Header */}
            <header className="h-12 border-b border-outline-variant/10 bg-surface-container-high/30 flex items-center justify-between px-4 shrink-0">
                <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-primary">public</span>
                    <span className="text-xs font-black text-on-surface uppercase tracking-tight">Global Multi-Broker Stream</span>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => toggleGlobalPause()}
                        className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all flex items-center gap-1.5 border
                            ${globalPaused 
                                ? 'bg-secondary/10 text-secondary border-secondary/20 hover:bg-secondary/20' 
                                : 'bg-tertiary/10 text-tertiary border-tertiary/20 hover:bg-tertiary/20'
                            }
                        `}
                    >
                        <span className="material-symbols-outlined text-[14px]">
                            {globalPaused ? 'play_arrow' : 'pause'}
                        </span>
                        {globalPaused ? 'Resume All' : 'Pause Global'}
                    </button>
                </div>
            </header>

            {/* Filter Bar */}
            <div className="h-9 px-4 flex items-center justify-between border-b border-outline-variant/5 bg-surface-container-low/50 shrink-0">
                <div className="flex items-center gap-2 flex-1">
                    <span className="material-symbols-outlined text-outline text-[16px]">search</span>
                    <input 
                        className="bg-transparent border-none focus:ring-0 text-[11px] font-mono w-full placeholder:text-outline/40 text-on-surface" 
                        placeholder="Search across all brokers, topics, or payloads..." 
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        type="text"
                    />
                </div>
                <div className="flex items-center gap-3 ml-4">
                    <button 
                        onClick={() => connections.forEach(c => clearMessages(c.id))}
                        className="text-[10px] font-bold text-outline hover:text-tertiary flex items-center gap-1 uppercase tracking-tighter transition-colors"
                    >
                        <span className="material-symbols-outlined text-[14px]">delete_sweep</span> Clear All
                    </button>
                </div>
            </div>

            {/* Message List (Virtualized) */}
            <div className="flex-1 bg-surface-container-lowest/20">
                {allMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center opacity-20 grayscale">
                        <span className="material-symbols-outlined text-6xl mb-2">dynamic_feed</span>
                        <span className="text-xs font-bold uppercase tracking-widest">No Global Activity Yet</span>
                    </div>
                ) : (
                    <Virtuoso
                        ref={virtuosoRef}
                        data={allMessages}
                        followOutput="smooth"
                        initialTopMostItemIndex={allMessages.length - 1}
                        className="h-full"
                        itemContent={(index, msg: any) => {
                            const isIncoming = msg.direction === 'incoming';
                            const isSelected = selectedMsgId === msg.id;
                            
                            return (
                                <div className={`p-2 flex flex-col ${isIncoming ? 'items-start' : 'items-end'}`}>
                                    <div className={`flex items-center gap-2 mb-1 px-1 ${isIncoming ? 'flex-row' : 'flex-row-reverse'}`}>
                                        <span className="text-[8px] bg-surface-container-highest text-outline px-1 rounded font-bold uppercase tracking-tighter">
                                            {msg.connName}
                                        </span>
                                        <span className={`text-[9px] font-bold uppercase ${isIncoming ? 'text-primary' : 'text-secondary'}`}>
                                            {msg.topic}
                                        </span>
                                        <span className="text-[8px] font-mono text-outline opacity-60">
                                            {new Date(msg.timestamp).toLocaleTimeString('en-GB', { hour12: false })}
                                        </span>
                                    </div>
                                    
                                    <div 
                                        onClick={() => setSelectedMsgId(isSelected ? null : msg.id)}
                                        className={`max-w-[85%] p-3 rounded-2xl cursor-pointer transition-all shadow-sm
                                            ${isIncoming 
                                                ? 'bg-surface-container-high text-on-surface rounded-tl-none border border-outline-variant/10' 
                                                : 'bg-primary/10 text-primary rounded-tr-none border border-primary/20'
                                            }
                                            ${isSelected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface scale-[1.01] shadow-xl' : 'hover:scale-[1.005]'}
                                        `}
                                    >
                                        <pre className="text-[11px] font-mono whitespace-pre-wrap break-all leading-relaxed">
                                            {msg.payload}
                                        </pre>
                                    </div>

                                    {isSelected && (
                                        <div className="mt-2 flex gap-2">
                                            <button 
                                                onClick={() => copyToClipboard(msg.topic)}
                                                className="text-[9px] font-bold uppercase text-outline hover:text-primary transition-colors flex items-center gap-1 bg-surface-container px-2 py-0.5 rounded border border-outline-variant/10"
                                            >
                                                <span className="material-symbols-outlined text-[12px]">link</span> Topic
                                            </button>
                                            <button 
                                                onClick={() => copyToClipboard(msg.payload)}
                                                className="text-[9px] font-bold uppercase text-outline hover:text-primary transition-colors flex items-center gap-1 bg-surface-container px-2 py-0.5 rounded border border-outline-variant/10"
                                            >
                                                <span className="material-symbols-outlined text-[12px]">content_copy</span> Payload
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        }}
                    />
                )}
            </div>
        </section>
    );
};

export default GlobalStream;
