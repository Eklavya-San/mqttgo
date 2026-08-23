import React, { useState, useMemo } from 'react';
import { mqtt } from '../../wailsjs/go/models';
import { useMqttStore } from '../store/useMqttStore';
import landscapeLogo from '../assets/images/landscape_logo.png';
import ConnectionModal from './ConnectionModal';
import SubscribeModal from './SubscribeModal';
import TopicTree from './TopicTree';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
    Plus,
    Search,
    MoreVertical,
    Play,
    Power,
    Edit2,
    Copy,
    RotateCcw,
    Trash2,
    ServerOff,
    AlertCircle,
    ListTree,
    SlidersHorizontal,
    Pause,
    Layers,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

export const BrokerNavigationSidebar: React.FC = () => {
    const {
        connections,
        statuses,
        connectionErrors,
        setActiveConnection,
        activeConnectionId,
        connect,
        disconnect,
        addConnection,
        updateConnection,
        deleteConnection,
        clearMessages,
        messages,
        addSubscription,
        toggleSubscription,
        removeSubscription,
    } = useMqttStore();

    const [searchQuery, setSearchQuery] = useState('');
    const [isAddBrokerOpen, setIsAddBrokerOpen] = useState(false);
    const [editingConfig, setEditingConfig] = useState<mqtt.ConnectionConfig | null>(null);
    const [isSubscribeModalOpen, setIsSubscribeModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'topics' | 'subscriptions'>('topics');

    const activeConn = connections.find((c) => c.id === activeConnectionId);
    const subscriptions = activeConn?.subscriptions || [];

    // Filter connections based on search query
    const filteredConnections = useMemo(() => {
        if (!searchQuery.trim()) return connections;
        const q = searchQuery.toLowerCase();
        return connections.filter(
            (c) =>
                (c.name && c.name.toLowerCase().includes(q)) ||
                c.host.toLowerCase().includes(q) ||
                String(c.port).includes(q) ||
                (c.subscriptions && c.subscriptions.some((s) => s.topic.toLowerCase().includes(q)))
        );
    }, [connections, searchQuery]);

    const handleToggleConnect = (conn: mqtt.ConnectionConfig) => {
        if (statuses[conn.id] === 'CONNECTED') {
            disconnect(conn.id);
        } else {
            connect(conn);
        }
    };

    const handleDuplicate = (conn: mqtt.ConnectionConfig) => {
        const newId = Math.random().toString(36).substring(7);
        const duplicated = mqtt.ConnectionConfig.createFrom({
            ...conn,
            id: newId,
            name: `${conn.name || `${conn.host}:${conn.port}`} (Copy)`,
        });
        addConnection(duplicated);
        toast.success(`Duplicated broker connection "${duplicated.name}"`);
    };

    const handleDelete = (id: string, name: string) => {
        if (confirm(`Delete broker "${name}"?`)) {
            deleteConnection(id);
            toast.success("Broker deleted");
        }
    };

    const renderStatusBadge = (connId: string) => {
        const status = statuses[connId];
        const error = connectionErrors[connId];

        switch (status) {
            case 'CONNECTED':
                return (
                    <span className="flex items-center gap-1 text-[10px] font-mono font-medium text-emerald-500">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                        Live
                    </span>
                );
            case 'CONNECTING':
                return (
                    <span className="flex items-center gap-1 text-[10px] font-mono font-medium text-blue-500 animate-pulse">
                        <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                        Connecting
                    </span>
                );
            case 'ERROR':
                return (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span className="flex items-center gap-1 text-[10px] font-mono font-medium text-rose-500 cursor-help">
                                <AlertCircle className="w-3 h-3 shrink-0 text-rose-500" />
                                Error
                            </span>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="max-w-xs text-xs">
                            {error || "Connection failed. Check host, port, or network access."}
                        </TooltipContent>
                    </Tooltip>
                );
            default:
                return (
                    <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                        <span className="h-2 w-2 rounded-full border border-border bg-transparent shrink-0" />
                        Offline
                    </span>
                );
        }
    };

    return (
        <nav aria-label="Broker Navigation" className="bg-card text-card-foreground flex flex-col border-r border-border h-full w-full select-none overflow-hidden">
            {/* Header: Logo, Count, Add Button */}
            <div className="h-12 px-3 border-b border-border flex items-center justify-between shrink-0 bg-card/60">
                <div className="flex items-center gap-2 min-w-0">
                    <img src={landscapeLogo} alt="MQTTGO" className="h-5 w-auto max-w-[120px] object-contain shrink-0" />
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-mono shrink-0">
                        {connections.length}
                    </Badge>
                </div>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setIsAddBrokerOpen(true)}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                            aria-label="Add Broker"
                        >
                            <Plus className="w-4 h-4" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Add Broker</TooltipContent>
                </Tooltip>
            </div>

            {/* Search Bar */}
            <div className="p-2 border-b border-border bg-card/30 shrink-0">
                <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search brokers or topics..."
                        className="h-7 pl-8 pr-7 text-xs font-sans placeholder:text-muted-foreground bg-background/60 border-input"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            aria-label="Clear search"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    )}
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* 1. Broker List (Fixed / Collapsible Top Section) */}
                <div className="max-h-[45%] overflow-y-auto p-2 space-y-1 border-b border-border shrink-0">
                    {filteredConnections.length === 0 ? (
                        <div className="py-6 text-center flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
                            <ServerOff className="w-6 h-6 opacity-40 mb-1" />
                            <span className="text-xs font-medium text-foreground">
                                {searchQuery ? "No matching brokers" : "No brokers configured"}
                            </span>
                            {!searchQuery && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setIsAddBrokerOpen(true)}
                                    className="h-6 mt-1 text-[11px] gap-1"
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>Add Broker</span>
                                </Button>
                            )}
                        </div>
                    ) : (
                        filteredConnections.map((conn) => {
                            const isConnected = statuses[conn.id] === 'CONNECTED';
                            const isActive = activeConnectionId === conn.id;
                            const msgCount = messages[conn.id]?.length || 0;

                            return (
                                <div
                                    key={conn.id}
                                    onClick={() => setActiveConnection(conn.id)}
                                    className={cn(
                                        "group relative flex items-center justify-between rounded-md px-2.5 py-2 transition-colors cursor-pointer border",
                                        isActive
                                            ? "bg-accent text-accent-foreground border-border shadow-xs"
                                            : "hover:bg-accent/50 text-foreground border-transparent"
                                    )}
                                >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-1">
                                        <div className="flex flex-col min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-1">
                                                <span className="text-xs font-semibold text-foreground truncate">
                                                    {conn.name || `${conn.host}:${conn.port}`}
                                                </span>
                                                {renderStatusBadge(conn.id)}
                                            </div>
                                            <div className="flex items-center justify-between gap-2 mt-0.5">
                                                <span className="text-[11px] font-mono text-muted-foreground truncate">
                                                    {conn.host}:{conn.port}
                                                </span>
                                                {msgCount > 0 && (
                                                    <span className="text-[10px] font-mono text-muted-foreground">
                                                        {msgCount} msgs
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action dropdown */}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6 text-muted-foreground hover:text-foreground opacity-60 group-hover:opacity-100 data-[state=open]:opacity-100 shrink-0"
                                                onClick={(e) => e.stopPropagation()}
                                                aria-label="Broker options"
                                            >
                                                <MoreVertical className="h-3.5 w-3.5" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
                                            <DropdownMenuItem
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleToggleConnect(conn);
                                                }}
                                                className="cursor-pointer gap-2"
                                            >
                                                {isConnected ? (
                                                    <>
                                                        <Power className="h-3.5 w-3.5 text-rose-500" />
                                                        <span>Disconnect</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Play className="h-3.5 w-3.5 text-emerald-500" />
                                                        <span>Connect</span>
                                                    </>
                                                )}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setEditingConfig(conn);
                                                }}
                                                className="cursor-pointer gap-2"
                                            >
                                                <Edit2 className="h-3.5 w-3.5" />
                                                <span>Edit Configuration</span>
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDuplicate(conn);
                                                }}
                                                className="cursor-pointer gap-2"
                                            >
                                                <Copy className="h-3.5 w-3.5" />
                                                <span>Duplicate Broker</span>
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    clearMessages(conn.id);
                                                    toast.success("Buffer cleared");
                                                }}
                                                className="cursor-pointer gap-2"
                                            >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                <span>Clear Buffer</span>
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDelete(conn.id, conn.name || conn.host);
                                                }}
                                                className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                                <span>Delete Broker</span>
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* 2. Active Broker Topics & Subscriptions Section */}
                <div className="flex-1 flex flex-col overflow-hidden bg-card/20">
                    {/* Switcher Header */}
                    <div className="px-3 py-2 border-b border-border flex items-center justify-between shrink-0 bg-card/40">
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setActiveTab('topics')}
                                className={cn(
                                    "flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer",
                                    activeTab === 'topics'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <ListTree className="w-3.5 h-3.5" />
                                <span>Topic Tree</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('subscriptions')}
                                className={cn(
                                    "flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer",
                                    activeTab === 'subscriptions'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>Subscriptions</span>
                                {subscriptions.length > 0 && (
                                    <span className="text-[10px] font-mono px-1 rounded-full bg-muted text-muted-foreground">
                                        {subscriptions.length}
                                    </span>
                                )}
                            </button>
                        </div>

                        {activeTab === 'subscriptions' && activeConnectionId && (
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setIsSubscribeModalOpen(true)}
                                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
                                title="Add Subscription"
                            >
                                <Plus className="w-3.5 h-3.5" />
                            </Button>
                        )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-hidden flex flex-col">
                        {!activeConnectionId ? (
                            <div className="px-4 py-12 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                <Layers className="w-8 h-8 opacity-30 mb-1" />
                                <span className="text-xs font-medium text-foreground">No Broker Selected</span>
                                <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed">
                                    Select a broker above to view active topic trees and subscriptions
                                </p>
                            </div>
                        ) : activeTab === 'topics' ? (
                            <TopicTree className="flex-1" />
                        ) : (
                            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                                {subscriptions.length === 0 ? (
                                    <div className="px-4 py-8 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                        <span className="text-xs font-medium text-foreground">No Active Filters</span>
                                        <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed mb-1">
                                            Subscribe to MQTT topics to filter incoming messages
                                        </p>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setIsSubscribeModalOpen(true)}
                                            className="h-6 text-xs gap-1 font-medium"
                                        >
                                            <Plus className="w-3 h-3" />
                                            <span>Add Topic Filter</span>
                                        </Button>
                                    </div>
                                ) : (
                                    subscriptions.map((sub) => (
                                        <div
                                            key={sub.topic}
                                            className={cn(
                                                "group rounded-md p-2 border transition-all text-xs",
                                                sub.enabled
                                                    ? "bg-card border-border hover:border-border/80"
                                                    : "bg-muted/30 border-border/40 opacity-60"
                                            )}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex flex-col min-w-0 flex-1">
                                                    <span
                                                        className={cn(
                                                            "font-mono text-xs truncate font-semibold",
                                                            sub.enabled ? "text-foreground" : "text-muted-foreground"
                                                        )}
                                                        title={sub.topic}
                                                    >
                                                        {sub.topic}
                                                    </span>
                                                    <div className="flex items-center gap-2 mt-1">
                                                        <Badge
                                                            variant="outline"
                                                            className="h-4 px-1 text-[9px] font-mono border-border"
                                                        >
                                                            QoS {sub.qos}
                                                        </Badge>
                                                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                                            <span
                                                                className={cn(
                                                                    "w-1.5 h-1.5 rounded-full",
                                                                    sub.enabled ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"
                                                                )}
                                                            />
                                                            {sub.enabled ? 'Streaming' : 'Paused'}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            activeConnectionId &&
                                                            toggleSubscription(activeConnectionId, sub.topic)
                                                        }
                                                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                                        title={sub.enabled ? "Pause Subscription" : "Resume Subscription"}
                                                        aria-label={sub.enabled ? "Pause Subscription" : "Resume Subscription"}
                                                    >
                                                        {sub.enabled ? (
                                                            <Pause className="w-3.5 h-3.5 text-amber-500" />
                                                        ) : (
                                                            <Play className="w-3.5 h-3.5 text-emerald-500" />
                                                        )}
                                                    </Button>

                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() =>
                                                            activeConnectionId &&
                                                            removeSubscription(activeConnectionId, sub.topic)
                                                        }
                                                        className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                                        title="Unsubscribe"
                                                        aria-label="Unsubscribe"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Modals */}
            {isAddBrokerOpen && (
                <ConnectionModal
                    onClose={() => setIsAddBrokerOpen(false)}
                    onSave={(config) => addConnection(config)}
                />
            )}

            {editingConfig && (
                <ConnectionModal
                    onClose={() => setEditingConfig(null)}
                    initialConfig={editingConfig}
                    onSave={(config) => updateConnection(config)}
                />
            )}

            {isSubscribeModalOpen && activeConnectionId && (
                <SubscribeModal
                    onClose={() => setIsSubscribeModalOpen(false)}
                    onSave={(topic, qos) => {
                        addSubscription(activeConnectionId, topic, qos);
                        setIsSubscribeModalOpen(false);
                    }}
                />
            )}
        </nav>
    );
};

export default BrokerNavigationSidebar;
