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
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { parseFilterQuery, matchesFilter, removeTokenFromQuery } from '@/lib/filterQuery';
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

const GlobalStream = () => {
    const { 
        messages, connections, clearMessages, globalPaused, toggleGlobalPause, 
        setActiveConnection, setView, searchFilter, setSearchFilter,
        setPendingPublisherLoad
    } = useMqttStore();
    const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
    const [inspectingMsg, setInspectingMsg] = useState<any | null>(null);
    const [formattedMsgs, setFormattedMsgs] = useState<Record<string, string>>({});
    const virtuosoRef = useRef<any>(null);

    // Prune formattedMsgs cache: drop entries whose ids are no longer in any
    // connection's message list so the record cannot grow unboundedly.
    useEffect(() => {
        const activeIds = new Set(Object.values(messages).flatMap((msgs) => msgs.map((m) => m.id)));
        setFormattedMsgs((prev) => {
            const keys = Object.keys(prev);
            if (keys.every((k) => activeIds.has(k))) return prev;
            const next: Record<string, string> = {};
            for (const k of keys) {
                if (activeIds.has(k)) next[k] = prev[k];
            }
            return next;
        });
    }, [messages]);

    const parsedFilter = useMemo(() => parseFilterQuery(searchFilter), [searchFilter]);

    const allMessages = useMemo(() => {
        const flattened = Object.entries(messages).flatMap(([connId, msgs]) => {
            const conn = connections.find(c => c.id === connId);
            return msgs.map(m => ({ ...m, connName: conn?.name || connId, connId }));
        });
        
        const sorted = flattened.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        
        if (parsedFilter.isEmpty) return sorted;
        return sorted.filter(m => matchesFilter(m, parsedFilter));
    }, [messages, connections, parsedFilter]);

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
                        <Badge variant="outline" className="font-mono text-[10px] h-5 px-2 font-medium bg-muted/20 border-border text-muted-foreground">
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
                            globalPaused ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20" : "hover:bg-accent"
                        )}
                    >
                        {globalPaused ? (
                            <>
                                <Play className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Resume All</span>
                            </>
                        ) : (
                            <>
                                <Pause className="w-3.5 h-3.5 text-amber-400" />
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
                {allMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/10">
                        <div className="w-12 h-12 bg-muted/20 rounded-xl flex items-center justify-center text-muted-foreground border border-border/50 mb-3">
                            <Radio className="w-6 h-6" />
                        </div>
                        <h3 className="text-xs font-semibold text-foreground mb-1 tracking-tight">No Global Activity Yet</h3>
                        <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed">
                            Messages across all connected brokers will appear here in chronological order.
                        </p>
                    </div>
                ) : (
                    <Virtuoso
                        ref={virtuosoRef}
                        data={allMessages}
                        followOutput="smooth"
                        initialTopMostItemIndex={allMessages.length > 0 ? allMessages.length - 1 : 0}
                        className="h-full"
                        itemContent={(index, msg: any) => {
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
                                if (!msg.connId) return;
                                // Hand topic/payload off to the PublisherDrawer via the
                                // store instead of dropping them.
                                setPendingPublisherLoad({ connectionId: msg.connId, topic: msg.topic, payload: currentPayload, qos: msg.qos, retain: msg.retain });
                                setActiveConnection(msg.connId);
                                setView('connections');
                                toast.info(`Switched to ${msg.connName} connection and loaded message into publisher`);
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
                                            {/* Header Row: Broker Badge, Direction, Topic, QoS/Retain, Timestamp */}
                                            <div className="flex items-center gap-2 mb-1 min-w-0">
                                                <Badge variant="outline" className="text-[10px] font-mono font-medium h-4 px-1.5 py-0 text-primary border-primary/30 bg-primary/10 max-w-[130px] truncate shrink-0">
                                                    {msg.connName}
                                                </Badge>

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
                                                        <Send className="w-3 h-3 text-muted-foreground" /> Go to Broker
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
                                            <span>Switch to Broker</span>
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

            {/* Message Detail Sheet */}
            <MessageDetailSheet
                open={!!inspectingMsg}
                onOpenChange={(open) => !open && setInspectingMsg(null)}
                message={inspectingMsg}
                originBroker={inspectingMsg?.connName}
                onLoadIntoPublisher={(topic, payload) => {
                    if (inspectingMsg?.connId) {
                        setPendingPublisherLoad({
                            connectionId: inspectingMsg.connId,
                            topic,
                            payload,
                            qos: inspectingMsg.qos ?? 0,
                            retain: inspectingMsg.retain ?? false,
                        });
                        setActiveConnection(inspectingMsg.connId);
                        setView('connections');
                        toast.info(`Switched to ${inspectingMsg.connName || 'broker'} connection and loaded message into publisher`);
                    }
                }}
            />
        </section>
    );
};

export default GlobalStream;
