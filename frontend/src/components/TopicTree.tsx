import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { useMqttStore } from '../store/useMqttStore';
import { mqtt } from '../../wailsjs/go/models';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
    ChevronRight,
    ChevronDown,
    Folder,
    FolderOpen,
    Hash,
    Search,
    X,
    Layers,
    Copy,
    Check,
    ListFilter,
} from 'lucide-react';

export interface TopicNode {
    name: string;
    fullPath: string;
    count: number;
    timestamps: number[];
    children: Record<string, TopicNode>;
    isSubscription?: boolean;
}

interface FlatTreeNode {
    depth: number;
    node: TopicNode;
    fullPath: string;
    hasChildren: boolean;
    isExpanded: boolean;
}

const EMPTY_SUBSCRIPTIONS: mqtt.Subscription[] = [];

const formatRate = (rate: number): string => {
    if (rate >= 10) return `${Math.round(rate)} msg/s`;
    return `${rate.toFixed(1)} msg/s`;
};

const filterTree = (node: TopicNode, query: string): TopicNode | null => {
    const q = query.trim().toLowerCase();
    if (!q) return node;

    const selfMatches =
        node.name.toLowerCase().includes(q) ||
        node.fullPath.toLowerCase().includes(q);

    const filteredChildren: Record<string, TopicNode> = {};
    for (const [key, child] of Object.entries(node.children)) {
        const match = filterTree(child, query);
        if (match) {
            filteredChildren[key] = match;
        }
    }

    if (selfMatches || Object.keys(filteredChildren).length > 0) {
        return {
            ...node,
            children: filteredChildren,
        };
    }

    return null;
};

export const TopicTree: React.FC<{ className?: string }> = ({ className }) => {
    const {
        connections,
        activeConnectionId,
        messages,
        isReplaying,
        replayMessages,
        selectedTopicFilter,
        setSelectedTopicFilter,
    } = useMqttStore();

    const [searchTerm, setSearchTerm] = useState('');
    const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({});
    const [copiedPath, setCopiedPath] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());

    const activeConn = connections.find((c) => c.id === activeConnectionId);
    const subscriptions = activeConn?.subscriptions || EMPTY_SUBSCRIPTIONS;
    const activeMessages = useMemo(() => {
        if (!activeConnectionId) return [];
        return isReplaying[activeConnectionId]
            ? (replayMessages[activeConnectionId] || [])
            : (messages[activeConnectionId] || []);
    }, [activeConnectionId, isReplaying, replayMessages, messages]);

    const newestMessageTime = useMemo(() => {
        return activeMessages.reduce((acc, m) => {
            if (!m) return acc;
            const t = m.timestampMs ?? (m.timestamp ? new Date(m.timestamp).getTime() : 0);
            return !Number.isNaN(t) && t > acc ? t : acc;
        }, 0);
    }, [activeMessages]);

    const newestMessageTimeRef = useRef(newestMessageTime);
    newestMessageTimeRef.current = newestMessageTime;
    const hasRecentTraffic = activeMessages.length > 0 && Date.now() - newestMessageTime <= 15000;

    // Only tick while messages are recent (last 15s); stop the timer when idle
    useEffect(() => {
        if (!hasRecentTraffic) {
            setNow(Date.now());
            return;
        }
        setNow(Date.now());
        const interval = setInterval(() => {
            const t = Date.now();
            setNow(t);
            if (t - newestMessageTimeRef.current > 15000) {
                clearInterval(interval);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [hasRecentTraffic]);

    // Build topology, counts, and timestamps without rate tick dependency
    const rootTree = useMemo(() => {
        const root: TopicNode = {
            name: 'root',
            fullPath: '',
            count: 0,
            timestamps: [],
            children: {},
        };

        const subscriptionSet = new Set(subscriptions.map((s) => s.topic));

        for (const sub of subscriptions) {
            if (!sub.topic) continue;
            const parts = sub.topic.split('/');
            let current = root;
            let currentPath = '';

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                currentPath = i === 0 ? part : `${currentPath}/${part}`;
                if (!current.children[part]) {
                    current.children[part] = {
                        name: part || '/',
                        fullPath: currentPath,
                        count: 0,
                        timestamps: [],
                        children: {},
                        isSubscription: subscriptionSet.has(currentPath),
                    };
                } else if (subscriptionSet.has(currentPath)) {
                    current.children[part].isSubscription = true;
                }
                current = current.children[part];
            }
        }

        for (const msg of activeMessages) {
            if (!msg || !msg.topic) continue;
            const msgTime = msg.timestampMs ?? (msg.timestamp ? new Date(msg.timestamp).getTime() : 0);
            const validTime = !Number.isNaN(msgTime) && msgTime > 0 ? msgTime : 0;

            root.count += 1;
            if (validTime > 0) {
                root.timestamps.push(validTime);
            }

            const parts = msg.topic.split('/');
            let current = root;
            let currentPath = '';

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                currentPath = i === 0 ? part : `${currentPath}/${part}`;
                if (!current.children[part]) {
                    current.children[part] = {
                        name: part || '/',
                        fullPath: currentPath,
                        count: 0,
                        timestamps: [],
                        children: {},
                        isSubscription: subscriptionSet.has(currentPath),
                    };
                }
                current = current.children[part];
                current.count += 1;
                if (validTime > 0) {
                    current.timestamps.push(validTime);
                }
            }
        }

        return root;
    }, [activeMessages, subscriptions]);

    const activeTopicCount = useMemo(() => {
        const topics = new Set<string>();
        for (const msg of activeMessages) {
            if (msg && msg.topic) {
                topics.add(msg.topic);
            }
        }
        return topics.size;
    }, [activeMessages]);

    // Compute sliding 5s message rates on a separate memo keyed on [rootTree, now]
    const topicRates = useMemo(() => {
        const rates = new Map<string, number>();
        const windowSec = 5;
        const windowMs = windowSec * 1000;

        const visit = (node: TopicNode) => {
            if (node.timestamps.length > 0) {
                let countInWindow = 0;
                for (let i = 0; i < node.timestamps.length; i++) {
                    if (now - node.timestamps[i] <= windowMs) {
                        countInWindow++;
                    }
                }
                if (countInWindow > 0) {
                    rates.set(node.fullPath, countInWindow / windowSec);
                }
            }
            for (const child of Object.values(node.children)) {
                visit(child);
            }
        };

        visit(rootTree);
        return rates;
    }, [rootTree, now]);

    // Flatten visible tree nodes for virtualized rendering
    const visibleNodes = useMemo<FlatTreeNode[]>(() => {
        const trimmedQuery = searchTerm.trim();
        const isSearching = trimmedQuery !== '';
        const displayedRoot = isSearching ? filterTree(rootTree, trimmedQuery) : rootTree;
        if (!displayedRoot) return [];

        const result: FlatTreeNode[] = [];

        const flatten = (parent: TopicNode, depth: number) => {
            const childKeys = Object.keys(parent.children).sort();
            for (const key of childKeys) {
                const child = parent.children[key];
                const grandChildKeys = Object.keys(child.children);
                const hasChildren = grandChildKeys.length > 0;
                const isExpanded = isSearching ? true : (expandedPaths[child.fullPath] ?? true);

                result.push({
                    depth,
                    node: child,
                    fullPath: child.fullPath,
                    hasChildren,
                    isExpanded,
                });

                if (hasChildren && isExpanded) {
                    flatten(child, depth + 1);
                }
            }
        };

        flatten(displayedRoot, 0);
        return result;
    }, [rootTree, expandedPaths, searchTerm]);

    const toggleExpand = useCallback((path: string) => {
        setExpandedPaths((prev) => ({
            ...prev,
            [path]: !(prev[path] ?? true),
        }));
    }, []);

    const handleSelectTopic = useCallback((path: string) => {
        if (selectedTopicFilter === path) {
            setSelectedTopicFilter(null);
        } else {
            setSelectedTopicFilter(path);
        }
    }, [selectedTopicFilter, setSelectedTopicFilter]);

    const handleCopyTopic = useCallback((e: React.MouseEvent, fullPath: string) => {
        e.stopPropagation();
        navigator.clipboard.writeText(fullPath);
        setCopiedPath(fullPath);
        toast.success(`Copied topic: ${fullPath}`);
        setTimeout(() => {
            setCopiedPath((prev) => (prev === fullPath ? null : prev));
        }, 1500);
    }, []);

    const handleExpandAll = () => {
        const newExpanded: Record<string, boolean> = {};
        const expandRecursive = (node: TopicNode) => {
            if (node.fullPath) {
                newExpanded[node.fullPath] = true;
            }
            Object.values(node.children).forEach(expandRecursive);
        };
        expandRecursive(rootTree);
        setExpandedPaths(newExpanded);
    };

    const handleCollapseAll = () => {
        const newExpanded: Record<string, boolean> = {};
        const collapseRecursive = (node: TopicNode) => {
            if (node.fullPath) {
                newExpanded[node.fullPath] = false;
            }
            Object.values(node.children).forEach(collapseRecursive);
        };
        collapseRecursive(rootTree);
        setExpandedPaths(newExpanded);
    };

    const totalRate = topicRates.get('') || 0;

    if (!activeConnectionId) {
        return (
            <div className={cn("flex flex-col items-center justify-center p-6 text-center text-muted-foreground", className)}>
                <Layers className="w-8 h-8 opacity-30 mb-2" />
                <span className="text-xs font-medium text-foreground">No Broker Active</span>
                <p className="text-[11px] text-muted-foreground max-w-[180px] mt-1 leading-relaxed">
                    Select a broker to explore topic hierarchies
                </p>
            </div>
        );
    }

    return (
        <div className={cn("flex flex-col h-full overflow-hidden select-none", className)}>
            {/* Search and Control Bar */}
            <div className="p-2 space-y-1.5 border-b border-border bg-card/40 shrink-0">
                <div className="relative flex items-center">
                    <Search className="absolute left-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="⌕ Filter topics..."
                        className="w-full bg-background border border-input rounded-md pl-8 pr-7 py-1 text-xs text-foreground placeholder:text-muted-foreground/60 font-mono focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => setSearchTerm('')}
                            className="absolute right-2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                            aria-label="Clear topic search"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex items-center justify-between text-[10px] text-muted-foreground px-0.5">
                    <div className="flex items-center gap-1.5">
                        <span className="font-mono tabular-nums">{activeTopicCount} active topics</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={handleExpandAll}
                            className="hover:text-foreground px-1 py-0.5 rounded hover:bg-accent transition-colors"
                            title="Expand all topics"
                        >
                            Expand
                        </button>
                        <span>•</span>
                        <button
                            type="button"
                            onClick={handleCollapseAll}
                            className="hover:text-foreground px-1 py-0.5 rounded hover:bg-accent transition-colors"
                            title="Collapse all topics"
                        >
                            Collapse
                        </button>
                    </div>
                </div>
            </div>

            {/* "All Topics" / Active Filter Reset Bar */}
            <div className="px-2 py-1.5 border-b border-border bg-card/20 shrink-0">
                <div
                    onClick={() => setSelectedTopicFilter(null)}
                    className={cn(
                        "flex items-center justify-between p-1.5 rounded-md cursor-pointer text-xs transition-colors border",
                        selectedTopicFilter === null
                            ? "bg-accent/70 text-foreground border-border font-medium"
                            : "hover:bg-accent/40 text-muted-foreground border-transparent"
                    )}
                >
                    <div className="flex items-center gap-1.5 min-w-0">
                        <ListFilter className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="font-mono text-xs">All Topics</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        {totalRate > 0 && (
                            <span
                                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium shrink-0"
                                title={`${totalRate >= 10 ? Math.round(totalRate) : totalRate.toFixed(1)} msg/s total`}
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
                                <span>{formatRate(totalRate)}</span>
                            </span>
                        )}
                        <Badge
                            variant="outline"
                            className="h-4 px-1 py-0 text-[9px] font-mono tabular-nums text-primary border-primary/30 bg-primary/10"
                        >
                            {rootTree.count}
                        </Badge>
                    </div>
                </div>

                {selectedTopicFilter && (
                    <div className="mt-1.5 flex items-center justify-between px-2 py-1 bg-primary/10 border border-primary/25 rounded-md text-[11px] text-primary">
                        <div className="flex items-center gap-1 min-w-0 flex-1 mr-1">
                            <span className="text-[9px] uppercase font-bold text-muted-foreground tracking-tight shrink-0">
                                Filter:
                            </span>
                            <span className="font-mono font-semibold truncate" title={selectedTopicFilter}>
                                {selectedTopicFilter}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSelectedTopicFilter(null)}
                            className="text-primary hover:text-foreground text-xs font-bold px-1 rounded hover:bg-primary/20 shrink-0"
                            title="Reset topic filter to all"
                        >
                            ✕
                        </button>
                    </div>
                )}
            </div>

            {/* Virtualized Tree Items List */}
            <div className="flex-1 min-h-0">
                {visibleNodes.length === 0 ? (
                    <div className="px-3 py-10 text-center flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
                        <Hash className="w-6 h-6 opacity-30 mb-1" />
                        <span className="text-xs font-medium text-foreground">
                            {searchTerm ? "No matching topics" : "No topics discovered yet"}
                        </span>
                        <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed">
                            {searchTerm
                                ? `No topics match "${searchTerm}"`
                                : "Subscribed topics and received messages will form the hierarchy here"}
                        </p>
                    </div>
                ) : (
                    <Virtuoso
                        className="h-full"
                        data={visibleNodes}
                        fixedItemHeight={28}
                        computeItemKey={(_, item) => item.fullPath}
                        itemContent={(_, item) => {
                            const { depth, node, fullPath, hasChildren, isExpanded } = item;
                            const isSelected = selectedTopicFilter === fullPath;
                            const rate = topicRates.get(fullPath) || 0;
                            const isCopied = copiedPath === fullPath;

                            return (
                                <div
                                    onClick={() => handleSelectTopic(fullPath)}
                                    style={{ paddingLeft: `${depth * 14 + 6}px` }}
                                    className={cn(
                                        "group relative mx-1.5 flex items-center justify-between pr-2 rounded-md transition-colors cursor-pointer text-xs border border-transparent h-7",
                                        isSelected
                                            ? "bg-primary/15 text-primary border-primary/30 font-medium"
                                            : "hover:bg-accent/50 text-foreground"
                                    )}
                                    title={fullPath}
                                >
                                    <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-1">
                                        {hasChildren ? (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggleExpand(fullPath);
                                                }}
                                                className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground shrink-0"
                                                aria-label={isExpanded ? "Collapse branch" : "Expand branch"}
                                            >
                                                {isExpanded ? (
                                                    <ChevronDown className="w-3.5 h-3.5" />
                                                ) : (
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                )}
                                            </button>
                                        ) : (
                                            <span className="w-3.5 h-3.5 inline-block shrink-0" />
                                        )}

                                        {hasChildren ? (
                                            isExpanded ? (
                                                <FolderOpen className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                            ) : (
                                                <Folder className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                            )
                                        ) : (
                                            <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        )}

                                        <span className="font-mono text-[11px] truncate text-foreground" title={fullPath}>
                                            {node.name}
                                        </span>

                                        {node.isSubscription && (
                                            <span className="text-[8px] font-mono uppercase px-1 py-0.2 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold shrink-0">
                                                sub
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {rate > 0 && (
                                            <span
                                                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400 shrink-0"
                                                title={`${rate >= 10 ? Math.round(rate) : rate.toFixed(1)} msg/s`}
                                            >
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse shrink-0" />
                                                <span>{formatRate(rate)}</span>
                                            </span>
                                        )}

                                        <button
                                            type="button"
                                            onClick={(e) => handleCopyTopic(e, fullPath)}
                                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-muted-foreground hover:text-foreground transition-opacity cursor-pointer"
                                            title="Copy full topic path"
                                            aria-label="Copy topic"
                                        >
                                            {isCopied ? (
                                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                            ) : (
                                                <Copy className="w-3 h-3" />
                                            )}
                                        </button>

                                        <Badge
                                            variant="outline"
                                            className={cn(
                                                "h-4 min-w-[20px] px-1 py-0 text-[9px] font-mono tabular-nums justify-center font-semibold",
                                                node.count > 0
                                                    ? "text-primary border-primary/30 bg-primary/10"
                                                    : "text-muted-foreground border-border/60 bg-muted/30"
                                            )}
                                        >
                                            {node.count}
                                        </Badge>
                                    </div>
                                </div>
                            );
                        }}
                    />
                )}
            </div>
        </div>
    );
};

export default TopicTree;
