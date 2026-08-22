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
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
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
    ExternalLink,
} from 'lucide-react';
import MessageDetailSheet from './MessageDetailSheet';

function formatTimestamp(isoString: string): string {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString || '';
    const timeStr = d.toLocaleTimeString('en-GB', { hour12: false });
    const msStr = d.getMilliseconds().toString().padStart(3, '0');
    return `${timeStr}.${msStr}`;
}

const SegmentedTopic = ({ topic }: { topic: string }) => {
    if (!topic) return <span className="font-mono text-xs text-muted-foreground italic">(empty)</span>;
    const segments = topic.split('/');
    return (
        <span className="font-mono text-xs truncate max-w-[420px] inline-flex items-center">
            {segments.map((seg, idx) => {
                const isLeaf = idx === segments.length - 1;
                return (
                    <React.Fragment key={idx}>
                        {idx > 0 && (
                            <span className="text-muted-foreground/30 font-bold mx-0.5 select-none">/</span>
                        )}
                        <span className={cn(isLeaf ? "font-semibold text-foreground" : "text-muted-foreground/80")}>
                            {seg}
                        </span>
                    </React.Fragment>
                );
            })}
        </span>
    );
};

const DirectionIndicator = ({ direction }: { direction?: 'incoming' | 'outgoing' }) => {
    const isOut = direction === 'outgoing';
    if (isOut) {
        return (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-blue-400 shrink-0 select-none">
                <span className="text-[9px] leading-none">▲</span>
                OUT
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-emerald-400 shrink-0 select-none">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            IN
        </span>
    );
};

const MessageStream = () => {
    const { 
        messages, activeConnectionId, publish, clearMessages, exportMessages, 
        isPaused, togglePause, isReplaying, replayTimeRange, replayMessages,
        startReplay, stopReplay, setReplayTime, selectedTopicFilter, setSelectedTopicFilter 
    } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [inspectingMsg, setInspectingMsg] = useState<any | null>(null);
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
        <section className="flex-1 flex flex-col bg-background overflow-hidden">
            {/* Toolbar */}
            <div className="h-10 px-3 flex items-center justify-between border-b border-border bg-card/40 shrink-0 gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="relative flex-1 max-w-sm flex items-center">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                        <input 
                            className="h-7 w-full rounded-md border border-input bg-background/50 pl-8 pr-12 text-xs font-mono placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:bg-background transition-colors" 
                            placeholder="Search topics or payloads..." 
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                            type="text"
                        />
                        <div className="absolute right-2 flex items-center pointer-events-none">
                            <kbd className="inline-flex h-4 select-none items-center rounded border border-border bg-muted px-1 font-mono text-[9px] font-medium text-muted-foreground">
                                ⌘K
                            </kbd>
                        </div>
                    </div>
                    {selectedTopicFilter && (
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-primary text-[11px] font-mono shrink-0">
                            <span className="text-[9px] uppercase font-semibold text-muted-foreground">Topic:</span>
                            <span className="max-w-[140px] truncate font-medium">{selectedTopicFilter}</span>
                            <button
                                type="button"
                                onClick={() => setSelectedTopicFilter(null)}
                                className="hover:text-primary-foreground hover:bg-primary/20 rounded-xs p-0.5 transition-colors cursor-pointer"
                                title="Clear topic filter"
                            >
                                <span className="text-xs leading-none">×</span>
                            </button>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <Button 
                        variant="outline"
                        size="sm"
                        onClick={handleReplayToggle}
                        className={cn(
                            "h-7 px-2.5 text-xs gap-1.5 font-medium border-border",
                            isReplayActive ? "text-primary border-primary/30 bg-primary/10" : "hover:bg-accent"
                        )}
                        title="Toggle Timeline Replay"
                    >
                        <History className="w-3.5 h-3.5" />
                        <span>Timeline</span>
                    </Button>
                    <Button 
                        variant="outline"
                        size="sm"
                        onClick={handleExport}
                        className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent"
                        title="Export to CSV"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export</span>
                    </Button>
                    <Button 
                        variant="outline"
                        size="sm"
                        onClick={handleTogglePause}
                        className={cn(
                            "h-7 px-2.5 text-xs gap-1.5 font-medium border-border",
                            activeConnectionId && isPaused[activeConnectionId] ? "text-amber-400 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20" : "hover:bg-accent"
                        )}
                        title={activeConnectionId && isPaused[activeConnectionId] ? "Resume Stream" : "Pause Stream"}
                    >
                        {activeConnectionId && isPaused[activeConnectionId] ? (
                            <>
                                <Play className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Resume</span>
                            </>
                        ) : (
                            <>
                                <Pause className="w-3.5 h-3.5 text-amber-400" />
                                <span>Pause</span>
                            </>
                        )}
                    </Button>
                    <Button 
                        variant="outline"
                        size="sm"
                        onClick={handleClear}
                        className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent hover:text-destructive"
                        title="Clear Messages"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear</span>
                    </Button>
                </div>
            </div>

            {/* Timeline Slider Overlay */}
            {isReplayActive && timeRange && (
                <div className="px-3 py-2 bg-card/80 border-b border-border flex items-center gap-3 shrink-0 animate-in fade-in slide-in-from-top-1 duration-150">
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        {new Date(timeRange.start).toLocaleTimeString()}
                    </span>
                    <input 
                        type="range"
                        min={timeRange.start}
                        max={timeRange.end}
                        value={sliderValue}
                        onChange={handleSliderChange}
                        className="flex-1 h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                    />
                    <div className="flex flex-col items-end min-w-[120px]">
                        <span className="text-[10px] font-mono text-primary font-bold">
                            {new Date(sliderValue).toLocaleTimeString()}
                        </span>
                        <span className="text-[8px] font-mono text-muted-foreground uppercase tracking-wider">REPLAYING HISTORY</span>
                    </div>
                </div>
            )}

            {/* Message List (Virtualized High-Density Log View) */}
            <div className="flex-1 bg-background overflow-hidden">
                {activeMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/10">
                        <div className="w-12 h-12 bg-muted/20 rounded-xl flex items-center justify-center text-muted-foreground border border-border/50 mb-3">
                            <Radio className="w-6 h-6" />
                        </div>
                        <h3 className="text-xs font-semibold text-foreground mb-1 tracking-tight">No Messages Yet</h3>
                        <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed">
                            Incoming and outgoing MQTT messages for this broker will appear here in real-time.
                        </p>
                    </div>
                ) : (
                    <Virtuoso
                        ref={virtuosoRef}
                        data={activeMessages}
                        followOutput="smooth"
                        initialTopMostItemIndex={activeMessages.length > 0 ? activeMessages.length - 1 : 0}
                        className="h-full"
                        itemContent={(index, msg) => {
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
                                        <div 
                                            onClick={() => {
                                                setSelectedMsgId(msg.id);
                                                setInspectingMsg(msg);
                                            }}
                                            className={cn(
                                                "group px-3 py-2 border-b border-border/40 hover:bg-muted/30 transition-colors cursor-pointer text-left select-text",
                                                isSelected && "bg-primary/5 ring-1 ring-inset ring-primary/30"
                                            )}
                                        >
                                            {/* Header Row: Direction, Topic, QoS/Retain, Timestamp */}
                                            <div className="flex items-center gap-2 mb-1 min-w-0">
                                                <DirectionIndicator direction={msg.direction} />
                                                
                                                <SegmentedTopic topic={msg.topic} />

                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    {msg.qos !== undefined && (
                                                        <Badge variant="outline" className="text-[10px] font-mono font-medium h-4 px-1.5 py-0 text-muted-foreground border-border/50 bg-muted/20">
                                                            QoS {msg.qos}
                                                        </Badge>
                                                    )}
                                                    {msg.retain && (
                                                        <Badge variant="outline" className="text-[10px] font-mono font-medium h-4 px-1.5 py-0 text-amber-400/90 border-amber-500/30 bg-amber-500/10">
                                                            Retain
                                                        </Badge>
                                                    )}
                                                </div>

                                                <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap ml-auto shrink-0 select-none">
                                                    {formatTimestamp(msg.timestamp)}
                                                </span>
                                            </div>

                                            {/* Payload Line */}
                                            <div className="font-mono text-xs text-foreground/90 bg-muted/20 p-2 rounded-sm border border-border/40 group-hover:border-border/70 transition-colors line-clamp-3 whitespace-pre-wrap break-all leading-relaxed">
                                                {currentPayload}
                                            </div>

                                            {/* Inline Action Bar when selected */}
                                            {isSelected && (
                                                <div 
                                                    className="mt-2 flex items-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={() => setInspectingMsg(msg)}
                                                        className="h-6 px-2 text-[10px] font-mono gap-1 border-border/60 hover:bg-accent text-primary"
                                                    >
                                                        <Radio className="w-3 h-3 text-primary" /> Inspect
                                                    </Button>
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={handleCopyTopic}
                                                        className="h-6 px-2 text-[10px] font-mono gap-1 border-border/60 hover:bg-accent"
                                                    >
                                                        <FileText className="w-3 h-3 text-muted-foreground" /> Topic
                                                    </Button>
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={handleCopyPayload}
                                                        className="h-6 px-2 text-[10px] font-mono gap-1 border-border/60 hover:bg-accent"
                                                    >
                                                        <Copy className="w-3 h-3 text-muted-foreground" /> Payload
                                                    </Button>
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={handlePrettify}
                                                        className="h-6 px-2 text-[10px] font-mono gap-1 border-border/60 hover:bg-accent"
                                                    >
                                                        <Code className="w-3 h-3 text-muted-foreground" /> {formattedMsgs[msg.id] ? 'Revert' : 'Prettify'}
                                                    </Button>
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        onClick={handleLoadIntoPublisher}
                                                        className="h-6 px-2 text-[10px] font-mono gap-1 border-border/60 hover:bg-accent"
                                                    >
                                                        <Send className="w-3 h-3 text-muted-foreground" /> To Publisher
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </ContextMenuTrigger>

                                    <ContextMenuContent className="w-48">
                                        <ContextMenuItem onClick={() => setInspectingMsg(msg)}>
                                            <ExternalLink className="w-3.5 h-3.5 text-primary" />
                                            <span>Inspect Message</span>
                                        </ContextMenuItem>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem onClick={handleCopyPayload}>
                                            <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                                            <span>Copy Payload</span>
                                        </ContextMenuItem>
                                        <ContextMenuItem onClick={handleCopyTopic}>
                                            <FileText className="w-3.5 h-3.5 text-muted-foreground" />
                                            <span>Copy Topic</span>
                                        </ContextMenuItem>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem onClick={handleLoadIntoPublisher}>
                                            <Send className="w-3.5 h-3.5 text-primary" />
                                            <span>Load into Publisher</span>
                                        </ContextMenuItem>
                                        <ContextMenuItem onClick={handlePrettify}>
                                            <Code className="w-3.5 h-3.5 text-emerald-400" />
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
            <div className="bg-card border-t border-border p-3 shrink-0">
                <div className="flex items-center gap-2 mb-2">
                    <div className="flex-1 flex items-center gap-2 bg-background rounded-md px-2.5 py-1 border border-input focus-within:ring-1 focus-within:ring-ring transition-colors">
                        <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider shrink-0">Topic</span>
                        <input 
                            className="bg-transparent border-none focus:outline-none focus:ring-0 text-xs font-mono flex-1 text-foreground placeholder:text-muted-foreground/50" 
                            placeholder="e.g. sensors/temperature" 
                            value={pubTopic}
                            onChange={(e) => setPubTopic(e.target.value)}
                        />
                    </div>
                    <div className="flex items-center gap-2 bg-background rounded-md px-2.5 py-1 border border-input">
                        <div className="flex items-center gap-1.5 border-r border-border pr-2.5">
                            <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider">QoS</span>
                            <select 
                                className="bg-transparent border-none focus:outline-none text-xs font-mono font-medium text-primary cursor-pointer p-0"
                                value={pubQos}
                                onChange={(e) => setPubQos(parseInt(e.target.value))}
                            >
                                <option value={0} className="bg-popover text-popover-foreground">0</option>
                                <option value={1} className="bg-popover text-popover-foreground">1</option>
                                <option value={2} className="bg-popover text-popover-foreground">2</option>
                            </select>
                        </div>
                        <label className="flex items-center gap-1.5 cursor-pointer select-none">
                            <input 
                                type="checkbox" 
                                className="h-3.5 w-3.5 rounded border-input text-primary focus:ring-1 focus:ring-ring cursor-pointer"
                                checked={pubRetain}
                                onChange={(e) => setPubRetain(e.target.checked)}
                            />
                            <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors">Retain</span>
                        </label>
                    </div>
                </div>
                
                <div className="flex gap-2">
                    <div className="flex-1">
                        <textarea 
                            className="w-full h-20 bg-background border border-input rounded-md p-2.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring resize-none text-foreground placeholder:text-muted-foreground/50 leading-relaxed" 
                            placeholder='Enter payload (JSON or Text)...'
                            value={pubPayload}
                            onChange={(e) => setPubPayload(e.target.value)}
                        />
                    </div>
                    <Button 
                        onClick={handlePublish}
                        disabled={!pubTopic || !pubPayload}
                        className="w-24 h-20 rounded-md font-sans font-semibold flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
                    >
                        <Send className="w-4 h-4" />
                        <span className="text-[10px] tracking-wider uppercase font-bold">Publish</span>
                    </Button>
                </div>
            </div>

            {/* Message Detail Sheet */}
            <MessageDetailSheet
                open={!!inspectingMsg}
                onOpenChange={(open) => !open && setInspectingMsg(null)}
                message={inspectingMsg}
                onLoadIntoPublisher={(topic, payload) => {
                    setPubTopic(topic);
                    setPubPayload(payload);
                }}
            />
        </section>
    );
};

export default MessageStream;
