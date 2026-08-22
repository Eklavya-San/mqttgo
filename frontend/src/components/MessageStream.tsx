import React, { useState, useMemo, useRef, useEffect } from 'react';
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
    History,
    Download,
    Play,
    Pause,
    Trash2,
    Send,
    Copy,
    Code,
    Radio,
    FileText,
} from 'lucide-react';

const MessageStream = () => {
    const { 
        messages, activeConnectionId, publish, clearMessages, exportMessages, 
        isPaused, togglePause, isReplaying, replayTimeRange, replayMessages,
        startReplay, stopReplay, setReplayTime, selectedTopicFilter, setSelectedTopicFilter 
    } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [filter, setFilter] = useState('');
    const [formattedMsgs, setFormattedMsgs] = useState<Record<string, string>>({});
    const virtuosoRef = useRef<any>(null);

    // Publisher State
    const [pubTopic, setPubTopic] = useState('test/topic');
    const [pubPayload, setPubPayload] = useState('{"status": "ok"}');
    const [pubQos, setPubQos] = useState(1);
    const [pubRetain, setPubRetain] = useState(false);

    // Replay Slider State
    const [sliderValue, setSliderValue] = useState(0);

    const activeMessages = useMemo(() => {
        if (!activeConnectionId) return [];
        
        const isReplay = isReplaying[activeConnectionId];
        const msgs = isReplay 
            ? (replayMessages[activeConnectionId] || [])
            : (messages[activeConnectionId] || []);

        let result = msgs;

        if (selectedTopicFilter) {
            result = result.filter(m => 
                m.topic === selectedTopicFilter || 
                m.topic.startsWith(selectedTopicFilter + '/')
            );
        }

        if (filter) {
            result = result.filter(m => 
                m.topic.toLowerCase().includes(filter.toLowerCase()) || 
                m.payload.toLowerCase().includes(filter.toLowerCase())
            );
        }

        return result;
    }, [messages, replayMessages, isReplaying, activeConnectionId, filter, selectedTopicFilter]);

    const handleReplayToggle = async () => {
        if (!activeConnectionId) return;
        if (isReplaying[activeConnectionId]) {
            stopReplay(activeConnectionId);
            toast.info("Timeline replay stopped");
        } else {
            await startReplay(activeConnectionId);
            const range = replayTimeRange[activeConnectionId];
            if (range) setSliderValue(range.end);
            toast.info("Timeline replay started");
        }
    };

    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseInt(e.target.value);
        setSliderValue(val);
        if (activeConnectionId) {
            setReplayTime(activeConnectionId, val);
        }
    };

    const handlePublish = async () => {
        if (!activeConnectionId || !pubTopic || !pubPayload) return;
        try {
            await publish(activeConnectionId, pubTopic, pubPayload, pubQos, pubRetain);
            toast.success(`Published message to ${pubTopic}`);
        } catch (err: any) {
            toast.error(`Publish failed: ${err?.message || err}`);
        }
    };

    const handleExport = async () => {
        if (!activeConnectionId) return;
        try {
            await exportMessages(activeConnectionId, 'csv');
            toast.success("Messages exported to CSV");
        } catch (err: any) {
            toast.error(`Export failed: ${err?.message || err}`);
        }
    };

    const handleClear = () => {
        if (!activeConnectionId) return;
        clearMessages(activeConnectionId);
        toast.success("Message stream cleared");
    };

    const handleTogglePause = () => {
        if (!activeConnectionId) return;
        const currentlyPaused = isPaused[activeConnectionId];
        togglePause(activeConnectionId);
        if (currentlyPaused) {
            toast.info("Stream resumed");
        } else {
            toast.info("Stream paused");
        }
    };

    const isReplayActive = activeConnectionId && isReplaying[activeConnectionId];
    const timeRange = activeConnectionId ? replayTimeRange[activeConnectionId] : null;

    useEffect(() => {
        if (isReplayActive && timeRange && sliderValue === 0) {
            setSliderValue(timeRange.end);
        }
    }, [isReplayActive, timeRange]);

    return (
        <section className="flex-1 flex flex-col bg-surface overflow-hidden">
            {/* Filter Bar */}
            <div className="h-9 px-4 flex items-center justify-between border-b border-outline-variant/5 bg-surface-container-low/50 shrink-0">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <Search className="w-4 h-4 text-outline shrink-0" />
                    <input 
                        className="bg-transparent border-none focus:ring-0 text-[11px] font-mono flex-1 min-w-[120px] placeholder:text-outline/40 text-on-surface" 
                        placeholder="Search topics or payloads..." 
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        type="text"
                    />
                    {selectedTopicFilter && (
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-primary/10 border border-primary/20 text-primary text-[10px] font-mono shrink-0">
                            <span className="text-[8px] uppercase font-bold text-outline tracking-tight">Topic:</span>
                            <span className="max-w-[140px] truncate">{selectedTopicFilter}</span>
                            <button
                                type="button"
                                onClick={() => setSelectedTopicFilter(null)}
                                className="hover:text-primary-fixed-dim font-bold ml-0.5 text-xs"
                                title="Clear topic filter"
                            >
                                ×
                            </button>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-3 ml-4">
                    <button 
                        onClick={handleReplayToggle}
                        className={`text-[10px] font-bold flex items-center gap-1 uppercase tracking-tighter transition-colors cursor-pointer
                            ${activeConnectionId && isReplaying[activeConnectionId] ? 'text-primary' : 'text-outline hover:text-primary'}
                        `}
                        title="Toggle Timeline Replay"
                    >
                        <History className="w-3.5 h-3.5" />
                        Timeline
                    </button>
                    <button 
                        onClick={handleExport}
                        className="text-[10px] font-bold text-outline hover:text-primary flex items-center gap-1 uppercase tracking-tighter transition-colors cursor-pointer"
                        title="Export to CSV"
                    >
                        <Download className="w-3.5 h-3.5" /> Export
                    </button>
                    <button 
                        onClick={handleTogglePause}
                        className={`text-[10px] font-bold flex items-center gap-1 uppercase tracking-tighter transition-colors cursor-pointer
                            ${activeConnectionId && isPaused[activeConnectionId] ? 'text-secondary hover:text-secondary-fixed' : 'text-outline hover:text-primary'}
                        `}
                    >
                        {activeConnectionId && isPaused[activeConnectionId] ? (
                            <Play className="w-3.5 h-3.5" />
                        ) : (
                            <Pause className="w-3.5 h-3.5" />
                        )}
                        {activeConnectionId && isPaused[activeConnectionId] ? 'Resume' : 'Pause'}
                    </button>
                    <button 
                        onClick={handleClear}
                        className="text-[10px] font-bold text-outline hover:text-tertiary flex items-center gap-1 uppercase tracking-tighter transition-colors cursor-pointer"
                    >
                        <Trash2 className="w-3.5 h-3.5" /> Clear
                    </button>
                </div>
            </div>

            {/* Timeline Slider Overlay */}
            {isReplayActive && timeRange && (
                <div className="px-4 py-2 bg-surface-container-low border-b border-outline-variant/10 flex items-center gap-4 shrink-0 animate-in fade-in slide-in-from-top-1 duration-200">
                    <span className="text-[10px] font-mono text-outline shrink-0">
                        {new Date(timeRange.start).toLocaleString()}
                    </span>
                    <input 
                        type="range"
                        min={timeRange.start}
                        max={timeRange.end}
                        value={sliderValue}
                        onChange={handleSliderChange}
                        className="flex-1 h-1 bg-surface-container-highest rounded-lg appearance-none cursor-pointer accent-primary"
                    />
                    <div className="flex flex-col items-end min-w-[120px]">
                        <span className="text-[10px] font-mono text-primary font-bold">
                            {new Date(sliderValue).toLocaleString()}
                        </span>
                        <span className="text-[8px] font-bold text-outline uppercase tracking-tighter">REPLAYING HISTORY</span>
                    </div>
                </div>
            )}

            {/* Message List (Virtualized) */}
            <div className="flex-1 bg-surface-container-lowest/20">
                {activeMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center opacity-30">
                        <Radio className="w-12 h-12 mb-2 text-outline" />
                        <span className="text-xs font-bold uppercase tracking-widest text-outline">No Messages Yet</span>
                    </div>
                ) : (
                    <Virtuoso
                        ref={virtuosoRef}
                        data={activeMessages}
                        followOutput="smooth"
                        initialTopMostItemIndex={activeMessages.length - 1}
                        className="h-full"
                        itemContent={(index, msg) => {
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
                                setPubTopic(msg.topic);
                                setPubPayload(currentPayload);
                                toast.info("Loaded into publisher");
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
                                                <span className={`text-[9px] font-bold uppercase tracking-tight ${isIncoming ? 'text-primary' : 'text-secondary'}`}>
                                                    {msg.topic}
                                                </span>
                                                <span className="text-[8px] font-mono text-outline opacity-60">
                                                    {new Date(msg.timestamp).toLocaleTimeString('en-GB', { hour12: false })}
                                                </span>
                                                {msg.qos !== undefined && (
                                                    <span className="text-[7px] font-mono text-outline-variant bg-surface-container-highest px-1 rounded">
                                                        Q{msg.qos}
                                                    </span>
                                                )}
                                                {msg.retain && (
                                                    <span className="text-[7px] font-mono text-tertiary bg-tertiary/10 px-1 rounded">
                                                        R
                                                    </span>
                                                )}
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
                                                        title="Load into Publisher"
                                                    >
                                                        <Send className="w-3 h-3" /> To Publisher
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

            {/* Publisher Area */}
            <div className="bg-surface-container border-t border-outline-variant/10 p-3 shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.1)]">
                <div className="flex items-center gap-2 mb-2">
                    <div className="flex-1 flex items-center gap-2 bg-surface-container-lowest rounded px-2 border border-outline-variant/10 focus-within:border-primary/50 transition-colors">
                        <span className="text-[10px] font-black text-outline uppercase tracking-tighter shrink-0">Topic</span>
                        <input 
                            className="bg-transparent border-none focus:ring-0 text-[11px] font-mono flex-1 py-1 text-on-surface" 
                            placeholder="e.g. sensors/temperature" 
                            value={pubTopic}
                            onChange={(e) => setPubTopic(e.target.value)}
                        />
                    </div>
                    <div className="flex items-center gap-3 bg-surface-container-lowest rounded px-2 py-1 border border-outline-variant/10">
                        <div className="flex items-center gap-1.5 border-r border-outline-variant/10 pr-2">
                            <span className="text-[9px] text-outline uppercase font-bold tracking-tighter">QoS</span>
                            <select 
                                className="bg-transparent border-none focus:ring-0 text-[10px] font-bold p-0 text-primary appearance-none cursor-pointer"
                                value={pubQos}
                                onChange={(e) => setPubQos(parseInt(e.target.value))}
                            >
                                <option value={0}>0</option>
                                <option value={1}>1</option>
                                <option value={2}>2</option>
                            </select>
                        </div>
                        <label className="flex items-center gap-1.5 cursor-pointer group">
                            <input 
                                type="checkbox" 
                                className="rounded-sm border-outline-variant/40 bg-surface-container-lowest text-primary focus:ring-0 w-3 h-3 cursor-pointer"
                                checked={pubRetain}
                                onChange={(e) => setPubRetain(e.target.checked)}
                            />
                            <span className="text-[9px] text-outline uppercase font-bold tracking-tighter group-hover:text-primary transition-colors">Retain</span>
                        </label>
                    </div>
                </div>
                
                <div className="flex gap-2 h-24">
                    <div className="flex-1 relative group">
                        <textarea 
                            className="w-full h-full bg-surface-container-lowest border border-outline-variant/10 rounded-lg p-3 text-[11px] font-mono focus:border-primary/50 focus:ring-0 resize-none text-on-surface leading-normal placeholder:text-outline/30" 
                            placeholder='Enter payload (JSON or Text)...'
                            value={pubPayload}
                            onChange={(e) => setPubPayload(e.target.value)}
                        />
                    </div>
                    <button 
                        onClick={handlePublish}
                        disabled={!pubTopic || !pubPayload}
                        className="bg-gradient-to-br from-primary to-primary-container text-on-primary w-24 rounded-lg font-black flex flex-col items-center justify-center gap-1 active:scale-95 hover:brightness-110 transition-all shadow-lg shadow-primary/10 disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed cursor-pointer"
                    >
                        <Send className="w-5 h-5" />
                        <span className="text-[9px] tracking-widest uppercase">Publish</span>
                    </button>
                </div>
            </div>
        </section>
    );
};

export default MessageStream;
