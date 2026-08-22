import React, { useState, useMemo, useRef } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Virtuoso } from 'react-virtuoso';
import {
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
} from '@/components/ui/context-menu';
import { toast } from 'sonner';
import {
    Search,
    Play,
    Pause,
    Trash2,
    Send,
    Copy,
    Code,
    Radio,
    FileText,
} from 'lucide-react';

const GlobalStream = () => {
    const { messages, connections, clearMessages, globalPaused, toggleGlobalPause, setActiveConnection, setView } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [filter, setFilter] = useState('');
    const [formattedMsgs, setFormattedMsgs] = useState<Record<string, string>>({});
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

    const handleClearAll = () => {
        connections.forEach(c => clearMessages(c.id));
        toast.success("All message streams cleared");
    };

    const handleToggleGlobalPause = () => {
        const currentlyPaused = globalPaused;
        toggleGlobalPause();
        if (currentlyPaused) {
            toast.info("Global stream resumed");
        } else {
            toast.info("Global stream paused");
        }
    };

    return (
        <section className="flex-1 flex flex-col bg-surface overflow-hidden">
            {/* Header */}
            <header className="h-12 border-b border-outline-variant/10 bg-surface-container-high/30 flex items-center justify-between px-4 shrink-0">
                <div className="flex items-center gap-3">
                    <Radio className="w-4 h-4 text-primary" />
                    <span className="text-xs font-black text-on-surface uppercase tracking-tight">Global Multi-Broker Stream</span>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={handleToggleGlobalPause}
                        className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all flex items-center gap-1.5 border cursor-pointer
                            ${globalPaused 
                                ? 'bg-secondary/10 text-secondary border-secondary/20 hover:bg-secondary/20' 
                                : 'bg-tertiary/10 text-tertiary border-tertiary/20 hover:bg-tertiary/20'
                            }
                        `}
                    >
                        {globalPaused ? (
                            <Play className="w-3.5 h-3.5" />
                        ) : (
                            <Pause className="w-3.5 h-3.5" />
                        )}
                        {globalPaused ? 'Resume All' : 'Pause Global'}
                    </button>
                </div>
            </header>

            {/* Filter Bar */}
            <div className="h-9 px-4 flex items-center justify-between border-b border-outline-variant/5 bg-surface-container-low/50 shrink-0">
                <div className="flex items-center gap-2 flex-1">
                    <Search className="w-4 h-4 text-outline shrink-0" />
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
                        onClick={handleClearAll}
                        className="text-[10px] font-bold text-outline hover:text-tertiary flex items-center gap-1 uppercase tracking-tighter transition-colors cursor-pointer"
                    >
                        <Trash2 className="w-3.5 h-3.5" /> Clear All
                    </button>
                </div>
            </div>

            {/* Message List (Virtualized) */}
            <div className="flex-1 bg-surface-container-lowest/20">
                {allMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center opacity-30">
                        <Radio className="w-12 h-12 mb-2 text-outline" />
                        <span className="text-xs font-bold uppercase tracking-widest text-outline">No Global Activity Yet</span>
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
                            const currentPayload = formattedMsgs[msg.id] ?? msg.payload;

                            const handleCopyPayload = () => {
                                navigator.clipboard.writeText(currentPayload);
                                toast.success("Payload copied to clipboard");
                            };

                            const handleCopyTopic = () => {
                                navigator.clipboard.writeText(msg.topic);
                                toast.success("Topic copied");
                            };

                            const handleLoadIntoPublisher = () => {
                                setActiveConnection(msg.connId);
                                setView('connections');
                                toast.info(`Switched to ${msg.connName} connection`);
                            };

                            const handlePrettify = () => {
                                try {
                                    const parsed = JSON.parse(msg.payload);
                                    const formatted = JSON.stringify(parsed, null, 2);
                                    setFormattedMsgs(prev => {
                                        if (prev[msg.id]) {
                                            const updated = { ...prev };
                                            delete updated[msg.id];
                                            return updated;
                                        }
                                        return { ...prev, [msg.id]: formatted };
                                    });
                                    if (!formattedMsgs[msg.id]) {
                                        toast.success("JSON prettified");
                                    } else {
                                        toast.info("JSON reverted");
                                    }
                                } catch {
                                    toast.error("Payload is not valid JSON");
                                }
                            };
                            
                            return (
                                <ContextMenu key={msg.id || index}>
                                    <ContextMenuTrigger asChild>
                                        <div className={`p-2 flex flex-col ${isIncoming ? 'items-start' : 'items-end'}`}>
                                            <div className={`flex items-center gap-2 mb-1 px-1 ${isIncoming ? 'flex-row' : 'flex-row-reverse'}`}>
                                                <span className="text-[8px] bg-surface-container-highest text-outline px-1.5 py-0.5 rounded font-bold uppercase tracking-tighter border border-outline-variant/20">
                                                    {msg.connName}
                                                </span>
                                                <span className={`text-[9px] font-bold uppercase tracking-tight ${isIncoming ? 'text-primary' : 'text-secondary'}`}>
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
                                                <pre className="text-[11px] font-mono whitespace-pre-wrap break-all leading-relaxed select-text">
                                                    {currentPayload}
                                                </pre>
                                            </div>

                                            {isSelected && (
                                                <div className="mt-2 flex gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                                                    <button 
                                                        onClick={handleCopyTopic}
                                                        className="text-[9px] font-bold uppercase text-outline hover:text-primary transition-colors flex items-center gap-1 bg-surface-container px-2 py-1 rounded border border-outline-variant/10 cursor-pointer"
                                                        title="Copy Topic"
                                                    >
                                                        <FileText className="w-3 h-3" /> Topic
                                                    </button>
                                                    <button 
                                                        onClick={handleCopyPayload}
                                                        className="text-[9px] font-bold uppercase text-outline hover:text-primary transition-colors flex items-center gap-1 bg-surface-container px-2 py-1 rounded border border-outline-variant/10 cursor-pointer"
                                                        title="Copy Payload"
                                                    >
                                                        <Copy className="w-3 h-3" /> Payload
                                                    </button>
                                                    <button 
                                                        onClick={handlePrettify}
                                                        className="text-[9px] font-bold uppercase text-outline hover:text-primary transition-colors flex items-center gap-1 bg-surface-container px-2 py-1 rounded border border-outline-variant/10 cursor-pointer"
                                                        title="Prettify / Revert JSON"
                                                    >
                                                        <Code className="w-3 h-3" /> {formattedMsgs[msg.id] ? 'Revert' : 'Prettify'}
                                                    </button>
                                                    <button 
                                                        onClick={handleLoadIntoPublisher}
                                                        className="text-[9px] font-bold uppercase text-outline hover:text-secondary transition-colors flex items-center gap-1 bg-surface-container px-2 py-1 rounded border border-outline-variant/10 cursor-pointer"
                                                        title="Go to Publisher"
                                                    >
                                                        <Send className="w-3 h-3" /> Publisher
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </ContextMenuTrigger>

                                    <ContextMenuContent>
                                        <ContextMenuItem onClick={handleCopyPayload}>
                                            <Copy className="w-3.5 h-3.5 text-primary" />
                                            <span>Copy Payload</span>
                                        </ContextMenuItem>
                                        <ContextMenuItem onClick={handleCopyTopic}>
                                            <FileText className="w-3.5 h-3.5 text-secondary" />
                                            <span>Copy Topic</span>
                                        </ContextMenuItem>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem onClick={handleLoadIntoPublisher}>
                                            <Send className="w-3.5 h-3.5 text-tertiary" />
                                            <span>Load into Publisher</span>
                                        </ContextMenuItem>
                                        <ContextMenuItem onClick={handlePrettify}>
                                            <Code className="w-3.5 h-3.5 text-primary" />
                                            <span>{formattedMsgs[msg.id] ? 'Revert JSON' : 'Prettify JSON'}</span>
                                        </ContextMenuItem>
                                    </ContextMenuContent>
                                </ContextMenu>
                            );
                        }}
                    />
                )}
            </div>
        </section>
    );
};

export default GlobalStream;
