import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import { Message } from '../store/useMqttStore';
import { mqtt } from '../../wailsjs/go/models';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
} from '@/components/ui/context-menu';
import {
    ArrowDown,
    Copy,
    ExternalLink,
    FileText,
    Radio,
    Send,
    WifiOff,
    AlertCircle,
    SearchX,
    RotateCw,
    Plug,
} from 'lucide-react';

export type StreamMessage = Message & {
    connName?: string;
    connId?: string;
};

export interface EmptyStateConfig {
    type: 'disconnected' | 'error' | 'filtered-empty' | 'listening';
    error?: string;
    onRetry?: () => void;
    onClearFilters?: () => void;
    onConnect?: () => void;
}

export interface VirtualizedMessageListProps {
    messages: StreamMessage[];
    selectedId: string | null;
    onSelect: (msg: StreamMessage) => void;
    emptyState: EmptyStateConfig;
    streamKey?: string;
    showBrokerBadge?: boolean;
    connections?: mqtt.ConnectionConfig[];
    onCopyTopic?: (msg: StreamMessage) => void;
    onCopyPayload?: (msg: StreamMessage) => void;
    onLoadIntoPublisher?: (msg: StreamMessage) => void;
    virtuosoRef?: React.RefObject<VirtuosoHandle>;
}

function formatTimestamp(msg: StreamMessage): string {
    const d = typeof msg.timestampMs === 'number' ? new Date(msg.timestampMs) : new Date(msg.timestamp);
    if (isNaN(d.getTime())) return msg.timestamp || '';
    const timeStr = d.toLocaleTimeString('en-GB', { hour12: false });
    const msStr = d.getMilliseconds().toString().padStart(3, '0');
    return `${timeStr}.${msStr}`;
}

function formatPayloadPreview(payload: string): string {
    if (!payload) return '';
    return payload.slice(0, 240).replace(/\s+/g, ' ');
}

const SegmentedTopic = React.memo(({ topic }: { topic: string }) => {
    if (!topic) {
        return <span className="font-mono text-xs text-muted-foreground italic">(empty)</span>;
    }
    const segments = topic.split('/');
    return (
        <span className="font-mono text-xs truncate inline-flex items-center max-w-[300px] shrink-0">
            {segments.map((seg, idx) => {
                const isLeaf = idx === segments.length - 1;
                return (
                    <React.Fragment key={idx}>
                        {idx > 0 && (
                            <span className="text-muted-foreground/40 font-bold mx-0.5 select-none">/</span>
                        )}
                        <span className={cn(isLeaf ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                            {seg}
                        </span>
                    </React.Fragment>
                );
            })}
        </span>
    );
});
SegmentedTopic.displayName = 'SegmentedTopic';

const DirectionPill = React.memo(({ direction }: { direction?: 'incoming' | 'outgoing' }) => {
    if (direction === 'outgoing') {
        return (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 select-none text-blue-700 dark:text-blue-400 bg-blue-500/10 border border-blue-500/25 leading-none">
                <span className="text-[8px] leading-none">▲</span>
                OUT
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold shrink-0 select-none text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 leading-none">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            IN
        </span>
    );
});
DirectionPill.displayName = 'DirectionPill';

interface MessageRowProps {
    msg: StreamMessage;
    isSelected: boolean;
    showBrokerBadge?: boolean;
    brokerName?: string;
    onSelect: (msg: StreamMessage) => void;
    onCopyTopic?: (msg: StreamMessage) => void;
    onCopyPayload?: (msg: StreamMessage) => void;
    onLoadIntoPublisher?: (msg: StreamMessage) => void;
}

const MessageRow = React.memo(({
    msg,
    isSelected,
    showBrokerBadge,
    brokerName,
    onSelect,
    onCopyTopic,
    onCopyPayload,
    onLoadIntoPublisher,
}: MessageRowProps) => {
    const preview = formatPayloadPreview(msg.payload);

    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>
                <div
                    role="row"
                    aria-selected={isSelected}
                    onClick={() => onSelect(msg)}
                    className={cn(
                        'group h-8 px-3 flex items-center gap-2 border-b border-border/40 hover:bg-muted/40 transition-colors cursor-pointer text-left select-none min-w-0',
                        isSelected && 'bg-primary/10 ring-1 ring-inset ring-primary/35'
                    )}
                >
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
                        {formatTimestamp(msg)}
                    </span>

                    <DirectionPill direction={msg.direction} />

                    {msg.qos !== undefined && (
                        <span className="inline-flex items-center px-1.5 h-4 rounded text-[10px] font-mono font-medium tabular-nums text-muted-foreground bg-muted/40 border border-border/60 shrink-0">
                            QoS {msg.qos}
                        </span>
                    )}

                    {msg.retain && (
                        <span className="inline-flex items-center px-1.5 h-4 rounded text-[10px] font-mono font-semibold text-amber-800 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 shrink-0">
                            R
                        </span>
                    )}

                    {showBrokerBadge && brokerName && (
                        <span className="inline-flex items-center px-1.5 h-4 rounded text-[10px] font-mono font-medium text-primary bg-primary/10 border border-primary/25 max-w-[120px] truncate shrink-0">
                            {brokerName}
                        </span>
                    )}

                    <SegmentedTopic topic={msg.topic} />

                    <span className="font-mono text-xs text-muted-foreground truncate flex-1 min-w-0 select-text">
                        {preview || <span className="italic text-muted-foreground">(empty payload)</span>}
                    </span>

                    <div
                        className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {onCopyTopic && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => onCopyTopic(msg)}
                                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                title="Copy Topic"
                                aria-label="Copy Topic"
                            >
                                <FileText className="w-3 h-3" />
                            </Button>
                        )}
                        {onCopyPayload && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => onCopyPayload(msg)}
                                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                title="Copy Payload"
                                aria-label="Copy Payload"
                            >
                                <Copy className="w-3 h-3" />
                            </Button>
                        )}
                        {onLoadIntoPublisher && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => onLoadIntoPublisher(msg)}
                                className="h-6 w-6 text-muted-foreground hover:text-primary"
                                title="Load into Publisher"
                                aria-label="Load into Publisher"
                            >
                                <Send className="w-3 h-3" />
                            </Button>
                        )}
                    </div>
                </div>
            </ContextMenuTrigger>

            <ContextMenuContent className="w-48">
                <ContextMenuItem onClick={() => onSelect(msg)}>
                    <ExternalLink className="w-3.5 h-3.5 text-primary" />
                    <span>Inspect Message</span>
                </ContextMenuItem>
                {(onCopyPayload || onCopyTopic) && <ContextMenuSeparator />}
                {onCopyPayload && (
                    <ContextMenuItem onClick={() => onCopyPayload(msg)}>
                        <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Copy Payload</span>
                    </ContextMenuItem>
                )}
                {onCopyTopic && (
                    <ContextMenuItem onClick={() => onCopyTopic(msg)}>
                        <FileText className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Copy Topic</span>
                    </ContextMenuItem>
                )}
                {onLoadIntoPublisher && (
                    <>
                        <ContextMenuSeparator />
                        <ContextMenuItem onClick={() => onLoadIntoPublisher(msg)}>
                            <Send className="w-3.5 h-3.5 text-primary" />
                            <span>Load into Publisher</span>
                        </ContextMenuItem>
                    </>
                )}
            </ContextMenuContent>
        </ContextMenu>
    );
});
MessageRow.displayName = 'MessageRow';

const EmptyStateView = React.memo(({ emptyState }: { emptyState: EmptyStateConfig }) => {
    if (emptyState.type === 'error') {
        return (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/10">
                <div className="w-11 h-11 bg-red-500/10 rounded-xl flex items-center justify-center text-red-700 dark:text-red-400 border border-red-500/25 mb-3">
                    <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-semibold text-foreground mb-1 tracking-tight">Connection Error</h3>
                <p className="text-[11px] font-mono text-red-700 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-md px-3 py-1.5 max-w-md break-words mb-3">
                    {emptyState.error || 'Unable to connect to MQTT broker.'}
                </p>
                {emptyState.onRetry && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={emptyState.onRetry}
                        className="h-7 px-3 text-xs gap-1.5"
                    >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                    </Button>
                )}
            </div>
        );
    }

    if (emptyState.type === 'disconnected') {
        return (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/10">
                <div className="w-11 h-11 bg-muted/30 rounded-xl flex items-center justify-center text-muted-foreground border border-border/60 mb-3">
                    <WifiOff className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-semibold text-foreground mb-1 tracking-tight">Broker Disconnected</h3>
                <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed mb-3">
                    Connect to a broker to stream incoming and outgoing MQTT messages in real-time.
                </p>
                {emptyState.onConnect && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={emptyState.onConnect}
                        className="h-7 px-3 text-xs gap-1.5"
                    >
                        <Plug className="w-3.5 h-3.5" />
                        <span>Connect</span>
                    </Button>
                )}
            </div>
        );
    }

    if (emptyState.type === 'filtered-empty') {
        return (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/10">
                <div className="w-11 h-11 bg-muted/30 rounded-xl flex items-center justify-center text-muted-foreground border border-border/60 mb-3">
                    <SearchX className="w-5 h-5" />
                </div>
                <h3 className="text-xs font-semibold text-foreground mb-1 tracking-tight">No Matching Messages</h3>
                <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed mb-3">
                    No messages match your active search query or topic filter.
                </p>
                {emptyState.onClearFilters && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={emptyState.onClearFilters}
                        className="h-7 px-3 text-xs"
                    >
                        Clear Filters
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-card/10">
            <div className="w-11 h-11 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 mb-3">
                <Radio className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-semibold text-foreground mb-1 tracking-tight">Listening for Messages</h3>
            <p className="text-[11px] text-muted-foreground max-w-xs leading-relaxed">
                Connected and ready. Incoming and outgoing MQTT messages will appear here in real-time.
            </p>
        </div>
    );
});
EmptyStateView.displayName = 'EmptyStateView';

const VirtualizedMessageList: React.FC<VirtualizedMessageListProps> = React.memo(({
    messages,
    selectedId,
    onSelect,
    emptyState,
    streamKey,
    showBrokerBadge = false,
    connections,
    onCopyTopic,
    onCopyPayload,
    onLoadIntoPublisher,
    virtuosoRef: externalVirtuosoRef,
}) => {
    const internalVirtuosoRef = useRef<VirtuosoHandle>(null);
    const listRef = externalVirtuosoRef ?? internalVirtuosoRef;

    const [isAtBottom, setIsAtBottom] = useState(true);
    const [unseenCount, setUnseenCount] = useState(0);
    const prevLengthRef = useRef(messages.length);
    const prevLastIdRef = useRef<string | null>(messages[messages.length - 1]?.id ?? null);
    const prevStreamKeyRef = useRef(streamKey);

    const connectionNameMap = useMemo(() => {
        if (!connections || connections.length === 0) return null;
        const map = new Map<string, string>();
        for (const conn of connections) {
            map.set(conn.id, conn.name || conn.id);
        }
        return map;
    }, [connections]);

    useEffect(() => {
        const len = messages.length;
        const lastId = len > 0 ? messages[len - 1].id : null;

        if (prevStreamKeyRef.current !== streamKey) {
            prevStreamKeyRef.current = streamKey;
            setIsAtBottom(true);
            setUnseenCount(0);
            prevLengthRef.current = len;
            prevLastIdRef.current = lastId;
            return;
        }

        if (len === 0) {
            setUnseenCount(0);
            setIsAtBottom(true);
        } else if (!isAtBottom) {
            if (len > prevLengthRef.current) {
                setUnseenCount((c) => c + (len - prevLengthRef.current));
            } else if (prevLastIdRef.current && lastId !== prevLastIdRef.current) {
                const prevIdx = messages.findIndex((m) => m.id === prevLastIdRef.current);
                const added = prevIdx >= 0 ? len - 1 - prevIdx : 1;
                if (added > 0) {
                    setUnseenCount((c) => c + added);
                }
            }
        }

        prevLengthRef.current = len;
        prevLastIdRef.current = lastId;
    }, [messages, isAtBottom, streamKey]);

    const handleAtBottomStateChange = useCallback((atBottom: boolean) => {
        setIsAtBottom(atBottom);
        if (atBottom) {
            setUnseenCount(0);
        }
    }, []);

    const handleJumpToLatest = useCallback(() => {
        if (messages.length === 0) return;
        listRef.current?.scrollToIndex({
            index: messages.length - 1,
            align: 'end',
            behavior: 'smooth',
        });
        setUnseenCount(0);
    }, [listRef, messages.length]);

    const computeItemKey = useCallback((index: number, item: StreamMessage) => item.id || String(index), []);

    const followOutput = useCallback((atBottom: boolean) => (atBottom ? 'smooth' : false), []);

    const renderItem = useCallback((_: number, msg: StreamMessage) => {
        const brokerName = msg.connName || (msg.connId && connectionNameMap?.get(msg.connId)) || msg.connId;
        return (
            <MessageRow
                msg={msg}
                isSelected={selectedId === msg.id}
                showBrokerBadge={showBrokerBadge}
                brokerName={brokerName}
                onSelect={onSelect}
                onCopyTopic={onCopyTopic}
                onCopyPayload={onCopyPayload}
                onLoadIntoPublisher={onLoadIntoPublisher}
            />
        );
    }, [selectedId, showBrokerBadge, connectionNameMap, onSelect, onCopyTopic, onCopyPayload, onLoadIntoPublisher]);

    if (messages.length === 0) {
        return <EmptyStateView emptyState={emptyState} />;
    }

    return (
        <div className="relative h-full w-full">
            <Virtuoso
                ref={listRef}
                data={messages}
                computeItemKey={computeItemKey}
                overscan={200}
                followOutput={followOutput}
                atBottomStateChange={handleAtBottomStateChange}
                initialTopMostItemIndex={messages.length - 1}
                className="h-full"
                itemContent={renderItem}
            />

            {!isAtBottom && unseenCount > 0 && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20">
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleJumpToLatest}
                        className="h-7 px-3 rounded-full shadow-md border border-primary/30 bg-primary text-primary-foreground hover:bg-primary/90 text-[11px] font-mono font-medium tabular-nums gap-1.5"
                    >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Jump to Latest ({unseenCount} new)</span>
                    </Button>
                </div>
            )}
        </div>
    );
});
VirtualizedMessageList.displayName = 'VirtualizedMessageList';

export default VirtualizedMessageList;
