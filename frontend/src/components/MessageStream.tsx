import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Virtuoso } from 'react-virtuoso';

const MessageStream = () => {
    const { 
        messages, activeConnectionId, publish, clearMessages, exportMessages, 
        isPaused, togglePause, isReplaying, replayTimeRange, replayMessages,
        startReplay, stopReplay, setReplayTime 
    } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [filter, setFilter] = useState('');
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

        if (!filter) return msgs;
        return msgs.filter(m => 
            m.topic.toLowerCase().includes(filter.toLowerCase()) || 
            m.payload.toLowerCase().includes(filter.toLowerCase())
        );
    }, [messages, replayMessages, isReplaying, activeConnectionId, filter]);

    const handleReplayToggle = async () => {
        if (!activeConnectionId) return;
        if (isReplaying[activeConnectionId]) {
            stopReplay(activeConnectionId);
        } else {
            await startReplay(activeConnectionId);
            const range = replayTimeRange[activeConnectionId];
            if (range) setSliderValue(range.end);
        }
    };

    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseInt(e.target.value);
        setSliderValue(val);
        if (activeConnectionId) {
            setReplayTime(activeConnectionId, val);
        }
    };

    const handlePublish = () => {
        if (!activeConnectionId) return;
        publish(activeConnectionId, pubTopic, pubPayload, pubQos, pubRetain);
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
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
                <div className="flex items-center gap-2 flex-1">
                    <span className="material-symbols-outlined text-outline text-[16px]">search</span>
                    <input 
                        className="bg-transparent border-none focus:ring-0 text-[11px] font-mono w-full placeholder:text-outline/40 text-on-surface" 
                        placeholder="Search topics or payloads..." 
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        type="text"
                    />
                </div>
                <div className="flex items-center gap-3 ml-4">
                    <button 
                        onClick={handleReplayToggle}
                        className={`text-[10px] font-bold flex items-center gap-1 uppercase tracking-tighter transition-colors
                            ${activeConnectionId && isReplaying[activeConnectionId] ? 'text-primary' : 'text-outline hover:text-primary'}
                        `}
                        title="Toggle Timeline Replay"
                    >
                        <span className="material-symbols-outlined text-[14px]">{activeConnectionId && isReplaying[activeConnectionId] ? 'history_toggle_off' : 'history'}</span>
                        Timeline
                    </button>
                    <button 
                        onClick={() => activeConnectionId && exportMessages(activeConnectionId, 'csv')}
                        className="text-[10px] font-bold text-outline hover:text-primary flex items-center gap-1 uppercase tracking-tighter transition-colors"
                        title="Export to CSV"
                    >
                        <span className="material-symbols-outlined text-[14px]">download</span> Export
                    </button>
                    <button 
                        onClick={() => activeConnectionId && togglePause(activeConnectionId)}
                        className={`text-[10px] font-bold flex items-center gap-1 uppercase tracking-tighter transition-colors
                            ${activeConnectionId && isPaused[activeConnectionId] ? 'text-secondary hover:text-secondary-fixed' : 'text-outline hover:text-primary'}
                        `}
                    >
                        <span className="material-symbols-outlined text-[14px]">
                            {activeConnectionId && isPaused[activeConnectionId] ? 'play_arrow' : 'pause'}
                        </span> 
                        {activeConnectionId && isPaused[activeConnectionId] ? 'Resume' : 'Pause'}
                    </button>
                    <button 
                        onClick={() => activeConnectionId && clearMessages(activeConnectionId)}
                        className="text-[10px] font-bold text-outline hover:text-tertiary flex items-center gap-1 uppercase tracking-tighter transition-colors"
                    >
                        <span className="material-symbols-outlined text-[14px]">delete_sweep</span> Clear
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
                    <div className="h-full flex flex-col items-center justify-center opacity-20 grayscale">
                        <span className="material-symbols-outlined text-6xl mb-2">forum</span>
                        <span className="text-xs font-bold uppercase tracking-widest">No Messages Yet</span>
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
                            
                            return (
                                <div className={`p-2 flex flex-col ${isIncoming ? 'items-start' : 'items-end'}`}>
                                    <div className={`flex items-center gap-2 mb-1 px-1 ${isIncoming ? 'flex-row' : 'flex-row-reverse'}`}>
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
                                            <button className="text-[9px] font-bold uppercase text-outline hover:text-primary transition-colors flex items-center gap-1 bg-surface-container px-2 py-0.5 rounded border border-outline-variant/10">
                                                <span className="material-symbols-outlined text-[12px]">data_object</span> Prettify
                                            </button>
                                        </div>
                                    )}
                                </div>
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
                        <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button className="material-symbols-outlined text-[16px] text-outline hover:text-primary">expand_content</button>
                        </div>
                    </div>
                    <button 
                        onClick={handlePublish}
                        disabled={!pubTopic || !pubPayload}
                        className="bg-gradient-to-br from-primary to-primary-container text-on-primary w-24 rounded-lg font-black flex flex-col items-center justify-center gap-1 active:scale-95 hover:brightness-110 transition-all shadow-lg shadow-primary/10 disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed"
                    >
                        <span className="material-symbols-outlined text-2xl">send</span>
                        <span className="text-[9px] tracking-widest uppercase">Publish</span>
                    </button>
                </div>
            </div>
        </section>
    );
};

export default MessageStream;
