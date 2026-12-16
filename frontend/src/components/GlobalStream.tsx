import React, { useMemo, useRef, useEffect, useCallback } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { VirtuosoHandle } from 'react-virtuoso';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
    Search,
    Play,
    Pause,
    Trash2,
    Radio,
    HelpCircle,
    X,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { parseFilterQuery, matchesFilter, removeTokenFromQuery } from '@/lib/filterQuery';
import VirtualizedMessageList, { EmptyStateConfig, StreamMessage } from './VirtualizedMessageList';

const GlobalStream = () => {
    const {
        messages, connections, statuses, connectionErrors, connect, clearMessages, globalPaused, toggleGlobalPause,
        setActiveConnection, setView, searchFilter, setSearchFilter,
        setPendingPublisherLoad, selectedMessageId, setSelectedMessageId, setInspectorOpen,
    } = useMqttStore();
    const virtuosoRef = useRef<VirtuosoHandle>(null);

    const parsedFilter = useMemo(() => parseFilterQuery(searchFilter), [searchFilter]);

    const rawMessages = useMemo<StreamMessage[]>(() => {
        const flattened = Object.entries(messages).flatMap(([connId, msgs]) => {
            const conn = connections.find(c => c.id === connId);
            return msgs.map(m => ({ ...m, connName: conn?.name || connId, connId }));
        });

        return flattened.sort((a, b) => {
            const ta = typeof a.timestampMs === 'number' ? a.timestampMs : new Date(a.timestamp).getTime();
            const tb = typeof b.timestampMs === 'number' ? b.timestampMs : new Date(b.timestamp).getTime();
            return ta - tb;
        });
    }, [messages, connections]);

    const allMessages = useMemo(() => {
        if (parsedFilter.isEmpty) return rawMessages;
        return rawMessages.filter(m => matchesFilter(m, parsedFilter));
    }, [rawMessages, parsedFilter]);

    const emptyState: EmptyStateConfig = useMemo(() => {
        const anyConnected = Object.values(statuses).some((s) => s === 'CONNECTED');
        const firstErrorEntry = Object.entries(connectionErrors).find(([, err]) => Boolean(err));

        if (rawMessages.length > 0 || (anyConnected && searchFilter.trim().length > 0)) {
            return {
                type: 'filtered-empty',
                onClearFilters: () => setSearchFilter(''),
            };
        }
        if (!anyConnected && firstErrorEntry) {
            const [errConnId, firstError] = firstErrorEntry;
            const errConn = connections.find((c) => c.id === errConnId);
            return {
                type: 'error',
                error: firstError,
                onRetry: errConn ? () => connect(errConn) : undefined,
            };
        }
        if (!anyConnected) {
            return {
                type: 'disconnected',
            };
        }
        return { type: 'listening' };
    }, [statuses, connectionErrors, connections, connect, rawMessages.length, searchFilter, setSearchFilter]);

    const handleSelectMessage = useCallback((msg: StreamMessage) => {
        setSelectedMessageId(msg.id);
        setInspectorOpen(true);
    }, [setSelectedMessageId, setInspectorOpen]);

    // Keyboard navigation (ArrowUp, ArrowDown, Enter)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const activeEl = document.activeElement as HTMLElement | null;
            const tag = (target?.tagName || activeEl?.tagName || '').toUpperCase();
            if (
                tag === 'INPUT' ||
                tag === 'TEXTAREA' ||
                tag === 'SELECT' ||
                target?.isContentEditable ||
                activeEl?.isContentEditable
            ) {
                return;
            }

            if (allMessages.length === 0) return;

            const currentIndex = allMessages.findIndex(m => m.id === selectedMessageId);

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const nextIndex = currentIndex < allMessages.length - 1 ? currentIndex + 1 : 0;
                const nextMsg = allMessages[nextIndex];
                setSelectedMessageId(nextMsg.id);
                virtuosoRef.current?.scrollToIndex({ index: nextIndex, align: 'center', behavior: 'auto' });
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prevIndex = currentIndex > 0 ? currentIndex - 1 : allMessages.length - 1;
                const prevMsg = allMessages[prevIndex];
                setSelectedMessageId(prevMsg.id);
                virtuosoRef.current?.scrollToIndex({ index: prevIndex, align: 'center', behavior: 'auto' });
            } else if (e.key === 'Enter' && selectedMessageId) {
                const sel = allMessages.find(m => m.id === selectedMessageId);
                if (sel) {
                    setInspectorOpen(true);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [allMessages, selectedMessageId, setSelectedMessageId, setInspectorOpen]);

    const handleCopyTopic = useCallback((msg: StreamMessage) => {
        navigator.clipboard.writeText(msg.topic);
        toast.success("Topic copied");
    }, []);

    const handleCopyPayload = useCallback((msg: StreamMessage) => {
        navigator.clipboard.writeText(msg.payload);
        toast.success("Payload copied to clipboard");
    }, []);

    const handleLoadIntoPublisher = useCallback((msg: StreamMessage) => {
        if (!msg.connId) return;
        setPendingPublisherLoad({
            connectionId: msg.connId,
            topic: msg.topic,
            payload: msg.payload,
            qos: msg.qos,
            retain: msg.retain,
        });
        setActiveConnection(msg.connId);
        setView('connections');
        toast.info(`Switched to ${msg.connName || msg.connId} connection and loaded message into publisher`);
    }, [setPendingPublisherLoad, setActiveConnection, setView]);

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
        <section className="flex-1 flex flex-col bg-background overflow-hidden">
            {/* Header */}
            <header className="h-12 border-b border-border bg-card/60 px-4 flex items-center justify-between shrink-0 select-none">
                <div className="flex items-center gap-3 min-w-0">
                    <Radio className="w-4 h-4 text-primary shrink-0" />
                    <div className="flex items-center gap-2">
                        <h1 className="text-xs font-semibold text-foreground tracking-tight">Global Multi-Broker Stream</h1>
                        <Badge variant="outline" className="font-mono tabular-nums text-[10px] h-5 px-2 font-medium bg-muted/20 border-border text-muted-foreground">
                            {connections.length} {connections.length === 1 ? 'Broker' : 'Brokers'} Configured
                        </Badge>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button 
                        size="sm"
                        variant="outline"
                        onClick={handleToggleGlobalPause}
                        className={cn(
                            "h-7 px-2.5 text-xs gap-1.5 font-medium border-border",
                            globalPaused ? "text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20" : "hover:bg-accent"
                        )}
                    >
                        {globalPaused ? (
                            <>
                                <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                <span>Resume All</span>
                            </>
                        ) : (
                            <>
                                <Pause className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                                <span>Pause Global</span>
                            </>
                        )}
                    </Button>
                </div>
            </header>

            {/* Filter Bar / Toolbar */}
            <div className="h-10 px-3 flex items-center justify-between border-b border-border bg-card/40 shrink-0 gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="relative flex-1 max-w-md flex items-center">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
                        <input 
                            className="h-7 w-full rounded-md border border-input bg-background/50 pl-8 pr-16 text-xs font-mono placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:bg-background transition-colors" 
                            placeholder="Filter (e.g. topic: qos: dir: broker:)..." 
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
                                <span className="text-primary font-bold">broker:</span>
                                <span className="text-muted-foreground">e.g. broker:local</span>
                            </div>
                            <div className="text-[9px] text-muted-foreground pt-1 border-t border-border/50">
                                Plain text searches brokers, topics & payloads.
                            </div>
                        </TooltipContent>
                    </Tooltip>

                    {parsedFilter.tokens.filter(t => t.type !== 'text').length > 0 && (
                        <div className="flex items-center gap-1 shrink-0 overflow-x-auto py-0.5 max-w-[280px]">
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
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <Button 
                        variant="outline"
                        size="sm"
                        onClick={handleClearAll}
                        className="h-7 px-2.5 text-xs gap-1.5 font-medium border-border hover:bg-accent hover:text-destructive"
                        title="Clear all messages"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear All</span>
                    </Button>
                </div>
            </div>

            {/* Message List (Virtualized High-Density Log View) */}
            <div className="flex-1 bg-background overflow-hidden">
                <VirtualizedMessageList
                    messages={allMessages}
                    selectedId={selectedMessageId}
                    onSelect={handleSelectMessage}
                    emptyState={emptyState}
                    streamKey={`global|${searchFilter}`}
                    showBrokerBadge
                    connections={connections}
                    onCopyTopic={handleCopyTopic}
                    onCopyPayload={handleCopyPayload}
                    onLoadIntoPublisher={handleLoadIntoPublisher}
                    virtuosoRef={virtuosoRef}
                />
            </div>
        </section>
    );
};

export default GlobalStream;
