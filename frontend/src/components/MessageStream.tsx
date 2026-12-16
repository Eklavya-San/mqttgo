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
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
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
    HelpCircle,
    X,
    Database,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { parseFilterQuery, matchesFilter, removeTokenFromQuery } from '@/lib/filterQuery';
import MessageDetailSheet from './MessageDetailSheet';
import PublisherDrawer, { PublisherDrawerRef } from './PublisherDrawer';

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
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-blue-500 shrink-0 select-none">
                <span className="text-[9px] leading-none">▲</span>
                OUT
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-emerald-500 shrink-0 select-none">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            IN
        </span>
    );
};

const MessageStream = () => {
    const { 
        messages, activeConnectionId, publish, clearMessages, exportMessages, 
        isPaused, togglePause, isReplaying, replayTimeRange, replayMessages,
        startReplay, stopReplay, setReplayTime, selectedTopicFilter, setSelectedTopicFilter,
        searchFilter, setSearchFilter, bufferCapacity, setBufferCapacity
    } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [inspectingMsg, setInspectingMsg] = useState<any | null>(null);
    const [formattedMsgs, setFormattedMsgs] = useState<Record<string, string>>({});
    const virtuosoRef = useRef<any>(null);
    const publisherRef = useRef<PublisherDrawerRef>(null);

    // Prune formattedMsgs cache: drop entries whose ids are no longer in the
    // message list so the record cannot grow unboundedly.
    useEffect(() => {
        const activeIds = new Set([
            ...(messages[activeConnectionId || ''] || []).map((m) => m.id),
            ...(replayMessages[activeConnectionId || ''] || []).map((m) => m.id),
        ]);
        setFormattedMsgs((prev) => {
            const keys = Object.keys(prev);
            if (keys.every((k) => activeIds.has(k))) return prev;
            const next: Record<string, string> = {};
            for (const k of keys) {
                if (activeIds.has(k)) next[k] = prev[k];
            }
            return next;
        });
    }, [messages, replayMessages, activeConnectionId]);

    // Replay Slider State
    const [sliderValue, setSliderValue] = useState(0);

    const parsedFilter = useMemo(() => parseFilterQuery(searchFilter), [searchFilter]);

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

        if (!parsedFilter.isEmpty) {
            result = result.filter(m => matchesFilter(m, parsedFilter));
        }

        return result;
    }, [messages, replayMessages, isReplaying, activeConnectionId, parsedFilter, selectedTopicFilter]);

    // Keyboard navigation (ArrowUp, ArrowDown, Enter)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const tag = (document.activeElement?.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || document.activeElement?.getAttribute('contenteditable') === 'true') {
                return;
            }

            if (activeMessages.length === 0) return;

            const currentIndex = activeMessages.findIndex(m => m.id === selectedMsgId);

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const nextIndex = currentIndex < activeMessages.length - 1 ? currentIndex + 1 : 0;
                const nextMsg = activeMessages[nextIndex];
                setSelectedMsgId(nextMsg.id);
                virtuosoRef.current?.scrollToIndex({ index: nextIndex, align: 'center', behavior: 'auto' });
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prevIndex = currentIndex > 0 ? currentIndex - 1 : activeMessages.length - 1;
                const prevMsg = activeMessages[prevIndex];
                setSelectedMsgId(prevMsg.id);
                virtuosoRef.current?.scrollToIndex({ index: prevIndex, align: 'center', behavior: 'auto' });
            } else if (e.key === 'Enter' && selectedMsgId) {
                const sel = activeMessages.find(m => m.id === selectedMsgId);
                if (sel) {
                    setInspectingMsg(sel);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeMessages, selectedMsgId]);

    const handleReplayToggle = async () => {
        if (!activeConnectionId) return;
        if (isReplaying[activeConnectionId]) {
            stopReplay(activeConnectionId);
            toast.info("Timeline replay stopped");
        } else {
            const range = await startReplay(activeConnectionId);
            if (range) {
                setSliderValue(range.end);
                toast.info("Timeline replay started");
            } else {
                toast.warning("No message history to replay");
            }
        }
    };

    const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseInt(e.target.value);
        setSliderValue(val);
        if (activeConnectionId) {
            setReplayTime(activeConnectionId, val);
        }
    };

    const handleLoadIntoPublisher = (topic: string, payload: string, qos: number = 0, retain: boolean = false) => {
        publisherRef.current?.loadMessage({ topic, payload, qos, retain });
        toast.info("Loaded into publisher");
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
                            className="h-7 w-full rounded-md border border-input bg-background/50 pl-8 pr-16 text-xs font-mono placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:bg-background transition-colors" 
                            placeholder="Filter (e.g. topic: qos: dir:)..." 
                            value={searchFilter}
                            onChange={(e) => setSearchFilter(e.target.value)}
                            type="text"
                        />
                        <div className="absolute right-1.5 flex items-center gap-1">
                            {searchFilter && (
                                <button
                                    type="button"
                                    onClick={() => setSearchFilter('')}
                                    className="h-4 w-4 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                                    title="Clear search"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                            <kbd className="inline-flex h-4 select-none items-center rounded border border-border bg-muted px-1 font-mono text-[9px] font-medium text-muted-foreground pointer-events-none">
                                ⌘K
                            </kbd>
                        </div>
                    </div>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <button
                                type="button"
                                className="h-7 px-2 text-[10px] font-mono font-medium rounded-md border border-border/70 bg-card/60 hover:bg-accent text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                                aria-label="Search syntax helper"
                            >
                                <HelpCircle className="w-3.5 h-3.5 text-primary" />
                                <span className="hidden sm:inline">Syntax</span>
                            </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" align="start" className="p-2.5 max-w-xs space-y-1.5 bg-popover text-popover-foreground border border-border shadow-md rounded-md z-50">
                            <div className="font-semibold text-[11px] text-foreground border-b border-border pb-1">Power Search Syntax</div>
                            <div className="grid grid-cols-[60px_1fr] gap-x-2 gap-y-1 text-[10px] font-mono">
                                <span className="text-primary font-bold">topic:</span>
                                <span className="text-muted-foreground">e.g. topic:sensors/</span>
                                <span className="text-primary font-bold">payload:</span>
                                <span className="text-muted-foreground">e.g. payload:ACTIVE</span>
                                <span className="text-primary font-bold">qos:</span>
                                <span className="text-muted-foreground">e.g. qos:0 | qos:1 | qos:2</span>
                                <span className="text-primary font-bold">dir:</span>
                                <span className="text-muted-foreground">e.g. dir:in | dir:out</span>
                                <span className="text-primary font-bold">retain:</span>
                                <span className="text-muted-foreground">e.g. retain:true | retain:false</span>
                            </div>
                            <div className="text-[9px] text-muted-foreground pt-1 border-t border-border/50">
                                Plain text searches topic & payload.
                            </div>
                        </TooltipContent>
                    </Tooltip>

                    {parsedFilter.tokens.filter(t => t.type !== 'text').length > 0 && (
                        <div className="flex items-center gap-1 shrink-0 overflow-x-auto py-0.5 max-w-[260px]">
                            {parsedFilter.tokens.filter(t => t.type !== 'text').map((t, idx) => (
                                <span
                                    key={idx}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 border border-primary/20 text-primary text-[10px] font-mono shrink-0"
                                >
                                    <span className="font-semibold">{t.key || t.type}:</span>
                                    <span className="text-foreground">{t.value}</span>
                                    <button
                                        type="button"
                                        onClick={() => setSearchFilter(removeTokenFromQuery(searchFilter, t.raw))}
                                        className="hover:text-foreground text-primary/70 hover:bg-primary/20 rounded-xs ml-0.5 p-0.5 leading-none transition-colors cursor-pointer"
                                        title={`Remove ${t.raw}`}
                                    >
                                        <X className="w-2.5 h-2.5" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}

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
                    {/* Buffer Utilization / Capacity Limit Selector */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px] font-mono gap-1 text-muted-foreground hover:text-foreground border-border hover:bg-accent"
                                title="RAM Buffer Limit"
                            >
                                <Database className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>{activeMessages.length}/{bufferCapacity}</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuLabel className="text-[10px] uppercase font-mono text-muted-foreground">RAM Buffer Limit</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {[200, 500, 1000, 5000].map((cap) => (
                                <DropdownMenuItem
                                    key={cap}
                                    onClick={() => {
                                        setBufferCapacity(cap);
                                        toast.info(`RAM buffer capacity set to ${cap} msgs`);
                                    }}
                                    className={cn("cursor-pointer font-mono text-xs justify-between", bufferCapacity === cap && "font-bold text-primary")}
                                >
                                    <span>{cap} messages</span>
                                    {bufferCapacity === cap && <span>✓</span>}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>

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
                            activeConnectionId && isPaused[activeConnectionId] ? "text-amber-500 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20" : "hover:bg-accent"
                        )}
                        title={activeConnectionId && isPaused[activeConnectionId] ? "Resume Stream" : "Pause Stream"}
                    >
                        {activeConnectionId && isPaused[activeConnectionId] ? (
                            <>
                                <Play className="w-3.5 h-3.5 text-emerald-500" />
                                <span>Resume</span>
                            </>
                        ) : (
                            <>
                                <Pause className="w-3.5 h-3.5 text-amber-500" />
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
                                                        onClick={() => handleLoadIntoPublisher(msg.topic, currentPayload, msg.qos, msg.retain)}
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
                                        <ContextMenuItem onClick={() => handleLoadIntoPublisher(msg.topic, currentPayload, msg.qos, msg.retain)}>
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

            {/* Publisher Drawer */}
            <PublisherDrawer ref={publisherRef} />

            {/* Message Detail Sheet */}
            <MessageDetailSheet
                open={!!inspectingMsg}
                onOpenChange={(open) => !open && setInspectingMsg(null)}
                message={inspectingMsg}
                onLoadIntoPublisher={(topic, payload) => {
                    handleLoadIntoPublisher(topic, payload, inspectingMsg?.qos, inspectingMsg?.retain);
                }}
            />
        </section>
    );
};

export default MessageStream;
