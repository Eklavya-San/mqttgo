import React, { useState, useMemo } from 'react';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { JsonTreeViewer } from './JsonTreeViewer';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
    Copy,
    Check,
    Send,
    Code,
    FileText,
    FolderTree,
    WrapText,
    ArrowUpRight,
    ArrowDownLeft,
    Clock,
    Hash,
    Layers,
    Tag,
    Share2,
    Info,
    CheckCircle2,
} from 'lucide-react';

export interface InspectableMessage {
    id: string;
    topic: string;
    payload: string;
    qos: number;
    retain: boolean;
    timestamp: string;
    direction?: 'incoming' | 'outgoing' | string;
    properties?: any;
    connName?: string;
    connId?: string;
}

interface MessageDetailSheetProps {
    message: InspectableMessage | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    originBroker?: string;
    onLoadIntoPublisher?: (topic: string, payload: string) => void;
    onResend?: (message: InspectableMessage) => void;
}

function formatPayloadSize(payload: string): string {
    if (!payload) return '0 B';
    const bytes = new TextEncoder().encode(payload).length;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestampFull(isoString: string): string {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString || '';
    const dateStr = d.toLocaleDateString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' });
    const timeStr = d.toLocaleTimeString('en-GB', { hour12: false });
    const msStr = d.getMilliseconds().toString().padStart(3, '0');
    return `${dateStr} ${timeStr}.${msStr}`;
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

// Tokenize formatted JSON line for syntax highlighting
function highlightJsonLine(line: string, lineIndex: number): React.ReactNode {
    // Regex for matching JSON tokens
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

        // Any unmatched text before this token
        if (match.index > lastIndex) {
            elements.push(line.substring(lastIndex, match.index));
        }
        lastIndex = tokenRegex.lastIndex;

        if (keyMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-foreground font-semibold font-mono">
                    {keyMatch}
                </span>
            );
        } else if (stringMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-emerald-400 font-mono">
                    {stringMatch}
                </span>
            );
        } else if (boolMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-blue-400 font-mono font-semibold">
                    {boolMatch}
                </span>
            );
        } else if (nullMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-blue-400/80 italic font-mono">
                    {nullMatch}
                </span>
            );
        } else if (numberMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-amber-400 font-mono font-medium">
                    {numberMatch}
                </span>
            );
        } else if (punctMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-muted-foreground font-mono">
                    {punctMatch}
                </span>
            );
        } else if (whitespaceMatch) {
            elements.push(whitespaceMatch);
        } else if (identifierMatch) {
            elements.push(
                <span key={`${lineIndex}-${match.index}`} className="text-foreground font-mono">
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

export const MessageDetailSheet: React.FC<MessageDetailSheetProps> = ({
    message,
    open,
    onOpenChange,
    originBroker,
    onLoadIntoPublisher,
    onResend,
}) => {
    const [activeTab, setActiveTab] = useState<'pretty' | 'raw' | 'tree'>('pretty');
    const [rawWrapLines, setRawWrapLines] = useState(true);
    const [copiedTopic, setCopiedTopic] = useState(false);
    const [copiedPayload, setCopiedPayload] = useState(false);

    // Parsing JSON status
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

    const userProperties = useMemo(() => {
        return extractUserProperties(message?.properties);
    }, [message?.properties]);

    const brokerName = originBroker || message?.connName;
    const isOutgoing = message?.direction === 'outgoing';

    const handleCopyTopic = () => {
        if (!message) return;
        navigator.clipboard.writeText(message.topic);
        setCopiedTopic(true);
        toast.success("Topic copied to clipboard");
        setTimeout(() => setCopiedTopic(false), 1500);
    };

    const handleCopyPayload = () => {
        if (!message) return;
        navigator.clipboard.writeText(message.payload);
        setCopiedPayload(true);
        toast.success("Payload copied to clipboard");
        setTimeout(() => setCopiedPayload(false), 1500);
    };

    const handleCopyPretty = () => {
        if (!prettyJson) return;
        navigator.clipboard.writeText(prettyJson);
        toast.success("Formatted JSON copied to clipboard");
    };

    const handleLoadIntoPublisher = () => {
        if (!message) return;
        if (onLoadIntoPublisher) {
            onLoadIntoPublisher(message.topic, message.payload);
        }
        toast.info("Loaded message into publisher");
    };

    const handleResend = () => {
        if (!message) return;
        if (onResend) {
            onResend(message);
        } else if (onLoadIntoPublisher) {
            onLoadIntoPublisher(message.topic, message.payload);
        }
        toast.success("Message queued for publish");
    };

    if (!message) {
        return null;
    }

    const prettyLines = prettyJson.split('\n');

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent 
                side="right" 
                className="w-full sm:max-w-xl p-0 flex flex-col gap-0 bg-background border-l border-border shadow-2xl h-full overflow-hidden text-foreground select-text"
            >
                {/* Header */}
                <SheetHeader className="p-4 border-b border-border bg-card/60 flex flex-col gap-2.5 shrink-0 select-none text-left">
                    <div className="flex items-center justify-between gap-2 pr-6">
                        <div className="flex items-center gap-2 flex-wrap">
                            {/* Direction Badge */}
                            {isOutgoing ? (
                                <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/30 gap-1 font-mono text-[10px] h-5 px-2 font-medium">
                                    <ArrowUpRight className="w-3 h-3 text-blue-500" />
                                    OUTGOING
                                </Badge>
                            ) : (
                                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 gap-1 font-mono text-[10px] h-5 px-2 font-medium">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    INCOMING
                                </Badge>
                            )}

                            {/* Broker Badge (if available) */}
                            {brokerName && (
                                <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 font-mono text-[10px] h-5 px-2 font-medium max-w-[180px] truncate">
                                    {brokerName}
                                </Badge>
                            )}

                            {/* Timestamp */}
                            <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                                <Clock className="w-3 h-3 text-muted-foreground" />
                                {formatTimestampFull(message.timestamp)}
                            </span>
                        </div>
                    </div>

                    <SheetTitle className="sr-only">Message Inspector: {message.topic}</SheetTitle>
                    <SheetDescription className="sr-only">Detailed inspection of payload, topic, and MQTT headers for {message.topic}</SheetDescription>

                    {/* Topic Row */}
                    <div className="flex items-center justify-between gap-2 bg-background/80 p-2 rounded-md border border-input">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="text-[9px] font-mono font-bold text-muted-foreground uppercase tracking-wider shrink-0 select-none">
                                TOPIC
                            </span>
                            <span className="font-mono text-xs font-semibold text-foreground truncate select-text" title={message.topic}>
                                {message.topic}
                            </span>
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleCopyTopic}
                            className="h-6 px-2 text-[10px] font-mono gap-1 text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                            title="Copy topic"
                        >
                            {copiedTopic ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedTopic ? 'Copied' : 'Copy'}</span>
                        </Button>
                    </div>
                </SheetHeader>

                {/* Metadata Grid */}
                <div className="p-3 border-b border-border bg-muted/10 grid grid-cols-4 gap-2 text-xs font-mono shrink-0 select-none">
                    {/* QoS */}
                    <div className="flex flex-col gap-0.5 p-2 rounded-md bg-card/60 border border-border">
                        <span className="text-[9px] text-muted-foreground uppercase font-semibold tracking-wider">QoS Level</span>
                        <div className="flex items-center gap-1">
                            <Badge variant="outline" className="text-[10px] font-mono font-medium h-4.5 px-1.5 py-0 text-foreground border-border bg-muted/30">
                                QoS {message.qos ?? 0}
                            </Badge>
                        </div>
                    </div>

                    {/* Retain */}
                    <div className="flex flex-col gap-0.5 p-2 rounded-md bg-card/60 border border-border">
                        <span className="text-[9px] text-muted-foreground uppercase font-semibold tracking-wider">Retain</span>
                        <div className="flex items-center gap-1">
                            {message.retain ? (
                                <Badge variant="outline" className="text-[10px] font-mono font-medium h-4.5 px-1.5 py-0 text-amber-400 border-amber-500/30 bg-amber-500/10">
                                    Retained
                                </Badge>
                            ) : (
                                <Badge variant="outline" className="text-[10px] font-mono font-medium h-4.5 px-1.5 py-0 text-muted-foreground border-border bg-muted/20">
                                    No
                                </Badge>
                            )}
                        </div>
                    </div>

                    {/* Payload Size */}
                    <div className="flex flex-col gap-0.5 p-2 rounded-md bg-card/60 border border-border">
                        <span className="text-[9px] text-muted-foreground uppercase font-semibold tracking-wider">Payload Size</span>
                        <span className="text-xs font-semibold text-foreground truncate">
                            {formatPayloadSize(message.payload)}
                        </span>
                    </div>

                    {/* Format / Content Type */}
                    <div className="flex flex-col gap-0.5 p-2 rounded-md bg-card/60 border border-border">
                        <span className="text-[9px] text-muted-foreground uppercase font-semibold tracking-wider">Content Type</span>
                        <span className="text-[11px] font-semibold text-primary truncate" title={message.properties?.ContentType || (isValidJson ? 'application/json' : 'text/plain')}>
                            {message.properties?.ContentType || (isValidJson ? 'JSON' : 'Plain Text')}
                        </span>
                    </div>
                </div>

                {/* MQTT v5 Extended Properties Accordion/Section (if present) */}
                {(userProperties.length > 0 || message.properties?.ResponseTopic || message.properties?.CorrelationData || message.properties?.MessageExpiry) && (
                    <div className="px-3 py-2 border-b border-border bg-muted/20 text-xs font-mono shrink-0">
                        <div className="flex items-center gap-1.5 mb-1.5 text-muted-foreground font-semibold text-[10px] uppercase tracking-wider select-none">
                            <Tag className="w-3 h-3 text-primary" />
                            <span>MQTT v5 Properties</span>
                        </div>
                        
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                            {message.properties?.ResponseTopic && (
                                <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-card/70 border border-border text-[11px]">
                                    <span className="text-muted-foreground">Response Topic:</span>
                                    <span className="text-foreground font-medium">{message.properties.ResponseTopic}</span>
                                </div>
                            )}
                            {message.properties?.MessageExpiry !== undefined && (
                                <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-card/70 border border-border text-[11px]">
                                    <span className="text-muted-foreground">Expiry:</span>
                                    <span className="text-foreground font-medium">{message.properties.MessageExpiry}s</span>
                                </div>
                            )}
                            {userProperties.map((prop, idx) => (
                                <div key={idx} className="flex items-center gap-1 px-2 py-0.5 rounded bg-card/70 border border-border text-[11px]" title={`User Property: ${prop.key} = ${prop.value}`}>
                                    <span className="text-primary font-medium">{prop.key}:</span>
                                    <span className="text-foreground">{prop.value}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Payload Viewer Tabs */}
                <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="flex-1 flex flex-col overflow-hidden">
                    <div className="px-3 pt-2.5 pb-2 border-b border-border bg-card/30 flex items-center justify-between shrink-0 select-none">
                        <TabsList className="h-7 bg-muted/40 p-0.5 border border-border">
                            <TabsTrigger value="pretty" className="h-6 text-xs px-2.5 gap-1.5 data-[state=active]:bg-background">
                                <Code className="w-3.5 h-3.5 text-sky-400" />
                                <span>Pretty</span>
                            </TabsTrigger>
                            <TabsTrigger value="raw" className="h-6 text-xs px-2.5 gap-1.5 data-[state=active]:bg-background">
                                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Raw</span>
                            </TabsTrigger>
                            <TabsTrigger value="tree" className="h-6 text-xs px-2.5 gap-1.5 data-[state=active]:bg-background">
                                <FolderTree className="w-3.5 h-3.5 text-amber-400" />
                                <span>Tree</span>
                            </TabsTrigger>
                        </TabsList>

                        <div className="flex items-center gap-1.5">
                            {activeTab === 'raw' && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setRawWrapLines(!rawWrapLines)}
                                    className={cn(
                                        "h-6 px-2 text-[10px] font-mono gap-1 border-border cursor-pointer",
                                        rawWrapLines && "bg-primary/10 text-primary border-primary/30"
                                    )}
                                    title="Toggle line wrapping"
                                >
                                    <WrapText className="w-3 h-3" />
                                    <span>{rawWrapLines ? 'Wrap On' : 'Wrap Off'}</span>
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
                                    <span>Copy Formatted</span>
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Tab: Pretty */}
                    <TabsContent value="pretty" className="flex-1 flex flex-col m-0 p-3 overflow-hidden data-[state=inactive]:hidden">
                        {!isValidJson && (
                            <div className="mb-2 px-2.5 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-1.5 shrink-0 select-none">
                                <Info className="w-3.5 h-3.5 shrink-0" />
                                <span>Payload is not valid JSON. Displaying raw formatted view.</span>
                            </div>
                        )}
                        <div className="flex-1 bg-card/60 border border-border rounded-md overflow-auto p-2.5 font-mono text-xs select-text">
                            <div className="table w-full">
                                {prettyLines.map((line, idx) => (
                                    <div key={idx} className="table-row leading-relaxed hover:bg-muted/20 transition-colors">
                                        <span className="table-cell pr-3 text-right text-muted-foreground select-none text-[11px] font-mono w-8 shrink-0">
                                            {idx + 1}
                                        </span>
                                        <span className="table-cell whitespace-pre break-all pl-1">
                                            {isValidJson ? highlightJsonLine(line, idx) : line}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </TabsContent>

                    {/* Tab: Raw */}
                    <TabsContent value="raw" className="flex-1 flex flex-col m-0 p-3 overflow-hidden data-[state=inactive]:hidden">
                        <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground mb-1.5 px-1 shrink-0 select-none">
                            <span>Length: {message.payload.length} characters</span>
                            <span>Bytes: {new TextEncoder().encode(message.payload).length} B</span>
                        </div>
                        <div className="flex-1 bg-card/60 border border-border rounded-md overflow-auto p-3 font-mono text-xs select-text">
                            <pre className={cn("leading-relaxed text-foreground font-mono", rawWrapLines ? "whitespace-pre-wrap break-all" : "whitespace-pre")}>
                                {message.payload}
                            </pre>
                        </div>
                    </TabsContent>

                    {/* Tab: Tree */}
                    <TabsContent value="tree" className="flex-1 flex flex-col m-0 overflow-hidden data-[state=inactive]:hidden">
                        {isValidJson ? (
                            <JsonTreeViewer data={parsedObject} className="flex-1" />
                        ) : (
                            <div className="p-6 text-center text-xs font-mono text-muted-foreground flex flex-col items-center justify-center h-full gap-2">
                                <Info className="w-6 h-6 text-muted-foreground/60 mb-1" />
                                <span className="font-semibold text-foreground">Tree View Unavailable</span>
                                <span className="text-[11px] max-w-xs">Payload is not valid JSON. You can inspect it in Pretty or Raw view.</span>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>

                {/* Footer Quick Actions */}
                <div className="p-3 border-t border-border bg-card/70 flex items-center justify-between gap-2 shrink-0 select-none">
                    <div className="flex items-center gap-1.5">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopyPayload}
                            className="h-7 px-2.5 text-xs font-mono gap-1.5 border-border hover:bg-accent cursor-pointer"
                        >
                            {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
                            <span>Copy Payload</span>
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopyTopic}
                            className="h-7 px-2.5 text-xs font-mono gap-1.5 border-border hover:bg-accent cursor-pointer"
                        >
                            {copiedTopic ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
                            <span>Copy Topic</span>
                        </Button>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <Button
                            size="sm"
                            onClick={handleLoadIntoPublisher}
                            className="h-7 px-3 text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-medium cursor-pointer shadow-sm"
                        >
                            <Send className="w-3.5 h-3.5" />
                            <span>Load into Publisher</span>
                        </Button>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    );
};

export default MessageDetailSheet;
