import React, { useState } from 'react';
import { mqtt } from '../../wailsjs/go/models';
import { useMqttStore } from '../store/useMqttStore';
import ConnectionModal from './ConnectionModal';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
    Plus,
    MoreVertical,
    Play,
    Power,
    Edit2,
    Copy,
    RotateCcw,
    Trash2,
    ServerOff,
} from 'lucide-react';

const ConnectionSidebar: React.FC = () => {
    const {
        connections,
        statuses,
        setActiveConnection,
        activeConnectionId,
        connect,
        disconnect,
        addConnection,
        updateConnection,
        deleteConnection,
        clearMessages,
    } = useMqttStore();

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingConfig, setEditingConfig] = useState<mqtt.ConnectionConfig | null>(null);

    const handleToggle = (conn: mqtt.ConnectionConfig) => {
        if (statuses[conn.id] === 'CONNECTED') {
            disconnect(conn.id);
        } else {
            connect(conn);
        }
    };

    const handleEdit = (conn: mqtt.ConnectionConfig) => {
        setEditingConfig(conn);
    };

    const handleDuplicate = (conn: mqtt.ConnectionConfig) => {
        const newId = Math.random().toString(36).substring(7);
        const duplicated = mqtt.ConnectionConfig.createFrom({
            ...conn,
            id: newId,
            name: `${conn.name || `${conn.host}:${conn.port}`} (Copy)`,
        });
        addConnection(duplicated);
    };

    const handleClearBuffer = (id: string) => {
        clearMessages(id);
    };

    const handleDelete = (id: string) => {
        if (confirm('Are you sure you want to delete this broker connection?')) {
            deleteConnection(id);
        }
    };

    const getStatusDot = (status?: string) => {
        switch (status) {
            case 'CONNECTED':
                return <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" title="Connected" />;
            case 'CONNECTING':
                return <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse shrink-0" title="Connecting" />;
            case 'ERROR':
                return <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" title="Error" />;
            default:
                return <span className="h-2 w-2 rounded-full border border-zinc-600 bg-transparent shrink-0" title="Offline" />;
        }
    };

    return (
        <div className="bg-card flex flex-col border-r border-border h-full w-full select-none overflow-hidden">
            {/* Header */}
            <div className="p-3 border-b border-border flex items-center justify-between shrink-0 bg-card/50">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground uppercase tracking-wider">Brokers</span>
                    <Badge variant="secondary" className="h-4 px-1 text-[9px] font-mono">
                        {connections.length}
                    </Badge>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsAddModalOpen(true)}
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title="Add New Broker"
                    aria-label="Add New Broker"
                >
                    <Plus className="w-4 h-4" />
                </Button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {connections.length === 0 && (
                    <div className="px-4 py-12 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground">
                        <ServerOff className="w-8 h-8 opacity-40 mb-1" />
                        <span className="text-xs font-medium text-foreground">No brokers configured</span>
                        <p className="text-[11px] text-muted-foreground max-w-[180px] leading-relaxed">
                            Click + to add a new MQTT broker connection
                        </p>
                    </div>
                )}

                {connections.map((conn) => {
                    const isConnected = statuses[conn.id] === 'CONNECTED';
                    const isActive = activeConnectionId === conn.id;
                    const status = statuses[conn.id];

                    return (
                        <div
                            key={conn.id}
                            onClick={() => setActiveConnection(conn.id)}
                            className={cn(
                                "group relative flex items-center justify-between rounded-md p-2.5 transition-colors cursor-pointer border border-transparent",
                                isActive
                                    ? "bg-accent/80 text-accent-foreground border-border"
                                    : "hover:bg-accent/40 text-foreground"
                            )}
                        >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                                {getStatusDot(status)}
                                <div className="flex flex-col min-w-0 flex-1">
                                    <span className="text-xs font-medium text-foreground truncate">
                                        {conn.name || `${conn.host}:${conn.port}`}
                                    </span>
                                    <span className="text-[11px] font-mono text-muted-foreground truncate">
                                        {conn.host}:{conn.port}
                                    </span>
                                </div>
                            </div>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 text-muted-foreground hover:text-foreground opacity-70 group-hover:opacity-100 data-[state=open]:opacity-100 shrink-0"
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label="Broker actions"
                                    >
                                        <MoreVertical className="h-3.5 w-3.5" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
                                    <DropdownMenuItem
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggle(conn);
                                        }}
                                        className="cursor-pointer gap-2"
                                    >
                                        {isConnected ? (
                                            <>
                                                <Power className="h-3.5 w-3.5 text-rose-400" />
                                                <span>Disconnect</span>
                                            </>
                                        ) : (
                                            <>
                                                <Play className="h-3.5 w-3.5 text-emerald-400" />
                                                <span>Connect</span>
                                            </>
                                        )}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleEdit(conn);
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
                                            handleClearBuffer(conn.id);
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
                                            handleDelete(conn.id);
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
                })}
            </div>

            {/* Modals */}
            {isAddModalOpen && (
                <ConnectionModal
                    onClose={() => setIsAddModalOpen(false)}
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
        </div>
    );
};

export default ConnectionSidebar;
