import React, { useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import SubscribeModal from './SubscribeModal';
import TopicTree from './TopicTree';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
    Plus,
    Pause,
    Play,
    Trash2,
    Hash,
    Layers,
    ListTree,
    SlidersHorizontal,
} from 'lucide-react';

const SubscriptionSidebar: React.FC = () => {
    const {
        connections,
        activeConnectionId,
        addSubscription,
        toggleSubscription,
        removeSubscription,
    } = useMqttStore();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'tree' | 'subscriptions'>('tree');

    const activeConn = connections.find((c) => c.id === activeConnectionId);
    const subscriptions = activeConn?.subscriptions || [];

    return (
        <section className="bg-card flex flex-col border-r border-border h-full w-full select-none overflow-hidden">
            {/* Header */}
            <div className="p-3 border-b border-border flex items-center justify-between shrink-0 bg-card/50">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                        Topics
                    </span>
                    <Badge variant="secondary" className="h-4 px-1 text-[9px] font-mono">
                        {subscriptions.length} subs
                    </Badge>
                </div>
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => activeConnectionId && setIsModalOpen(true)}
                    disabled={!activeConnectionId}
                    className="h-7 px-2 text-xs gap-1 font-medium border-border hover:bg-accent hover:text-accent-foreground"
                    title="Subscribe to new topic"
                >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Subscribe</span>
                </Button>
            </div>

            {/* View Switcher Tabs */}
            <div className="px-2 pt-2 pb-1 border-b border-border bg-card/30 shrink-0">
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-muted/40 rounded-md border border-border/50">
                    <button
                        type="button"
                        onClick={() => setActiveTab('tree')}
                        className={cn(
                            "flex items-center justify-center gap-1.5 py-1 px-2 text-[11px] font-medium rounded-sm transition-colors",
                            activeTab === 'tree'
                                ? "bg-background text-foreground shadow-sm font-semibold"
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
                            "flex items-center justify-center gap-1.5 py-1 px-2 text-[11px] font-medium rounded-sm transition-colors",
                            activeTab === 'subscriptions'
                                ? "bg-background text-foreground shadow-sm font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Subscriptions</span>
                        {subscriptions.length > 0 && (
                            <span className="text-[9px] font-mono px-1 rounded-full bg-muted text-muted-foreground">
                                {subscriptions.length}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-hidden flex flex-col">
                {activeTab === 'tree' ? (
                    <TopicTree className="flex-1" />
                ) : (
                    <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                        {!activeConnectionId ? (
                            <div className="px-4 py-12 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                <Layers className="w-8 h-8 opacity-30 mb-1" />
                                <span className="text-xs font-medium text-foreground">No Broker Selected</span>
                                <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed">
                                    Select a broker to view and manage subscriptions
                                </p>
                            </div>
                        ) : subscriptions.length === 0 ? (
                            <div className="px-4 py-12 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                <Hash className="w-8 h-8 opacity-30 mb-1" />
                                <span className="text-xs font-medium text-foreground">No Subscriptions</span>
                                <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed mb-2">
                                    Subscribe to MQTT topics to start listening to incoming messages
                                </p>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setIsModalOpen(true)}
                                    className="h-7 text-xs gap-1 font-medium"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add Topic Filter</span>
                                </Button>
                            </div>
                        ) : (
                            subscriptions.map((sub) => (
                                <div
                                    key={sub.topic}
                                    className={cn(
                                        "group rounded-md p-2.5 border transition-all text-xs",
                                        sub.enabled
                                            ? "bg-card/80 border-border hover:border-border/80"
                                            : "bg-muted/10 border-border/30 opacity-60"
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-2 mb-2">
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
                                                    className="h-4 px-1 text-[9px] font-mono border-border/60"
                                                >
                                                    QoS {sub.qos}
                                                </Badge>
                                                <span className="flex items-center gap-1 text-[9px] uppercase font-bold text-muted-foreground tracking-tight">
                                                    <span
                                                        className={cn(
                                                            "w-1.5 h-1.5 rounded-full",
                                                            sub.enabled ? "bg-emerald-500 animate-pulse" : "bg-zinc-600"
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
                                                title={sub.enabled ? "Pause Stream" : "Resume Stream"}
                                                aria-label={sub.enabled ? "Pause Stream" : "Resume Stream"}
                                            >
                                                {sub.enabled ? (
                                                    <Pause className="w-3.5 h-3.5 text-amber-400" />
                                                ) : (
                                                    <Play className="w-3.5 h-3.5 text-emerald-400" />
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

            {/* Modal */}
            {isModalOpen && activeConnectionId && (
                <SubscribeModal
                    onClose={() => setIsModalOpen(false)}
                    onSave={(topic, qos) => {
                        addSubscription(activeConnectionId, topic, qos);
                        setIsModalOpen(false);
                    }}
                />
            )}
        </section>
    );
};

export default SubscriptionSidebar;
