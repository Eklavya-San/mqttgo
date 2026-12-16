import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useMqttStore } from '../store/useMqttStore';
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
    rate: number;
    children: Record<string, TopicNode>;
    isSubscription?: boolean;
}

const formatRate = (rate: number): string => {
    if (rate >= 10) return `${Math.round(rate)} msg/s`;
    if (rate >= 1) return `${rate.toFixed(1)} msg/s`;
    return `${rate.toFixed(1)} msg/s`;
};

interface TreeNodeProps {
    node: TopicNode;
    depth?: number;
    expandedNodes: Record<string, boolean>;
    toggleExpand: (path: string) => void;
    selectedTopicFilter: string | null;
    onSelectTopic: (path: string) => void;
    searchQuery: string;
}

const TreeNode: React.FC<TreeNodeProps> = ({
    node,
    depth = 0,
    expandedNodes,
    toggleExpand,
    selectedTopicFilter,
    onSelectTopic,
    searchQuery,
}) => {
    const [copied, setCopied] = useState(false);
    const childKeys = Object.keys(node.children).sort();
    const hasChildren = childKeys.length > 0;
    const isExpanded = searchQuery.trim() !== '' ? true : (expandedNodes[node.fullPath] ?? true);
    const isSelected = selectedTopicFilter === node.fullPath;

    const handleCopy = (e: React.MouseEvent) => {
        e.stopPropagation();
        navigator.clipboard.writeText(node.fullPath);
        setCopied(true);
        toast.success(`Copied topic: ${node.fullPath}`);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div className="flex flex-col select-none">
            <div
                onClick={() => onSelectTopic(node.fullPath)}
                style={{ paddingLeft: `${depth * 14 + 6}px` }}
                className={cn(
                    "group relative flex items-center justify-between py-1.5 pr-2 rounded-md transition-colors cursor-pointer text-xs border border-transparent min-h-[28px]",
                    isSelected
                        ? "bg-primary/15 text-primary border-primary/30 font-medium"
                        : "hover:bg-accent/50 text-foreground"
                )}
                title={node.fullPath}
            >
                <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-1">
                    {/* Expand/Collapse Chevron */}
                    {hasChildren ? (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(node.fullPath);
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

                    {/* Folder / Hash Icon */}
                    {hasChildren ? (
                        isExpanded ? (
                            <FolderOpen className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        ) : (
                            <Folder className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        )
                    ) : (
                        <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    )}

                    {/* Topic Segment Name */}
                    <span className="font-mono text-[11px] truncate text-foreground" title={node.fullPath}>
                        {node.name}
                    </span>

                    {/* Subscription Tag */}
                    {node.isSubscription && (
                        <span className="text-[8px] font-mono uppercase px-1 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold shrink-0">
                            sub
                        </span>
                    )}
                </div>

                {/* Right side: real-time rate, copy button & message count */}
                <div className="flex items-center gap-1.5 shrink-0">
                    {node.rate > 0 && (
                        <span
                            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-mono font-medium text-emerald-500 shrink-0"
                            title={`${node.rate >= 10 ? Math.round(node.rate) : node.rate.toFixed(1)} msg/s`}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                            <span>{formatRate(node.rate)}</span>
                        </span>
                    )}

                    <button
                        type="button"
                        onClick={handleCopy}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-muted-foreground hover:text-foreground transition-opacity cursor-pointer"
                        title="Copy full topic path"
                        aria-label="Copy topic"
                    >
                        {copied ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                            <Copy className="w-3 h-3" />
                        )}
                    </button>

                    <Badge
                        variant="outline"
                        className={cn(
                            "h-4 min-w-[20px] px-1 py-0 text-[9px] font-mono justify-center font-semibold",
                            node.count > 0
                                ? "text-primary border-primary/30 bg-primary/10"
                                : "text-muted-foreground/50 border-border/40 bg-muted/20"
                        )}
                    >
                        {node.count}
                    </Badge>
                </div>
            </div>

            {/* Render children if expanded */}
            {hasChildren && isExpanded && (
                <div className="flex flex-col">
                    {childKeys.map((key) => (
                        <TreeNode
                            key={node.children[key].fullPath}
                            node={node.children[key]}
                            depth={depth + 1}
                            expandedNodes={expandedNodes}
                            toggleExpand={toggleExpand}
                            selectedTopicFilter={selectedTopicFilter}
                            onSelectTopic={onSelectTopic}
                            searchQuery={searchQuery}
                        />
                    ))}
                </div>
            )}
        </div>
    );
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

    const [searchQuery, setSearchQuery] = useState('');
    const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});

    // Sliding window timer for dynamic real-time throughput decay
    const [now, setNow] = useState(() => Date.now());

    const activeConn = connections.find((c) => c.id === activeConnectionId);
    const activeMessages = activeConnectionId ? messages[activeConnectionId] || [] : [];
    const newestMessageTime = activeMessages.reduce((acc, m) => {
        if (!m || !m.timestamp) return acc;
        const t = new Date(m.timestamp).getTime();
        return t > acc ? t : acc;
    }, 0);

    // Only tick while messages are recent (last 15s); stop the timer when idle
    useEffect(() => {
        if (activeMessages.length === 0 || Date.now() - newestMessageTime > 15000) {
            setNow(Date.now());
            return;
        }
        const interval = setInterval(() => {
            const t = Date.now();
            setNow(t);
            if (t - newestMessageTime > 15000) {
                clearInterval(interval);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [activeMessages.length, newestMessageTime]);
    const subscriptions = activeConn?.subscriptions || [];

    // Aggregate message counts per topic string
    const topicCounts = useMemo(() => {
        const counts = new Map<string, number>();
        if (!activeConnectionId) return counts;

        const msgs = isReplaying[activeConnectionId]
            ? (replayMessages[activeConnectionId] || [])
            : (messages[activeConnectionId] || []);

        for (const msg of msgs) {
            if (msg && msg.topic) {
                counts.set(msg.topic, (counts.get(msg.topic) || 0) + 1);
            }
        }
        return counts;
    }, [activeConnectionId, messages, replayMessages, isReplaying]);

    // Aggregate real-time message frequency (msg/s) per topic over a sliding 5s window
    const topicRates = useMemo(() => {
        const countsInWindow = new Map<string, number>();
        if (!activeConnectionId) return new Map<string, number>();

        const msgs = isReplaying[activeConnectionId]
            ? (replayMessages[activeConnectionId] || [])
            : (messages[activeConnectionId] || []);

        const windowSec = 5;
        const windowMs = windowSec * 1000;

        for (const msg of msgs) {
            if (!msg || !msg.topic || !msg.timestamp) continue;
            const msgTime = new Date(msg.timestamp).getTime();
            if (now - msgTime <= windowMs) {
                countsInWindow.set(msg.topic, (countsInWindow.get(msg.topic) || 0) + 1);
            }
        }

        const rates = new Map<string, number>();
        for (const [topic, count] of countsInWindow.entries()) {
            rates.set(topic, count / windowSec);
        }
        return rates;
    }, [activeConnectionId, messages, replayMessages, isReplaying, now]);

    // Build the hierarchical topic tree
    const rootTree = useMemo(() => {
        const root: TopicNode = {
            name: 'root',
            fullPath: '',
            count: 0,
            rate: 0,
            children: {},
        };

        const subscriptionSet = new Set(subscriptions.map((s) => s.topic));

        // 1. Insert subscription topic paths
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
                        rate: 0,
                        children: {},
                        isSubscription: subscriptionSet.has(currentPath),
                    };
                } else if (subscriptionSet.has(currentPath)) {
                    current.children[part].isSubscription = true;
                }
                current = current.children[part];
            }
        }

        // 2. Insert message topics and accumulate counts & rates
        for (const [topic, count] of topicCounts.entries()) {
            if (!topic) continue;
            root.count += count;
            const rate = topicRates.get(topic) || 0;
            root.rate += rate;
            const parts = topic.split('/');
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
                        rate: 0,
                        children: {},
                        isSubscription: subscriptionSet.has(currentPath),
                    };
                }
                current = current.children[part];
                current.count += count;
                current.rate += rate;
            }
        }

        return root;
    }, [subscriptions, topicCounts, topicRates]);

    // Recursive search filter function
    const filterTree = useCallback((node: TopicNode, query: string): TopicNode | null => {
        if (!query.trim()) return node;
        const q = query.trim().toLowerCase();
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
    }, []);

    const displayedTree = useMemo(() => {
        return filterTree(rootTree, searchQuery);
    }, [rootTree, searchQuery, filterTree]);

    const toggleExpand = (path: string) => {
        setExpandedNodes((prev) => ({
            ...prev,
            [path]: !(prev[path] ?? true),
        }));
    };

    const handleSelectTopic = (path: string) => {
        if (selectedTopicFilter === path) {
            setSelectedTopicFilter(null);
        } else {
            setSelectedTopicFilter(path);
        }
    };

    const handleExpandAll = () => {
        const newExpanded: Record<string, boolean> = {};
        const expandRecursive = (node: TopicNode) => {
            if (node.fullPath) {
                newExpanded[node.fullPath] = true;
            }
            Object.values(node.children).forEach(expandRecursive);
        };
        expandRecursive(rootTree);
        setExpandedNodes(newExpanded);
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
        setExpandedNodes(newExpanded);
    };

    const topLevelKeys = displayedTree ? Object.keys(displayedTree.children).sort() : [];
    const hasAnyTopics = topLevelKeys.length > 0;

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
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="⌕ Filter topics..."
                        className="w-full bg-background border border-input rounded-md pl-8 pr-7 py-1 text-xs text-foreground placeholder:text-muted-foreground/60 font-mono focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                            aria-label="Clear topic search"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex items-center justify-between text-[10px] text-muted-foreground px-0.5">
                    <div className="flex items-center gap-1.5">
                        <span className="font-mono">{topicCounts.size} active topics</span>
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
                        {rootTree.rate > 0 && (
                            <span
                                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-mono text-emerald-400 font-medium shrink-0"
                                title={`${rootTree.rate >= 10 ? Math.round(rootTree.rate) : rootTree.rate.toFixed(1)} msg/s total`}
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                <span>{formatRate(rootTree.rate)}</span>
                            </span>
                        )}
                        <Badge
                            variant="outline"
                            className="h-4 px-1 py-0 text-[9px] font-mono text-primary border-primary/30 bg-primary/10"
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

            {/* Tree Items List */}
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {!hasAnyTopics ? (
                    <div className="px-3 py-10 text-center flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
                        <Hash className="w-6 h-6 opacity-30 mb-1" />
                        <span className="text-xs font-medium text-foreground">
                            {searchQuery ? "No matching topics" : "No topics discovered yet"}
                        </span>
                        <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed">
                            {searchQuery
                                ? `No topics match "${searchQuery}"`
                                : "Subscribed topics and received messages will form the hierarchy here"}
                        </p>
                    </div>
                ) : (
                    topLevelKeys.map((key) => (
                        <TreeNode
                            key={displayedTree!.children[key].fullPath}
                            node={displayedTree!.children[key]}
                            depth={0}
                            expandedNodes={expandedNodes}
                            toggleExpand={toggleExpand}
                            selectedTopicFilter={selectedTopicFilter}
                            onSelectTopic={handleSelectTopic}
                            searchQuery={searchQuery}
                        />
                    ))
                )}
            </div>
        </div>
    );
};

export default TopicTree;
