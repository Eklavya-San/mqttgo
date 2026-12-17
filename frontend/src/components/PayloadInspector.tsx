import React, { useState, useMemo, useCallback } from 'react';
import { useMqttStore, Message } from '@/store/useMqttStore';
import { parseFilterQuery, matchesFilter } from '@/lib/filterQuery';
import { JsonTreeViewer } from './JsonTreeViewer';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { DecodePayload } from '../../wailsjs/go/main/App';
import {
    X,
    Copy,
    Check,
    Send,
    Pin,
    PinOff,
    Code,
    FolderTree,
    Binary,
    FileText,
    GitCompare,
    WrapText,
    ArrowUpRight,
    ArrowDownLeft,
    ChevronUp,
    ChevronDown,
    Info,
    Tag,
    Clock,
} from 'lucide-react';

interface StreamItem extends Message {
    connId?: string;
    connName?: string;
}

interface HexRow {
    offset: string;
    hexLeft: string;
    hexRight: string;
    ascii: string;
}

type DiffKind = 'equal' | 'add' | 'remove';

interface DiffLine {
    kind: DiffKind;
    oldLine: number | null;
    newLine: number | null;
    text: string;
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestampFull(isoString: string): string {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString || '';
    const timeStr = d.toLocaleTimeString('en-GB', { hour12: false });
    const msStr = d.getMilliseconds().toString().padStart(3, '0');
    return `${timeStr}.${msStr}`;
}

function extractUserProperties(properties: any): Array<{ key: string; value: string }> {
    if (!properties) return [];
    if (Array.isArray(properties.User)) {
        return properties.User.map((u: any) => ({
            key: u.Key ?? u.key ?? '',
            value: u.Value ?? u.value ?? '',
        })).filter((u: any) => u.key !== '');
    }
    if (Array.isArray(properties.userProperties)) {
        return properties.userProperties.map((u: any) => ({
            key: u.key ?? u.Key ?? '',
            value: u.value ?? u.Value ?? '',
        })).filter((u: any) => u.key !== '');
    }
    if (typeof properties.User === 'object' && properties.User !== null) {
        return Object.entries(properties.User).map(([k, v]) => ({
            key: k,
            value: String(v),
        }));
    }
    return [];
}

function highlightJsonLine(line: string, lineIndex: number): React.ReactNode {
    const tokenRegex = /("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|(\b(?:true|false)\b)|(\bnull\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\],:])|([^"'{}[\]:,0-9a-zA-Z]+)|([a-zA-Z_][a-zA-Z0-9_]*)/g;
    const elements: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = tokenRegex.exec(line)) !== null) {
        const [
            fullMatch,
            keyMatch,
            stringMatch,
            boolMatch,
            nullMatch,
            numberMatch,
            punctMatch,
            whitespaceMatch,
            identifierMatch,
        ] = match;

        if (match.index > lastIndex) {
            elements.push(line.substring(lastIndex, match.index));
        }
        lastIndex = tokenRegex.lastIndex;

        if (keyMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-foreground font-semibold">
                    {keyMatch}
                </span>
            );
        } else if (stringMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-emerald-700 dark:text-emerald-400">
                    {stringMatch}
                </span>
            );
        } else if (boolMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-blue-700 dark:text-blue-400 font-semibold">
                    {boolMatch}
                </span>
            );
        } else if (nullMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-purple-700 dark:text-purple-400 italic">
                    {nullMatch}
                </span>
            );
        } else if (numberMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-amber-700 dark:text-amber-400 font-medium">
                    {numberMatch}
                </span>
            );
        } else if (punctMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-muted-foreground">
                    {punctMatch}
                </span>
            );
        } else if (whitespaceMatch) {
            elements.push(whitespaceMatch);
        } else if (identifierMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-foreground">
                    {identifierMatch}
                </span>
            );
        } else {
            elements.push(fullMatch);
        }
    }

    if (lastIndex < line.length) {
        elements.push(line.substring(lastIndex));
    }

    return elements.length > 0 ? elements : line;
}

function buildHexRows(bytes: Uint8Array): HexRow[] {
    const rows: HexRow[] = [];
    for (let offset = 0; offset < bytes.length; offset += 16) {
        const slice = bytes.slice(offset, offset + 16);
        const left: string[] = [];
        const right: string[] = [];
        let ascii = '';

        for (let i = 0; i < 16; i++) {
            if (i < slice.length) {
                const b = slice[i];
                const hex = b.toString(16).padStart(2, '0');
                if (i < 8) left.push(hex);
                else right.push(hex);
                ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
            } else {
                if (i < 8) left.push('  ');
                else right.push('  ');
                ascii += ' ';
            }
        }

        rows.push({
            offset: offset.toString(16).padStart(8, '0'),
            hexLeft: left.join(' '),
            hexRight: right.join(' '),
            ascii,
        });
    }
    return rows;
}

function formatForDiff(payload: string): string {
    if (!payload) return '';
    try {
        return JSON.stringify(JSON.parse(payload), null, 2);
    } catch {
        return payload;
    }
}

function computeLineDiff(oldText: string, newText: string): DiffLine[] {
    const a = oldText.split('\n');
    const b = newText.split('\n');
    const m = a.length;
    const n = b.length;

    // Guard against quadratic blowup on huge payloads
    if (m * n > 250000) {
        const result: DiffLine[] = [];
        const maxLen = Math.max(m, n);
        for (let i = 0; i < maxLen; i++) {
            if (i < m && i < n && a[i] === b[i]) {
                result.push({ kind: 'equal', oldLine: i + 1, newLine: i + 1, text: a[i] });
            } else {
                if (i < m) result.push({ kind: 'remove', oldLine: i + 1, newLine: null, text: a[i] });
                if (i < n) result.push({ kind: 'add', oldLine: null, newLine: i + 1, text: b[i] });
            }
        }
        return result;
    }

    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
            if (a[i] === b[j]) {
                dp[i][j] = dp[i + 1][j + 1] + 1;
            } else {
                dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
    }

    const result: DiffLine[] = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
        if (a[i] === b[j]) {
            result.push({ kind: 'equal', oldLine: i + 1, newLine: j + 1, text: a[i] });
            i++;
            j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            result.push({ kind: 'remove', oldLine: i + 1, newLine: null, text: a[i] });
            i++;
        } else {
            result.push({ kind: 'add', oldLine: null, newLine: j + 1, text: b[j] });
            j++;
        }
    }
    while (i < m) {
        result.push({ kind: 'remove', oldLine: i + 1, newLine: null, text: a[i] });
        i++;
    }
    while (j < n) {
        result.push({ kind: 'add', oldLine: null, newLine: j + 1, text: b[j] });
        j++;
    }

    return result;
}

export const PayloadInspector: React.FC = () => {
    const selectedMessageId = useMqttStore(s => s.selectedMessageId);
    const setSelectedMessageId = useMqttStore(s => s.setSelectedMessageId);
    const setInspectorOpen = useMqttStore(s => s.setInspectorOpen);
    const messages = useMqttStore(s => s.messages);
    const replayMessages = useMqttStore(s => s.replayMessages);
    const isReplaying = useMqttStore(s => s.isReplaying);
    const activeConnectionId = useMqttStore(s => s.activeConnectionId);
    const currentView = useMqttStore(s => s.currentView);
    const connections = useMqttStore(s => s.connections);
    const selectedTopicFilter = useMqttStore(s => s.selectedTopicFilter);
    const searchFilter = useMqttStore(s => s.searchFilter);
    const setPendingPublisherLoad = useMqttStore(s => s.setPendingPublisherLoad);
    const setPublisherOpen = useMqttStore(s => s.setPublisherOpen);
    const setActiveConnection = useMqttStore(s => s.setActiveConnection);
    const setView = useMqttStore(s => s.setView);

    const [activeTab, setActiveTab] = useState<'pretty' | 'tree' | 'hex' | 'raw' | 'diff'>('pretty');
    const [rawWrapLines, setRawWrapLines] = useState(true);
    const [copiedTopic, setCopiedTopic] = useState(false);
    const [copiedPayload, setCopiedPayload] = useState(false);
    const [pinnedBaseline, setPinnedBaseline] = useState<StreamItem | null>(null);
    const [codecFormat, setCodecFormat] = useState<'auto' | 'cbor' | 'msgpack'>('auto');
    const [gunzipEnabled, setGunzipEnabled] = useState(false);
    const [decodedText, setDecodedText] = useState<string | null>(null);

    const handleDecodeCodec = async (rawPayload: string, fmt: 'auto' | 'cbor' | 'msgpack', gz: boolean) => {
        if (fmt === 'auto' && !gz) {
            setDecodedText(null);
            return;
        }
        try {
            const b64 = btoa(unescape(encodeURIComponent(rawPayload)));
            const out = await DecodePayload(b64, fmt === 'auto' ? 'plaintext' : fmt, gz);
            setDecodedText(out);
        } catch (err: any) {
            toast.error(`Decode failed: ${err?.message || err}`);
        }
    };

    const parsedFilter = useMemo(() => parseFilterQuery(searchFilter), [searchFilter]);

    const rawStreamMessages = useMemo<StreamItem[]>(() => {
        if (currentView === 'global') {
            const flattened = Object.entries(messages).flatMap(([connId, msgs]) => {
                const conn = connections.find(c => c.id === connId);
                return msgs.map(m => ({ ...m, connId, connName: conn?.name || connId }));
            });
            return flattened.sort((a, b) => {
                const ta = typeof a.timestampMs === 'number' ? a.timestampMs : new Date(a.timestamp).getTime();
                const tb = typeof b.timestampMs === 'number' ? b.timestampMs : new Date(b.timestamp).getTime();
                return ta - tb;
            });
        }

        if (!activeConnectionId) return [];
        const list = isReplaying[activeConnectionId]
            ? (replayMessages[activeConnectionId] || [])
            : (messages[activeConnectionId] || []);
        const conn = connections.find(c => c.id === activeConnectionId);
        return list.map(m => ({ ...m, connId: activeConnectionId, connName: conn?.name || activeConnectionId }));
    }, [currentView, messages, replayMessages, isReplaying, activeConnectionId, connections]);

    const activeStream = useMemo<StreamItem[]>(() => {
        let result = rawStreamMessages;
        if (currentView !== 'global' && selectedTopicFilter) {
            result = result.filter(m =>
                m.topic === selectedTopicFilter ||
                m.topic.startsWith(selectedTopicFilter + '/')
            );
        }
        if (!parsedFilter.isEmpty) {
            result = result.filter(m => matchesFilter(m, parsedFilter));
        }
        return result;
    }, [rawStreamMessages, currentView, selectedTopicFilter, parsedFilter]);

    const currentIndex = useMemo(() => {
        if (!selectedMessageId) return -1;
        return activeStream.findIndex(m => m.id === selectedMessageId);
    }, [activeStream, selectedMessageId]);

    const message = useMemo<StreamItem | null>(() => {
        if (!selectedMessageId) return null;
        if (currentIndex >= 0) return activeStream[currentIndex];
        return rawStreamMessages.find(m => m.id === selectedMessageId) || null;
    }, [selectedMessageId, currentIndex, activeStream, rawStreamMessages]);

    const payloadBytes = useMemo(() => {
        if (!message) return new Uint8Array(0);
        return new TextEncoder().encode(message.payload || '');
    }, [message?.payload]);

    const byteCount = message?.payloadBytes ?? payloadBytes.length;

    const { isValidJson, prettyJson, parsedObject } = useMemo(() => {
        if (!message || !message.payload) {
            return { isValidJson: false, prettyJson: '', parsedObject: null };
        }
        try {
            const parsed = JSON.parse(message.payload);
            return {
                isValidJson: true,
                prettyJson: JSON.stringify(parsed, null, 2),
                parsedObject: parsed,
            };
        } catch {
            return {
                isValidJson: false,
                prettyJson: message.payload,
                parsedObject: null,
            };
        }
    }, [message?.payload]);

    const highlightedPrettyLines = useMemo(() => {
        const lines = prettyJson.split('\n');
        return lines.map((line, idx) => (isValidJson ? highlightJsonLine(line, idx) : line));
    }, [prettyJson, isValidJson]);

    const hexRows = useMemo(() => {
        if (activeTab !== 'hex' || !message) return [];
        return buildHexRows(payloadBytes);
    }, [activeTab, message, payloadBytes]);

    const userProperties = useMemo(() => extractUserProperties(message?.properties), [message?.properties]);

    const diffTarget = useMemo<{ baseline: StreamItem | null; source: 'pinned' | 'previous' | 'none' }>(() => {
        if (!message) return { baseline: null, source: 'none' };
        if (pinnedBaseline) {
            return { baseline: pinnedBaseline, source: 'pinned' };
        }
        const idx = currentIndex >= 0 ? currentIndex : rawStreamMessages.findIndex(m => m.id === message.id);
        const list = currentIndex >= 0 ? activeStream : rawStreamMessages;
        for (let i = idx - 1; i >= 0; i--) {
            if (list[i].topic === message.topic) {
                return { baseline: list[i], source: 'previous' };
            }
        }
        return { baseline: null, source: 'none' };
    }, [message, pinnedBaseline, currentIndex, activeStream, rawStreamMessages]);

    const diffLines = useMemo(() => {
        if (activeTab !== 'diff' || !message || !diffTarget.baseline) return [];
        return computeLineDiff(
            formatForDiff(diffTarget.baseline.payload),
            formatForDiff(message.payload)
        );
    }, [activeTab, message, diffTarget]);

    const diffStats = useMemo(() => {
        let added = 0;
        let removed = 0;
        for (const d of diffLines) {
            if (d.kind === 'add') added++;
            else if (d.kind === 'remove') removed++;
        }
        return { added, removed };
    }, [diffLines]);

    const stepMessage = useCallback((delta: -1 | 1) => {
        if (activeStream.length === 0) return;
        const idx = activeStream.findIndex(m => m.id === selectedMessageId);
        let nextIdx: number;
        if (idx === -1) {
            nextIdx = delta > 0 ? 0 : activeStream.length - 1;
        } else {
            nextIdx = (idx + delta + activeStream.length) % activeStream.length;
        }
        setSelectedMessageId(activeStream[nextIdx].id);
    }, [activeStream, selectedMessageId, setSelectedMessageId]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            stepMessage(1);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            stepMessage(-1);
        }
    }, [stepMessage]);

    const handleCopyTopic = () => {
        if (!message) return;
        navigator.clipboard.writeText(message.topic);
        setCopiedTopic(true);
        toast.success('Topic copied to clipboard');
        setTimeout(() => setCopiedTopic(false), 1500);
    };

    const handleCopyPayload = () => {
        if (!message) return;
        navigator.clipboard.writeText(message.payload);
        setCopiedPayload(true);
        toast.success('Payload copied to clipboard');
        setTimeout(() => setCopiedPayload(false), 1500);
    };

    const handleCopyPretty = () => {
        if (!prettyJson) return;
        navigator.clipboard.writeText(prettyJson);
        toast.success('Formatted JSON copied to clipboard');
    };

    const handleTogglePinBaseline = () => {
        if (!message) return;
        if (pinnedBaseline?.id === message.id) {
            setPinnedBaseline(null);
            toast.info('Diff baseline unpinned');
        } else {
            setPinnedBaseline(message);
            toast.success('Pinned message as Diff baseline');
        }
    };

    const handleLoadIntoPublisher = () => {
        if (!message) return;
        const targetConnId = message.connId || activeConnectionId;
        if (!targetConnId) return;
        setPendingPublisherLoad({
            connectionId: targetConnId,
            topic: message.topic,
            payload: message.payload,
            qos: message.qos ?? 0,
            retain: message.retain ?? false,
        });
        if (currentView === 'global') {
            setActiveConnection(targetConnId);
            setView('connections');
        }
        setPublisherOpen(true);
        toast.info('Loaded message into publisher');
    };

    if (!message) {
        return (
            <aside
                tabIndex={-1}
                onKeyDown={handleKeyDown}
                className="h-full w-full flex flex-col bg-background text-foreground border-l border-border outline-none"
                aria-label="Payload Inspector"
            >
                <div className="h-11 px-3 border-b border-border bg-card/60 flex items-center justify-between shrink-0">
                    <span className="text-xs font-semibold text-foreground tracking-tight">Payload Inspector</span>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setInspectorOpen(false)}
                        className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Close inspector"
                    >
                        <X className="w-3.5 h-3.5" />
                    </Button>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
                    <Code className="w-7 h-7 text-muted-foreground/50" />
                    <p className="text-xs font-medium text-foreground">No message selected</p>
                    <p className="text-[11px] text-muted-foreground max-w-[220px] leading-relaxed">
                        Select a message row from the stream or press ↑ / ↓ to inspect its payload, hex bytes, and diff.
                    </p>
                </div>
            </aside>
        );
    }

    const isOutgoing = message.direction === 'outgoing';
    const isPinned = pinnedBaseline?.id === message.id;
    const topicSegments = message.topic.split('/');

    return (
        <aside
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            className="h-full w-full flex flex-col bg-background text-foreground border-l border-border outline-none overflow-hidden select-text"
            aria-label="Payload Inspector"
        >
            {/* Header */}
            <header className="px-3 py-2.5 border-b border-border bg-card/60 flex flex-col gap-2 shrink-0 select-none">
                {/* Top row: Direction, QoS, Retained, Byte Size + Actions */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        {isOutgoing ? (
                            <Badge
                                variant="outline"
                                className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30 gap-1 font-mono text-[10px] h-5 px-1.5 font-semibold"
                            >
                                <ArrowUpRight className="w-3 h-3" />
                                OUT
                            </Badge>
                        ) : (
                            <Badge
                                variant="outline"
                                className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 gap-1 font-mono text-[10px] h-5 px-1.5 font-semibold"
                            >
                                <ArrowDownLeft className="w-3 h-3" />
                                IN
                            </Badge>
                        )}

                        <Badge
                            variant="outline"
                            className="font-mono tabular-nums text-[10px] h-5 px-1.5 text-foreground border-border bg-muted/40"
                        >
                            QoS {message.qos ?? 0}
                        </Badge>

                        {message.retain && (
                            <Badge
                                variant="outline"
                                className="font-mono text-[10px] h-5 px-1.5 text-amber-800 dark:text-amber-400 border-amber-500/30 bg-amber-500/10"
                            >
                                Retained
                            </Badge>
                        )}

                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground px-1">
                            {formatBytes(byteCount)}
                        </span>

                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatTimestampFull(message.timestamp)}
                        </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => stepMessage(-1)}
                                    disabled={activeStream.length === 0}
                                    className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer"
                                    aria-label="Previous message"
                                >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="text-xs">Previous message (↑)</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => stepMessage(1)}
                                    disabled={activeStream.length === 0}
                                    className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer"
                                    aria-label="Next message"
                                >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="text-xs">Next message (↓)</TooltipContent>
                        </Tooltip>

                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setInspectorOpen(false)}
                            className="h-6 w-6 text-muted-foreground hover:text-foreground cursor-pointer"
                            aria-label="Close inspector"
                        >
                            <X className="w-3.5 h-3.5" />
                        </Button>
                    </div>
                </div>

                {/* Topic Breadcrumb */}
                <div className="flex items-center justify-between gap-2 bg-background/80 px-2 py-1.5 rounded-md border border-input">
                    <div className="flex items-center flex-wrap gap-0.5 min-w-0 flex-1 font-mono text-xs select-text" title={message.topic}>
                        {topicSegments.map((seg, i) => (
                            <React.Fragment key={i}>
                                {i > 0 && <span className="text-muted-foreground/60 select-none">/</span>}
                                <span
                                    className={cn(
                                        'truncate max-w-[160px]',
                                        i === topicSegments.length - 1
                                            ? 'font-semibold text-foreground'
                                            : 'text-muted-foreground'
                                    )}
                                >
                                    {seg}
                                </span>
                            </React.Fragment>
                        ))}
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleCopyTopic}
                        className="h-5 w-5 text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                        title="Copy topic"
                        aria-label="Copy topic"
                    >
                        {copiedTopic ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </Button>
                </div>

                {/* Action Bar: Pin Baseline & Load in Publisher */}
                <div className="flex items-center justify-between gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleTogglePinBaseline}
                        className={cn(
                            'h-6 px-2 text-[11px] gap-1.5 font-medium border-border cursor-pointer',
                            isPinned && 'bg-primary/10 text-primary border-primary/40'
                        )}
                    >
                        {isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                        <span>{isPinned ? 'Unpin Baseline' : 'Pin as Diff Baseline'}</span>
                    </Button>

                    <Button
                        size="sm"
                        onClick={handleLoadIntoPublisher}
                        className="h-6 px-2.5 text-[11px] gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-medium cursor-pointer"
                    >
                        <Send className="w-3 h-3" />
                        <span>Load in Publisher</span>
                    </Button>
                </div>
            </header>

            {/* MQTT v5 Extended Properties (if present) */}
            {(userProperties.length > 0 || message.properties?.ResponseTopic || message.properties?.MessageExpiry !== undefined) && (
                <div className="px-3 py-1.5 border-b border-border bg-muted/20 text-[11px] font-mono shrink-0">
                    <div className="flex items-center gap-1.5 mb-1 text-muted-foreground font-semibold text-[10px] uppercase tracking-wider select-none">
                        <Tag className="w-3 h-3 text-primary" />
                        <span>MQTT v5 Properties</span>
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {message.properties?.ResponseTopic && (
                            <span className="px-1.5 py-0.5 rounded bg-card border border-border text-foreground">
                                <span className="text-muted-foreground">Response: </span>
                                {message.properties.ResponseTopic}
                            </span>
                        )}
                        {message.properties?.MessageExpiry !== undefined && (
                            <span className="px-1.5 py-0.5 rounded bg-card border border-border text-foreground tabular-nums">
                                <span className="text-muted-foreground">Expiry: </span>
                                {message.properties.MessageExpiry}s
                            </span>
                        )}
                        {userProperties.map((prop, idx) => (
                            <span key={idx} className="px-1.5 py-0.5 rounded bg-card border border-border text-foreground">
                                <span className="text-primary font-medium">{prop.key}: </span>
                                {prop.value}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="flex-1 flex flex-col overflow-hidden">
                <div className="px-3 py-2 border-b border-border bg-card/30 flex items-center justify-between gap-2 shrink-0 select-none">
                    <TabsList className="h-7 bg-muted/50 p-0.5 border border-border">
                        <TabsTrigger value="pretty" className="h-6 text-[11px] px-2 gap-1 data-[state=active]:bg-background">
                            <Code className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                            <span>Pretty</span>
                        </TabsTrigger>
                        <TabsTrigger value="tree" className="h-6 text-[11px] px-2 gap-1 data-[state=active]:bg-background">
                            <FolderTree className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>Tree</span>
                        </TabsTrigger>
                        <TabsTrigger value="hex" className="h-6 text-[11px] px-2 gap-1 data-[state=active]:bg-background">
                            <Binary className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                            <span>Hex</span>
                        </TabsTrigger>
                        <TabsTrigger value="raw" className="h-6 text-[11px] px-2 gap-1 data-[state=active]:bg-background">
                            <FileText className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Raw</span>
                        </TabsTrigger>
                        <TabsTrigger value="diff" className="h-6 text-[11px] px-2 gap-1 data-[state=active]:bg-background">
                            <GitCompare className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                            <span>Diff</span>
                        </TabsTrigger>
                    </TabsList>

                    <div className="flex items-center gap-1">
                        {message && (
                            <>
                                <select
                                    aria-label="Codec format"
                                    value={codecFormat}
                                    onChange={(e) => {
                                        const nextFmt = e.target.value as 'auto' | 'cbor' | 'msgpack';
                                        setCodecFormat(nextFmt);
                                        handleDecodeCodec(message.payload, nextFmt, gunzipEnabled);
                                    }}
                                    className="h-6 text-[10px] font-mono bg-background border border-border rounded px-1"
                                >
                                    <option value="auto">Auto</option>
                                    <option value="cbor">CBOR</option>
                                    <option value="msgpack">MsgPack</option>
                                </select>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        const nextGz = !gunzipEnabled;
                                        setGunzipEnabled(nextGz);
                                        handleDecodeCodec(message.payload, codecFormat, nextGz);
                                    }}
                                    className={cn(
                                        'h-6 px-2 text-[10px] font-mono border-border cursor-pointer',
                                        gunzipEnabled && 'bg-primary/10 text-primary border-primary/30'
                                    )}
                                    title="Toggle Gzip decompression"
                                >
                                    Gzip
                                </Button>
                            </>
                        )}
                        {activeTab === 'raw' && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setRawWrapLines(w => !w)}
                                className={cn(
                                    'h-6 px-2 text-[10px] font-mono gap-1 border-border cursor-pointer',
                                    rawWrapLines && 'bg-primary/10 text-primary border-primary/30'
                                )}
                                title="Toggle line wrapping"
                            >
                                <WrapText className="w-3 h-3" />
                                <span>{rawWrapLines ? 'Wrap' : 'No Wrap'}</span>
                            </Button>
                        )}
                        {activeTab === 'pretty' && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleCopyPretty}
                                className="h-6 px-2 text-[10px] font-mono gap-1 border-border hover:bg-accent cursor-pointer"
                                title="Copy formatted JSON"
                            >
                                <Copy className="w-3 h-3 text-muted-foreground" />
                                <span>Copy</span>
                            </Button>
                        )}
                        {activeTab === 'raw' && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleCopyPayload}
                                className="h-6 px-2 text-[10px] font-mono gap-1 border-border hover:bg-accent cursor-pointer"
                                title="Copy raw payload"
                            >
                                {copiedPayload ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3 text-muted-foreground" />}
                                <span>Copy</span>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Pretty Tab */}
                <TabsContent value="pretty" className="flex-1 flex flex-col m-0 p-2.5 overflow-hidden data-[state=inactive]:hidden">
                    {decodedText !== null && (
                        <div className="mb-2 p-2 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-mono whitespace-pre-wrap break-all max-h-40 overflow-auto shrink-0">
                            {decodedText}
                        </div>
                    )}
                    {!isValidJson && (
                        <div className="mb-2 px-2.5 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] flex items-center gap-1.5 shrink-0 select-none">
                            <Info className="w-3.5 h-3.5 shrink-0" />
                            <span>Payload is not valid JSON. Showing plain text.</span>
                        </div>
                    )}
                    <div className="flex-1 bg-card/60 border border-border rounded-md overflow-auto p-2 font-mono text-xs select-text">
                        <div className="table w-full">
                            {highlightedPrettyLines.map((content, idx) => (
                                <div key={idx} className="table-row leading-relaxed hover:bg-muted/30">
                                    <span className="table-cell pr-3 text-right text-muted-foreground select-none text-[11px] font-mono tabular-nums w-8 shrink-0">
                                        {idx + 1}
                                    </span>
                                    <span className="table-cell whitespace-pre-wrap break-all pl-1">
                                        {content}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </TabsContent>

                {/* Tree Tab */}
                <TabsContent value="tree" className="flex-1 flex flex-col m-0 overflow-hidden data-[state=inactive]:hidden">
                    {isValidJson ? (
                        <JsonTreeViewer data={parsedObject} className="flex-1" />
                    ) : (
                        <div className="p-6 text-center text-xs font-mono text-muted-foreground flex flex-col items-center justify-center h-full gap-2">
                            <Info className="w-6 h-6 text-muted-foreground/60" />
                            <span className="font-semibold text-foreground">Tree View Unavailable</span>
                            <span className="text-[11px] max-w-xs">Payload is not valid JSON. Inspect it in Pretty, Hex, or Raw view.</span>
                        </div>
                    )}
                </TabsContent>

                {/* Hex Tab */}
                <TabsContent value="hex" className="flex-1 flex flex-col m-0 p-2.5 overflow-hidden data-[state=inactive]:hidden">
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-muted-foreground mb-1.5 px-1 shrink-0 select-none">
                        <span>16 bytes/row</span>
                        <span>{payloadBytes.length} bytes</span>
                    </div>
                    <div className="flex-1 bg-card/60 border border-border rounded-md overflow-auto p-2.5 font-mono tabular-nums text-[11px] select-text">
                        {hexRows.length === 0 ? (
                            <div className="text-muted-foreground text-center py-8">Empty payload (0 bytes)</div>
                        ) : (
                            <div className="min-w-max space-y-0.5">
                                {hexRows.map((row) => (
                                    <div key={row.offset} className="flex items-center gap-3 leading-5 hover:bg-muted/30 px-1 rounded-xs">
                                        <span className="text-muted-foreground select-none">{row.offset}</span>
                                        <span className="text-foreground whitespace-pre">
                                            {row.hexLeft}
                                            <span className="inline-block w-2" />
                                            {row.hexRight}
                                        </span>
                                        <span className="text-muted-foreground border-l border-border pl-2.5 whitespace-pre">
                                            {row.ascii}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </TabsContent>

                {/* Raw Tab */}
                <TabsContent value="raw" className="flex-1 flex flex-col m-0 p-2.5 overflow-hidden data-[state=inactive]:hidden">
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-muted-foreground mb-1.5 px-1 shrink-0 select-none">
                        <span>Chars: {message.payload.length}</span>
                        <span>Bytes: {payloadBytes.length} B</span>
                    </div>
                    <div className="flex-1 bg-card/60 border border-border rounded-md overflow-auto p-2.5 font-mono text-xs select-text">
                        <pre className={cn('leading-relaxed text-foreground font-mono', rawWrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre')}>
                            {message.payload}
                        </pre>
                    </div>
                </TabsContent>

                {/* Diff Tab */}
                <TabsContent value="diff" className="flex-1 flex flex-col m-0 p-2.5 overflow-hidden data-[state=inactive]:hidden">
                    {diffTarget.source === 'none' || !diffTarget.baseline ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2 text-muted-foreground">
                            <GitCompare className="w-6 h-6 text-muted-foreground/60" />
                            <p className="text-xs font-semibold text-foreground">No Baseline Available</p>
                            <p className="text-[11px] max-w-xs leading-relaxed">
                                No previous message on <span className="font-mono text-foreground">{message.topic}</span> was found. Pin any message as a Diff Baseline to compare against it.
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono mb-1.5 px-1 shrink-0 select-none">
                                <div className="flex items-center gap-1.5 min-w-0 truncate text-muted-foreground">
                                    <span>
                                        {diffTarget.source === 'pinned' ? 'Pinned:' : 'Prev on topic:'}
                                    </span>
                                    <span className="text-foreground truncate" title={diffTarget.baseline.topic}>
                                        {diffTarget.baseline.topic}
                                    </span>
                                    <span className="tabular-nums text-muted-foreground">
                                        @{formatTimestampFull(diffTarget.baseline.timestamp)}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                                    <span className="text-emerald-700 dark:text-emerald-400">+{diffStats.added}</span>
                                    <span className="text-rose-700 dark:text-rose-400">-{diffStats.removed}</span>
                                    {diffTarget.source === 'pinned' && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setPinnedBaseline(null)}
                                            className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                                        >
                                            Unpin
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <div className="flex-1 bg-card/60 border border-border rounded-md overflow-auto p-1.5 font-mono text-[11px] select-text">
                                {diffStats.added === 0 && diffStats.removed === 0 ? (
                                    <div className="text-center text-muted-foreground py-8 text-xs">
                                        Payloads are identical.
                                    </div>
                                ) : (
                                    <div className="min-w-max">
                                        {diffLines.map((line, idx) => (
                                            <div
                                                key={idx}
                                                className={cn(
                                                    'flex items-start px-1.5 leading-5 whitespace-pre',
                                                    line.kind === 'add' && 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
                                                    line.kind === 'remove' && 'bg-rose-500/10 text-rose-800 dark:text-rose-300',
                                                    line.kind === 'equal' && 'text-muted-foreground'
                                                )}
                                            >
                                                <span className="w-7 text-right pr-1.5 select-none tabular-nums shrink-0">
                                                    {line.oldLine ?? ''}
                                                </span>
                                                <span className="w-7 text-right pr-2 select-none tabular-nums shrink-0">
                                                    {line.newLine ?? ''}
                                                </span>
                                                <span className="w-4 select-none shrink-0 font-bold">
                                                    {line.kind === 'add' ? '+' : line.kind === 'remove' ? '-' : ' '}
                                                </span>
                                                <span>{line.text}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </TabsContent>
            </Tabs>
        </aside>
    );
};

export default PayloadInspector;
