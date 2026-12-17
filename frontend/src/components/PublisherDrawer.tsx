import React, { useState, useEffect, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
    ChevronUp,
    ChevronDown,
    Send,
    RotateCcw,
    Code,
    Sparkles,
    CheckCircle2,
    AlertCircle,
    SlidersHorizontal,
    Plus,
    Trash2,
    History,
    FileCode,
} from 'lucide-react';

const RECENT_TOPICS_STORAGE_KEY = 'mqttgo_recent_publish_topics';
const MAX_RECENT_TOPICS = 10;

export interface PublisherDrawerRef {
    loadMessage: (msg: { topic: string; payload: string; qos?: number; retain?: boolean }) => void;
    expand: () => void;
    collapse: () => void;
    toggle: () => void;
    setTopic: (topic: string) => void;
    setPayload: (payload: string) => void;
}

export interface PublisherDrawerProps {
    className?: string;
    onPublishSuccess?: (topic: string) => void;
}

interface UserProperty {
    key: string;
    value: string;
}

function expandTokens(raw: string): string {
    return raw
        .replace(/\{\{timestamp\}\}/g, () => String(Date.now()))
        .replace(/\{\{iso\}\}/g, () => new Date().toISOString())
        .replace(/\{\{uuid\}\}/g, () => crypto.randomUUID());
}

export const PublisherDrawer = forwardRef<PublisherDrawerRef, PublisherDrawerProps>(({
    className,
    onPublishSuccess,
}, ref) => {
    const {
        activeConnectionId,
        connections,
        statuses,
        publish,
        messages,
        isPublisherOpen,
        setPublisherOpen,
        isPublisherExpanded: isExpanded,
        setPublisherExpanded: setIsExpanded,
        togglePublisher,
        pendingPublisherLoad,
        setPendingPublisherLoad,
    } = useMqttStore();

    // Drawer collapse state
    const shouldFocusRef = useRef(false);

    // Sync with global isPublisherOpen: expand the drawer and reset the flag.
    useEffect(() => {
        if (isPublisherOpen) {
            shouldFocusRef.current = true;
            setIsExpanded(true);
            setPublisherOpen(false);
        }
    }, [isPublisherOpen, setPublisherOpen, setIsExpanded]);

    // Form state
    const [topic, setTopic] = useState('test/topic');
    const [payload, setPayload] = useState('{\n  "status": "ok",\n  "timestamp": ' + Date.now() + '\n}');
    const [qos, setQos] = useState<number>(1);
    const [retain, setRetain] = useState<boolean>(false);
    const [isPublishing, setIsPublishing] = useState(false);

    // MQTT v5 Properties state
    const [showV5Props, setShowV5Props] = useState(false);
    const [contentType, setContentType] = useState('application/json');
    const [responseTopic, setResponseTopic] = useState('');
    const [correlationData, setCorrelationData] = useState('');
    const [userProperties, setUserProperties] = useState<UserProperty[]>([]);

    // Topic history state
    const [recentTopics, setRecentTopics] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem(RECENT_TOPICS_STORAGE_KEY);
            return saved ? JSON.parse(saved) : ['test/topic', 'sensors/temperature', 'devices/status'];
        } catch {
            return ['test/topic'];
        }
    });

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const lineNumbersRef = useRef<HTMLDivElement>(null);

    // Apply a pending handoff whose connectionId matches the active connection,
    // even when the drawer was already open or collapsed (e.g. GlobalStream -> connections).
    useEffect(() => {
        if (pendingPublisherLoad && pendingPublisherLoad.connectionId === activeConnectionId) {
            setTopic(pendingPublisherLoad.topic);
            setPayload(pendingPublisherLoad.payload);
            if (pendingPublisherLoad.qos !== undefined) setQos(pendingPublisherLoad.qos);
            if (pendingPublisherLoad.retain !== undefined) setRetain(pendingPublisherLoad.retain);
            setIsExpanded(true);
            setPendingPublisherLoad(null);
        }
    }, [pendingPublisherLoad, activeConnectionId, setPendingPublisherLoad, setIsExpanded]);

    useEffect(() => {
        if (isExpanded && shouldFocusRef.current) {
            shouldFocusRef.current = false;
            setTimeout(() => {
                textareaRef.current?.focus();
            }, 50);
        }
    }, [isPublisherOpen, isExpanded]);

    // Active connection details
    const activeConn = connections.find(c => c.id === activeConnectionId);
    const activeStatus = activeConnectionId ? statuses[activeConnectionId] : undefined;
    const isLive = activeStatus === 'CONNECTED';

    // Expose methods to parent components via ref
    useImperativeHandle(ref, () => ({
        loadMessage: ({ topic: newTopic, payload: newPayload, qos: newQos, retain: newRetain }) => {
            if (newTopic !== undefined) setTopic(newTopic);
            if (newPayload !== undefined) setPayload(newPayload);
            if (newQos !== undefined) setQos(newQos);
            if (newRetain !== undefined) setRetain(newRetain);
            setIsExpanded(true);
        },
        expand: () => setIsExpanded(true),
        collapse: () => setIsExpanded(false),
        toggle: () => togglePublisher(),
        setTopic: (t) => setTopic(t),
        setPayload: (p) => setPayload(p),
    }));

    // Save recent topics
    const saveRecentTopic = (newTopic: string) => {
        if (!newTopic || !newTopic.trim()) return;
        const trimmed = newTopic.trim();
        setRecentTopics(prev => {
            const filtered = prev.filter(t => t !== trimmed);
            const updated = [trimmed, ...filtered].slice(0, MAX_RECENT_TOPICS);
            try {
                localStorage.setItem(RECENT_TOPICS_STORAGE_KEY, JSON.stringify(updated));
            } catch (e) {
                console.error("Failed to persist recent topics", e);
            }
            return updated;
        });
    };

    // Gather topic suggestions from recent topics + subscriptions + active messages
    const suggestedTopics = useMemo(() => {
        const set = new Set<string>(recentTopics);
        if (activeConn?.subscriptions) {
            activeConn.subscriptions.forEach(s => set.add(s.topic));
        }
        if (activeConnectionId && messages[activeConnectionId]) {
            messages[activeConnectionId].slice(-20).forEach(m => set.add(m.topic));
        }
        return Array.from(set).slice(0, 12);
    }, [recentTopics, activeConn, activeConnectionId, messages]);

    // JSON Validation & payload analysis
    const { isValidJson, isJsonLike, lineCount, byteSize } = useMemo(() => {
        const trimmed = payload.trim();
        const lines = payload.split('\n').length;
        const bytes = new TextEncoder().encode(payload).length;

        if (!trimmed) {
            return { isValidJson: null, isJsonLike: false, lineCount: lines, byteSize: bytes };
        }

        const jsonLike = (trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'));

        try {
            JSON.parse(trimmed);
            return { isValidJson: true, isJsonLike: true, lineCount: lines, byteSize: bytes };
        } catch {
            return { isValidJson: false, isJsonLike: jsonLike, lineCount: lines, byteSize: bytes };
        }
    }, [payload]);

    // Prettify JSON
    const handleFormatJson = () => {
        if (!payload.trim()) return;
        try {
            const parsed = JSON.parse(payload);
            const formatted = JSON.stringify(parsed, null, 2);
            setPayload(formatted);
            toast.success("JSON formatted");
        } catch (err: any) {
            toast.error("Cannot format: invalid JSON syntax");
        }
    };

    // Reset Form
    const handleReset = () => {
        setTopic('test/topic');
        setPayload('{\n  "status": "ok"\n}');
        setQos(1);
        setRetain(false);
        setContentType('application/json');
        setResponseTopic('');
        setUserProperties([]);
        toast.info("Publisher reset to default");
    };

    // Quick Templates
    const handleApplyTemplate = (templateType: string) => {
        switch (templateType) {
            case 'telemetry':
                setTopic('sensors/living_room/telemetry');
                setPayload(JSON.stringify({
                    temperature: 22.4,
                    humidity: 58.2,
                    battery: 94,
                    timestamp: new Date().toISOString()
                }, null, 2));
                break;
            case 'status':
                setTopic('devices/node-01/status');
                setPayload(JSON.stringify({
                    online: true,
                    uptimeSeconds: 3600,
                    version: "1.2.0"
                }, null, 2));
                break;
            case 'event':
                setTopic('events/alert');
                setPayload(JSON.stringify({
                    level: "warning",
                    message: "High CPU usage detected",
                    node: "worker-03",
                    timestamp: Date.now()
                }, null, 2));
                break;
            case 'empty':
                setPayload('{\n  \n}');
                break;
            case 'text':
                setPayload('Hello MQTT!');
                break;
        }
        toast.info(`Applied template: ${templateType}`);
    };

    // User Properties helper
    const handleAddUserProperty = () => {
        setUserProperties(prev => [...prev, { key: '', value: '' }]);
    };

    const handleUpdateUserProperty = (index: number, field: 'key' | 'value', val: string) => {
        setUserProperties(prev => {
            const updated = [...prev];
            updated[index] = { ...updated[index], [field]: val };
            return updated;
        });
    };

    const handleRemoveUserProperty = (index: number) => {
        setUserProperties(prev => prev.filter((_, idx) => idx !== index));
    };

    // Publish action
    const handlePublish = async () => {
        if (!activeConnectionId) {
            toast.error("No active broker selected");
            return;
        }
        if (!isLive) {
            toast.error("Disconnected — connect to publish");
            return;
        }
        if (!topic.trim()) {
            toast.error("Please enter a publish topic");
            return;
        }

        setIsPublishing(true);
        try {
            const expandedPayload = expandTokens(payload);
            const v5Props = {
                contentType: contentType.trim() || undefined,
                responseTopic: responseTopic.trim() || undefined,
                correlationData: correlationData.trim() || undefined,
                userProperties: userProperties
                    .filter(p => p.key.trim() !== '')
                    .map(p => ({ key: p.key.trim(), value: p.value })),
            };
            await publish(activeConnectionId, topic.trim(), expandedPayload, qos, retain, v5Props as any);
            saveRecentTopic(topic);
            toast.success(`Published to ${topic.trim()}`);
            if (onPublishSuccess) {
                onPublishSuccess(topic.trim());
            }
        } catch (err: any) {
            toast.error(`Publish failed: ${err?.message || err}`);
        } finally {
            setIsPublishing(false);
        }
    };

    // Keyboard shortcut: Cmd/Ctrl + Enter to publish
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            if (isLive && activeConnectionId && topic.trim() && !isPublishing) {
                handlePublish();
            }
        }
    };

    // Sync line numbers scroll with textarea
    const handleScroll = () => {
        if (textareaRef.current && lineNumbersRef.current) {
            lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
        }
    };

    // Compute active v5 properties count
    const activeV5PropCount = (contentType && contentType !== 'application/json' ? 1 : 0) +
        (responseTopic.trim() ? 1 : 0) +
        userProperties.filter(p => p.key.trim() && p.value.trim()).length;

    return (
        <div className={cn("border-t border-border bg-card shadow-lg transition-all select-none", className)}>
            {/* Header Toolbar */}
            <div className="h-9 px-3 flex items-center justify-between border-b border-border/60 bg-muted/20">
                {/* Left: Collapse Toggle + Title + Connection Live Indicator */}
                <div className="flex items-center gap-2.5 min-w-0">
                    <button
                        type="button"
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer group"
                        title={isExpanded ? "Collapse publisher drawer" : "Expand publisher drawer"}
                    >
                        <span className="p-0.5 rounded-sm group-hover:bg-muted transition-colors">
                            {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
                            ) : (
                                <ChevronUp className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
                            )}
                        </span>
                        <span className="tracking-tight uppercase font-mono text-[11px] font-bold">Publish Message</span>
                    </button>

                    <div className="flex items-center gap-1.5 border-l border-border pl-2.5">
                        {isLive ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-medium text-emerald-700 dark:text-emerald-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
                                <span className="hidden sm:inline truncate max-w-[120px]">{activeConn?.name || 'Live'}</span>
                            </span>
                        ) : activeConnectionId ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                                <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground bg-transparent" />
                                <span className="hidden sm:inline">Offline</span>
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                                <span>No Broker</span>
                            </span>
                        )}
                    </div>
                </div>

                {/* Middle (when collapsed): compact topic snippet */}
                {!isExpanded && (
                    <div 
                        onClick={() => setIsExpanded(true)}
                        className="flex-1 mx-4 max-w-md truncate text-xs font-mono text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-2"
                    >
                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Topic:</span>
                        <span className="text-foreground truncate">{topic || '(none)'}</span>
                        <span className="text-[10px] tabular-nums text-muted-foreground">• QoS {qos}</span>
                        {retain && <span className="text-[10px] text-amber-700 dark:text-amber-400/80 font-semibold">• Retain</span>}
                    </div>
                )}

                {/* Right: Quick Actions */}
                <div className="flex items-center gap-1.5 shrink-0">
                    {isExpanded ? (
                        <>
                            {/* Templates Dropdown */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-6 px-2 text-[10px] font-mono gap-1 border-border/80 hover:bg-accent text-muted-foreground hover:text-foreground"
                                        title="Quick payload snippets"
                                    >
                                        <Sparkles className="w-3 h-3 text-primary" />
                                        <span className="hidden sm:inline">Snippets</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44 text-xs font-mono">
                                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                        Quick Templates
                                    </DropdownMenuLabel>
                                    <DropdownMenuItem onClick={() => handleApplyTemplate('telemetry')} className="gap-2 cursor-pointer">
                                        <FileCode className="w-3.5 h-3.5 text-emerald-400" />
                                        <span>Telemetry Data</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleApplyTemplate('status')} className="gap-2 cursor-pointer">
                                        <FileCode className="w-3.5 h-3.5 text-blue-400" />
                                        <span>Device Status</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleApplyTemplate('event')} className="gap-2 cursor-pointer">
                                        <FileCode className="w-3.5 h-3.5 text-amber-400" />
                                        <span>Alert Event</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => handleApplyTemplate('empty')} className="gap-2 cursor-pointer">
                                        <Code className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Empty Object</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleApplyTemplate('text')} className="gap-2 cursor-pointer">
                                        <FileCode className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span>Plain Text</span>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>

                            {/* Reset Button */}
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleReset}
                                className="h-6 px-2 text-[10px] font-mono gap-1 border-border/80 hover:bg-accent text-muted-foreground hover:text-foreground"
                                title="Reset form to default"
                            >
                                <RotateCcw className="w-3 h-3" />
                                <span className="hidden sm:inline">Reset</span>
                            </Button>
                        </>
                    ) : (
                        /* When collapsed, provide quick Publish trigger */
                        <div className="flex items-center gap-2">
                            {!isLive && (
                                <span className="hidden md:inline text-[10px] font-mono text-amber-700 dark:text-amber-400 select-none">
                                    Disconnected — connect to publish
                                </span>
                            )}
                            <Button
                                size="sm"
                                variant="default"
                                onClick={handlePublish}
                                disabled={!isLive || !activeConnectionId || !topic.trim() || isPublishing}
                                title={!isLive ? "Disconnected — connect to publish" : "Publish message"}
                                className="h-6 px-2.5 text-[10px] gap-1 font-semibold"
                            >
                                <Send className="w-3 h-3" />
                                <span>Publish</span>
                            </Button>
                        </div>
                    )}
                </div>
            </div>

            {/* Expandable Form Body */}
            {isExpanded && (
                <div className="p-3 space-y-2.5 bg-card/90">
                    {/* Row 1: Topic Input with History Dropdown */}
                    <div className="flex items-center gap-2">
                        <div className="flex-1 flex items-center bg-background rounded-md border border-input focus-within:ring-1 focus-within:ring-ring focus-within:border-ring transition-colors overflow-hidden">
                            <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-wider px-2.5 select-none shrink-0">
                                Topic
                            </span>
                            <input
                                className="h-7 w-full bg-transparent border-none focus:outline-none text-xs font-mono text-foreground placeholder:text-muted-foreground/50 px-1"
                                placeholder="e.g. sensors/temperature/living_room"
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        textareaRef.current?.focus();
                                    }
                                }}
                            />
                            
                            {/* Suggestions dropdown */}
                            {suggestedTopics.length > 0 && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 px-2 rounded-none border-l border-border/50 text-muted-foreground hover:text-foreground hover:bg-muted/40 shrink-0"
                                            title="Topic History / Suggestions"
                                        >
                                            <History className="w-3.5 h-3.5" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-64 max-h-56 overflow-y-auto text-xs font-mono">
                                        <DropdownMenuLabel className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground">
                                            Recent & Suggested Topics
                                        </DropdownMenuLabel>
                                        {suggestedTopics.map((t, idx) => (
                                            <DropdownMenuItem
                                                key={idx}
                                                onClick={() => setTopic(t)}
                                                className="cursor-pointer truncate text-xs"
                                                title={t}
                                            >
                                                {t}
                                            </DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                    </div>

                    {/* Row 2: Payload Editor with Line Numbers & JSON Syntax Badge */}
                    <div className="border border-input rounded-md bg-background overflow-hidden flex flex-col focus-within:ring-1 focus-within:ring-ring focus-within:border-ring transition-colors">
                        {/* Payload Header Bar */}
                        <div className="h-7 px-2.5 bg-muted/30 border-b border-border/60 flex items-center justify-between text-[11px] font-mono">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                                    Payload
                                </span>

                                {/* JSON Syntax Status Badge */}
                                {isValidJson === true && (
                                    <Badge variant="outline" className="h-4 px-1.5 py-0 text-[9px] font-mono font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 gap-1">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        Valid JSON
                                    </Badge>
                                )}
                                {isValidJson === false && isJsonLike && (
                                    <Badge variant="outline" className="h-4 px-1.5 py-0 text-[9px] font-mono font-medium bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30 gap-1">
                                        <AlertCircle className="w-2.5 h-2.5" />
                                        Invalid JSON
                                    </Badge>
                                )}
                                {isValidJson === false && !isJsonLike && payload.trim().length > 0 && (
                                    <Badge variant="outline" className="h-4 px-1.5 py-0 text-[9px] font-mono font-medium bg-muted/40 text-muted-foreground border-border">
                                        Plain Text
                                    </Badge>
                                )}

                                <span className="text-[10px] tabular-nums text-muted-foreground">
                                    {byteSize} B
                                </span>
                            </div>

                            <div className="flex items-center gap-1">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={handleFormatJson}
                                    className="h-5 px-1.5 text-[10px] font-mono gap-1 text-muted-foreground hover:text-foreground hover:bg-muted"
                                    title="Auto-format JSON (Prettify)"
                                >
                                    <Code className="w-3 h-3 text-sky-400" />
                                    <span>Format JSON</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setPayload('')}
                                    className="h-5 px-1.5 text-[10px] font-mono text-muted-foreground hover:text-foreground hover:bg-muted"
                                    title="Clear payload"
                                >
                                    Clear
                                </Button>
                            </div>
                        </div>

                        {/* Textarea Area with Monospace Font & Line Gutter */}
                        <div className="flex relative min-h-[75px] max-h-[140px] overflow-hidden bg-background">
                            <div 
                                ref={lineNumbersRef}
                                className="w-8 py-2 text-right pr-2 select-none font-mono tabular-nums text-[11px] text-muted-foreground/40 bg-muted/10 border-r border-border/40 overflow-hidden leading-relaxed shrink-0"
                            >
                                {Array.from({ length: Math.max(1, lineCount) }).map((_, i) => (
                                    <div key={i}>{i + 1}</div>
                                ))}
                            </div>
                            <textarea
                                ref={textareaRef}
                                className="flex-1 w-full p-2 bg-transparent font-mono text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none resize-none leading-relaxed overflow-y-auto select-text"
                                placeholder='Enter JSON or plain text payload... (⌘ + Enter to publish)'
                                value={payload}
                                onChange={(e) => setPayload(e.target.value)}
                                onKeyDown={handleKeyDown}
                                onScroll={handleScroll}
                                rows={Math.min(6, Math.max(3, lineCount))}
                            />
                        </div>
                    </div>

                    {/* MQTT v5 Extended Properties Section (Collapsible) */}
                    {showV5Props && (
                        <div className="p-2.5 rounded-md bg-muted/20 border border-border space-y-2 text-xs font-mono animate-in fade-in slide-in-from-top-1 duration-150">
                            <div className="flex items-center justify-between text-[10px] uppercase font-bold text-muted-foreground">
                                <span className="flex items-center gap-1">
                                    <SlidersHorizontal className="w-3 h-3 text-primary" />
                                    MQTT v5 Properties
                                </span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={handleAddUserProperty}
                                    className="h-5 px-1.5 text-[10px] gap-1 text-primary hover:bg-primary/10"
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>Add User Property</span>
                                </Button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div className="space-y-1">
                                    <label className="text-[10px] text-muted-foreground">Content Type</label>
                                    <Input
                                        className="h-6 text-xs font-mono"
                                        placeholder="application/json"
                                        value={contentType}
                                        onChange={(e) => setContentType(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[10px] text-muted-foreground">Response Topic</label>
                                    <Input
                                        className="h-6 text-xs font-mono"
                                        placeholder="e.g. response/client-123"
                                        value={responseTopic}
                                        onChange={(e) => setResponseTopic(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1 sm:col-span-2">
                                    <label className="text-[10px] text-muted-foreground">Correlation Data</label>
                                    <Input
                                        className="h-6 text-xs font-mono"
                                        placeholder="e.g. corr-123"
                                        value={correlationData}
                                        onChange={(e) => setCorrelationData(e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* User Properties Key-Value List */}
                            {userProperties.length > 0 && (
                                <div className="space-y-1.5 pt-1">
                                    <span className="text-[10px] text-muted-foreground font-semibold">User Properties:</span>
                                    {userProperties.map((prop, idx) => (
                                        <div key={idx} className="flex items-center gap-1.5">
                                            <Input
                                                className="h-6 text-xs font-mono flex-1"
                                                placeholder="Key"
                                                value={prop.key}
                                                onChange={(e) => handleUpdateUserProperty(idx, 'key', e.target.value)}
                                            />
                                            <Input
                                                className="h-6 text-xs font-mono flex-1"
                                                placeholder="Value"
                                                value={prop.value}
                                                onChange={(e) => handleUpdateUserProperty(idx, 'value', e.target.value)}
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleRemoveUserProperty(idx)}
                                                className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                                            >
                                                <Trash2 className="w-3 h-3" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Row 3: Controls Bar (QoS Pills, Retain Switch, v5 Toggle, Primary Publish Button) */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                        {/* Left: QoS Selector Pills + Retain Switch + v5 Toggle */}
                        <div className="flex flex-wrap items-center gap-3">
                            {/* QoS Pill Button Group */}
                            <div className="flex items-center gap-1 bg-background rounded-md p-0.5 border border-input">
                                <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase px-1.5 select-none">
                                    QoS
                                </span>
                                {([0, 1, 2] as const).map((level) => (
                                    <Button
                                        key={level}
                                        type="button"
                                        size="sm"
                                        variant={qos === level ? "default" : "ghost"}
                                        onClick={() => setQos(level)}
                                        className={cn(
                                            "h-6 px-2 text-xs font-mono transition-all rounded-xs",
                                            qos === level
                                                ? "bg-primary text-primary-foreground font-bold shadow-xs"
                                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                        )}
                                        title={`QoS ${level} - ${level === 0 ? 'At most once' : level === 1 ? 'At least once' : 'Exactly once'}`}
                                    >
                                        {level}
                                    </Button>
                                ))}
                            </div>

                            {/* Retain Switch */}
                            <div className="flex items-center gap-2 bg-background px-2.5 py-1 rounded-md border border-input">
                                <Switch
                                    id="pub-retain"
                                    checked={retain}
                                    onCheckedChange={setRetain}
                                    className="data-[state=checked]:bg-amber-500 scale-90"
                                />
                                <label
                                    htmlFor="pub-retain"
                                    className="text-xs font-mono font-medium text-foreground cursor-pointer select-none"
                                >
                                    Retain
                                </label>
                            </div>

                            {/* MQTT v5 Toggle */}
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setShowV5Props(!showV5Props)}
                                className={cn(
                                    "h-7 px-2 text-xs font-mono gap-1.5 border-input",
                                    showV5Props && "bg-primary/10 text-primary border-primary/30",
                                    activeV5PropCount > 0 && "text-primary"
                                )}
                                title="Toggle MQTT v5 extended properties"
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">v5 Props</span>
                                {activeV5PropCount > 0 && (
                                    <Badge variant="secondary" className="h-4 px-1 text-[9px] font-mono bg-primary/20 text-primary">
                                        {activeV5PropCount}
                                    </Badge>
                                )}
                            </Button>
                        </div>

                        {/* Right: Primary Publish Button */}
                        <div className="flex items-center gap-2 ml-auto">
                            {!isLive ? (
                                <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 select-none">
                                    Disconnected — connect to publish
                                </span>
                            ) : (
                                <span className="hidden lg:inline text-[10px] font-mono text-muted-foreground select-none">
                                    ⌘ + Enter
                                </span>
                            )}
                            <Button
                                type="button"
                                size="sm"
                                variant="default"
                                onClick={handlePublish}
                                disabled={!isLive || !activeConnectionId || !topic.trim() || isPublishing}
                                title={!isLive ? "Disconnected — connect to publish" : "Publish message (⌘ + Enter)"}
                                className="h-8 px-4 text-xs font-semibold gap-2 shadow-sm font-sans active:scale-95 transition-all"
                            >
                                <Send className={cn("w-3.5 h-3.5", isPublishing && "animate-spin")} />
                                <span>{isPublishing ? 'Publishing...' : 'Publish'}</span>
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});

PublisherDrawer.displayName = 'PublisherDrawer';

export default PublisherDrawer;
