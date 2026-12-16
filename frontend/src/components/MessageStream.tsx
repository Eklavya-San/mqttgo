import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { VirtuosoHandle } from 'react-virtuoso';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
    Search,
    History,
    Download,
    Play,
    Pause,
    Trash2,
    HelpCircle,
    X,
    Database,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { parseFilterQuery, matchesFilter, removeTokenFromQuery } from '@/lib/filterQuery';
import PublisherDrawer, { PublisherDrawerRef } from './PublisherDrawer';
import VirtualizedMessageList, { EmptyStateConfig, StreamMessage } from './VirtualizedMessageList';

const MessageStream = () => {
    const {
        messages, connections, statuses, connectionErrors, activeConnectionId,
        connect, clearMessages, exportMessages,
        isPaused, togglePause, isReplaying, replayTimeRange, replayMessages,
        startReplay, stopReplay, setReplayTime, selectedTopicFilter, setSelectedTopicFilter,
        searchFilter, setSearchFilter, bufferCapacity, setBufferCapacity,
        selectedMessageId, setSelectedMessageId, setInspectorOpen,
    } = useMqttStore();
    const virtuosoRef = useRef<VirtuosoHandle>(null);
    const publisherRef = useRef<PublisherDrawerRef>(null);

    // Replay Slider State
    const [sliderValue, setSliderValue] = useState(0);

    const parsedFilter = useMemo(() => parseFilterQuery(searchFilter), [searchFilter]);

    const rawMessages = useMemo(() => {
        if (!activeConnectionId) return [];
        const isReplay = isReplaying[activeConnectionId];
        return isReplay
            ? (replayMessages[activeConnectionId] || [])
            : (messages[activeConnectionId] || []);
    }, [messages, replayMessages, isReplaying, activeConnectionId]);

    const activeMessages = useMemo(() => {
        let result = rawMessages;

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
    }, [rawMessages, parsedFilter, selectedTopicFilter]);

    const activeConn = useMemo(
        () => connections.find((c) => c.id === activeConnectionId),
        [connections, activeConnectionId]
    );
    const connStatus = activeConnectionId ? statuses[activeConnectionId] : undefined;
    const connError = activeConnectionId ? connectionErrors[activeConnectionId] : undefined;

    const emptyState: EmptyStateConfig = useMemo(() => {
        const hasFilters = Boolean(selectedTopicFilter || searchFilter.trim());
        if (rawMessages.length > 0 || (connStatus === 'CONNECTED' && hasFilters)) {
            return {
                type: 'filtered-empty',
                onClearFilters: () => {
                    setSelectedTopicFilter(null);
                    setSearchFilter('');
                },
            };
        }
        if (connStatus === 'ERROR' || (connStatus !== 'CONNECTED' && connError)) {
            return {
                type: 'error',
                error: connError || 'Failed to connect to broker',
                onRetry: activeConn ? () => connect(activeConn) : undefined,
            };
        }
        if (connStatus !== 'CONNECTED') {
            return {
                type: 'disconnected',
                onConnect: activeConn ? () => connect(activeConn) : undefined,
            };
        }
        return { type: 'listening' };
    }, [rawMessages.length, connStatus, connError, selectedTopicFilter, searchFilter, activeConn, connect, setSelectedTopicFilter, setSearchFilter]);

    // Keyboard navigation (ArrowUp, ArrowDown, Enter)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const activeEl = document.activeElement as HTMLElement | null;
            const targetTag = (target?.tagName || '').toUpperCase();
            const activeTag = (activeEl?.tagName || '').toUpperCase();
            if (
                targetTag === 'INPUT' ||
                targetTag === 'TEXTAREA' ||
                targetTag === 'SELECT' ||
                activeTag === 'INPUT' ||
                activeTag === 'TEXTAREA' ||
                activeTag === 'SELECT' ||
                target?.isContentEditable ||
                activeEl?.isContentEditable ||
                target?.closest('[role="dialog"], [role="menu"]') ||
                activeEl?.closest('[role="dialog"], [role="menu"]')
            ) {
                return;
            }

            if (activeMessages.length === 0) return;

            const currentIndex = activeMessages.findIndex(m => m.id === selectedMessageId);

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const nextIndex = currentIndex < activeMessages.length - 1 ? currentIndex + 1 : 0;
                const nextMsg = activeMessages[nextIndex];
                setSelectedMessageId(nextMsg.id);
                virtuosoRef.current?.scrollToIndex({ index: nextIndex, align: 'center', behavior: 'auto' });
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prevIndex = currentIndex > 0 ? currentIndex - 1 : activeMessages.length - 1;
                const prevMsg = activeMessages[prevIndex];
                setSelectedMessageId(prevMsg.id);
                virtuosoRef.current?.scrollToIndex({ index: prevIndex, align: 'center', behavior: 'auto' });
            } else if (e.key === 'Enter' && selectedMessageId) {
                if (
                    targetTag === 'BUTTON' ||
                    targetTag === 'A' ||
                    activeTag === 'BUTTON' ||
                    activeTag === 'A' ||
                    target?.closest('button, a') ||
                    activeEl?.closest('button, a')
                ) {
                    return;
                }
                const sel = activeMessages.find(m => m.id === selectedMessageId);
                if (sel) {
                    setInspectorOpen(true);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeMessages, selectedMessageId, setSelectedMessageId, setInspectorOpen]);

    const handleSelectMessage = useCallback((msg: StreamMessage) => {
        setSelectedMessageId(msg.id);
        setInspectorOpen(true);
    }, [setSelectedMessageId, setInspectorOpen]);

    const handleCopyTopic = useCallback((msg: StreamMessage) => {
        navigator.clipboard.writeText(msg.topic);
        toast.success("Topic copied");
    }, []);

    const handleCopyPayload = useCallback((msg: StreamMessage) => {
        navigator.clipboard.writeText(msg.payload);
        toast.success("Payload copied to clipboard");
    }, []);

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

    const handleLoadIntoPublisher = useCallback((topic: string, payload: string, qos: number = 0, retain: boolean = false) => {
        publisherRef.current?.loadMessage({ topic, payload, qos, retain });
        toast.info("Loaded into publisher");
    }, []);

    const handleLoadMsgIntoPublisher = useCallback((msg: StreamMessage) => {
        handleLoadIntoPublisher(msg.topic, msg.payload, msg.qos, msg.retain);
    }, [handleLoadIntoPublisher]);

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
                                className="h-7 px-2 text-[11px] font-mono tabular-nums gap-1 text-muted-foreground hover:text-foreground border-border hover:bg-accent"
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
                            activeConnectionId && isPaused[activeConnectionId] ? "text-amber-700 dark:text-amber-400 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20" : "hover:bg-accent"
                        )}
                        title={activeConnectionId && isPaused[activeConnectionId] ? "Resume Stream" : "Pause Stream"}
                    >
                        {activeConnectionId && isPaused[activeConnectionId] ? (
                            <>
                                <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                <span>Resume</span>
                            </>
                        ) : (
                            <>
                                <Pause className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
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
                    <span className="text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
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
                        <span className="text-[10px] font-mono tabular-nums text-primary font-bold">
                            {new Date(sliderValue).toLocaleTimeString()}
                        </span>
                        <span className="text-[8px] font-mono text-muted-foreground uppercase tracking-wider">REPLAYING HISTORY</span>
                    </div>
                </div>
            )}

            {/* Message List (Virtualized High-Density Log View) */}
            <div className="flex-1 bg-background overflow-hidden">
                <VirtualizedMessageList
                    messages={activeMessages}
                    selectedId={selectedMessageId}
                    onSelect={handleSelectMessage}
                    emptyState={emptyState}
                    streamKey={`${activeConnectionId ?? ''}|${searchFilter}|${selectedTopicFilter ?? ''}|${Boolean(isReplayActive)}`}
                    onCopyTopic={handleCopyTopic}
                    onCopyPayload={handleCopyPayload}
                    onLoadIntoPublisher={handleLoadMsgIntoPublisher}
                    virtuosoRef={virtuosoRef}
                />
            </div>

            {/* Publisher Drawer */}
            <PublisherDrawer ref={publisherRef} />
        </section>
    );
};

export default MessageStream;
