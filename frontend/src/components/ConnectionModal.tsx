import React, { useState } from 'react';
import { mqtt } from '../../wailsjs/go/models';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Zap } from 'lucide-react';

interface ConnectionModalProps {
    onClose: () => void;
    onSave: (config: mqtt.ConnectionConfig) => void;
    initialConfig?: mqtt.ConnectionConfig;
}

interface SandboxPreset {
    name: string;
    host: string;
    port: number;
    protocol: 'tcp' | 'tls' | 'ws' | 'wss';
    description: string;
}

const PRESETS: SandboxPreset[] = [
    { name: 'Localhost', host: 'localhost', port: 1883, protocol: 'tcp', description: 'Local Mosquitto / EMQX' },
    { name: 'HiveMQ Public', host: 'broker.hivemq.com', port: 1883, protocol: 'tcp', description: 'Public sandbox' },
    { name: 'EMQX Public', host: 'broker.emqx.io', port: 1883, protocol: 'tcp', description: 'Public sandbox' },
    { name: 'Mosquitto Test', host: 'test.mosquitto.org', port: 1883, protocol: 'tcp', description: 'Eclipse test broker' },
];

const ConnectionModal: React.FC<ConnectionModalProps> = ({ onClose, onSave, initialConfig }) => {
    const [config, setConfig] = useState<Partial<mqtt.ConnectionConfig>>(initialConfig || {
        name: 'New Broker',
        host: 'localhost',
        port: 1883,
        protocol: 'tcp',
        clientId: `mqttgo_${Math.random().toString(36).substring(7)}`,
        keepAlive: 60,
        cleanSession: true,
        version: '5.0',
    });
    const [alpnInput, setAlpnInput] = useState((initialConfig?.alpnProtocols || []).join(', '));

    const isEditing = !!initialConfig;

    const handleApplyPreset = (preset: SandboxPreset) => {
        setConfig(prev => ({
            ...prev,
            name: preset.name,
            host: preset.host,
            port: preset.port,
            protocol: preset.protocol,
            clientId: `mqttgo_${Math.random().toString(36).substring(7)}`,
        }));
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        setConfig(prev => ({
            ...prev,
            [name]: type === 'number' ? parseInt(value) || 0 : value
        }));
    };

    const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, checked } = e.target;
        setConfig(prev => ({ ...prev, [name]: checked }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const id = initialConfig?.id || Math.random().toString(36).substring(7);
        onSave({ ...config, id } as mqtt.ConnectionConfig);
        onClose();
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{isEditing ? 'Edit Connection' : 'Add New Connection'}</DialogTitle>
                    <DialogDescription>
                        {isEditing
                            ? 'Modify connection parameters and security credentials for this MQTT broker.'
                            : 'Configure broker parameters, protocol, credentials, and security options.'}
                    </DialogDescription>
                </DialogHeader>

                {!isEditing && (
                    <div className="space-y-1.5 p-3 rounded-lg border border-border bg-card/60">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <Zap className="w-3.5 h-3.5 text-amber-500" />
                            <span>Quick Presets</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                            {PRESETS.map((p) => (
                                <button
                                    key={p.name}
                                    type="button"
                                    onClick={() => handleApplyPreset(p)}
                                    className="px-2 py-1 text-xs font-medium rounded-md border border-border bg-background hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer text-left"
                                >
                                    <span className="font-semibold">{p.name}</span>
                                    <span className="text-[10px] text-muted-foreground ml-1.5 font-mono">{p.host}:{p.port}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="conn-name" className="text-xs font-medium text-foreground block">
                                Broker Name
                            </label>
                            <Input 
                                id="conn-name"
                                name="name" 
                                className="text-xs font-mono" 
                                value={config.name || ''} 
                                onChange={handleChange} 
                                placeholder="e.g. Local Mosquitto"
                                required 
                                autoFocus
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="conn-protocol" className="text-xs font-medium text-foreground block">
                                Protocol
                            </label>
                            <select 
                                id="conn-protocol"
                                name="protocol" 
                                className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-ring" 
                                value={config.protocol || 'tcp'} 
                                onChange={handleChange}
                            >
                                <option value="tcp">TCP</option>
                                <option value="tls">SSL/TLS</option>
                                <option value="ws">WS (WebSocket)</option>
                                <option value="wss">WSS (Secure WebSocket)</option>
                            </select>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2 space-y-1">
                            <label htmlFor="conn-host" className="text-xs font-medium text-foreground block">
                                Host Address
                            </label>
                            <Input 
                                id="conn-host"
                                name="host" 
                                className="text-xs font-mono" 
                                value={config.host || ''} 
                                onChange={handleChange} 
                                placeholder="localhost or broker.hivemq.com"
                                required 
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="conn-port" className="text-xs font-medium text-foreground block">
                                Port
                            </label>
                            <Input 
                                id="conn-port"
                                name="port" 
                                type="number" 
                                className="text-xs font-mono" 
                                value={config.port ?? 1883} 
                                onChange={handleChange} 
                                required 
                            />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="conn-version" className="text-xs font-medium text-foreground block">
                                MQTT Version
                            </label>
                            <select 
                                id="conn-version"
                                name="version" 
                                className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-ring" 
                                value={config.version || '5.0'} 
                                onChange={handleChange}
                            >
                                <option value="3.1.1">3.1.1</option>
                                <option value="5.0">5.0</option>
                            </select>
                        </div>
                        <div className="col-span-2 space-y-1">
                            <label htmlFor="conn-client-id" className="text-xs font-medium text-foreground block">
                                Client ID
                            </label>
                            <Input 
                                id="conn-client-id"
                                name="clientId" 
                                className="text-xs font-mono" 
                                value={config.clientId || ''} 
                                onChange={handleChange} 
                                placeholder="Unique client identifier"
                                required 
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="conn-username" className="text-xs font-medium text-foreground block">
                                Username <span className="text-muted-foreground text-[10px] font-normal">(optional)</span>
                            </label>
                            <Input 
                                id="conn-username"
                                name="username" 
                                className="text-xs font-mono" 
                                value={config.username || ''} 
                                onChange={handleChange} 
                                placeholder="Username"
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="conn-password" className="text-xs font-medium text-foreground block">
                                Password <span className="text-muted-foreground text-[10px] font-normal">(optional)</span>
                            </label>
                            <Input 
                                id="conn-password"
                                name="password" 
                                type="password" 
                                className="text-xs font-mono" 
                                value={config.password || ''} 
                                onChange={handleChange} 
                                placeholder="••••••••"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 items-center">
                        <div className="space-y-1">
                            <label htmlFor="conn-keepalive" className="text-xs font-medium text-foreground block">
                                Keep Alive (seconds)
                            </label>
                            <Input 
                                id="conn-keepalive"
                                name="keepAlive" 
                                type="number" 
                                className="text-xs font-mono" 
                                value={config.keepAlive ?? 60} 
                                onChange={handleChange} 
                            />
                        </div>
                        <div className="flex items-center gap-2 pt-4">
                            <input 
                                id="conn-cleansession"
                                name="cleanSession" 
                                type="checkbox" 
                                className="h-4 w-4 rounded border-border bg-background text-primary focus:ring-ring cursor-pointer" 
                                checked={config.cleanSession ?? true} 
                                onChange={handleCheckboxChange} 
                            />
                            <label htmlFor="conn-cleansession" className="text-xs text-foreground select-none cursor-pointer">
                                Clean Session / Clean Start
                            </label>
                        </div>
                    </div>

                    {(config.protocol === 'tls' || config.protocol === 'wss') && (
                        <div className="space-y-3 p-3 bg-muted/40 rounded-lg border border-border">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-semibold text-foreground">TLS / SSL Configuration</h4>
                                <span className="text-[10px] text-muted-foreground font-mono">mTLS & CA Options</span>
                            </div>
                            <div className="space-y-1">
                                <label htmlFor="conn-ca-file" className="text-xs font-medium text-foreground block">
                                    CA File Path
                                </label>
                                <Input 
                                    id="conn-ca-file"
                                    name="caFile" 
                                    placeholder="/path/to/ca.crt"
                                    className="text-xs font-mono" 
                                    value={config.caFile || ''} 
                                    onChange={handleChange} 
                                />
                                <p className="text-[10px] text-muted-foreground">
                                    Root Certificate Authority file for verifying custom or self-signed certificates.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                    <label htmlFor="conn-cert-file" className="text-xs font-medium text-foreground block">
                                        Client Certificate
                                    </label>
                                    <Input 
                                        id="conn-cert-file"
                                        name="certFile" 
                                        placeholder="/path/to/client.crt"
                                        className="text-xs font-mono" 
                                        value={config.certFile || ''} 
                                        onChange={handleChange} 
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="conn-key-file" className="text-xs font-medium text-foreground block">
                                        Client Key
                                    </label>
                                    <Input 
                                        id="conn-key-file"
                                        name="keyFile" 
                                        placeholder="/path/to/client.key"
                                        className="text-xs font-mono" 
                                        value={config.keyFile || ''} 
                                        onChange={handleChange} 
                                    />
                                </div>
                            </div>
                            <div className="space-y-2 pt-2 border-t border-border/50">
                                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <input
                                        type="checkbox"
                                        checked={!!config.insecureSkipVerify}
                                        onChange={(e) => setConfig(prev => ({ ...prev, insecureSkipVerify: e.target.checked }))}
                                    />
                                    Skip TLS certificate verification (InsecureSkipVerify)
                                </label>
                                <div>
                                    <label className="text-xs text-muted-foreground">ALPN Protocols (comma-separated)</label>
                                    <Input
                                        value={alpnInput}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setAlpnInput(val);
                                            const list = val.split(',').map(s => s.trim()).filter(Boolean);
                                            setConfig(prev => ({ ...prev, alpnProtocols: list }));
                                        }}
                                        placeholder="mqtt, x-amzn-mqtt-ca"
                                        className="mt-1 h-8 text-xs font-mono"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {(config.protocol === 'ws' || config.protocol === 'wss') && (
                        <div className="space-y-1 p-3 bg-muted/40 rounded-lg border border-border">
                            <label htmlFor="conn-ws-path" className="text-xs font-medium text-foreground block">
                                WebSocket Path
                            </label>
                            <Input 
                                id="conn-ws-path"
                                name="wsPath" 
                                placeholder="/mqtt"
                                className="text-xs font-mono" 
                                value={config.wsPath ?? '/mqtt'} 
                                onChange={handleChange} 
                            />
                        </div>
                    )}
                    
                    <DialogFooter className="pt-4 flex justify-end gap-2 shrink-0">
                        <Button 
                            type="button" 
                            variant="outline" 
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button 
                            type="submit"
                        >
                            {isEditing ? 'Update Configuration' : 'Establish Connection'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default ConnectionModal;
