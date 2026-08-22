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

interface ConnectionModalProps {
    onClose: () => void;
    onSave: (config: mqtt.ConnectionConfig) => void;
    initialConfig?: mqtt.ConnectionConfig;
}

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

    const isEditing = !!initialConfig;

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

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="conn-name" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Broker Name
                            </label>
                            <input 
                                id="conn-name"
                                name="name" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.name || ''} 
                                onChange={handleChange} 
                                placeholder="e.g. Local Mosquitto"
                                required 
                                autoFocus
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="conn-protocol" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Protocol
                            </label>
                            <select 
                                id="conn-protocol"
                                name="protocol" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors appearance-none" 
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
                            <label htmlFor="conn-host" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Host Address
                            </label>
                            <input 
                                id="conn-host"
                                name="host" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.host || ''} 
                                onChange={handleChange} 
                                placeholder="localhost or broker.hivemq.com"
                                required 
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="conn-port" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Port
                            </label>
                            <input 
                                id="conn-port"
                                name="port" 
                                type="number" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.port ?? 1883} 
                                onChange={handleChange} 
                                required 
                            />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="conn-version" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                MQTT Version
                            </label>
                            <select 
                                id="conn-version"
                                name="version" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors appearance-none" 
                                value={config.version || '5.0'} 
                                onChange={handleChange}
                            >
                                <option value="3.1.1">3.1.1</option>
                                <option value="5.0">5.0</option>
                            </select>
                        </div>
                        <div className="col-span-2 space-y-1">
                            <label htmlFor="conn-client-id" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Client ID
                            </label>
                            <input 
                                id="conn-client-id"
                                name="clientId" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.clientId || ''} 
                                onChange={handleChange} 
                                placeholder="Unique client identifier"
                                required 
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label htmlFor="conn-username" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Username <span className="text-outline/60 text-[9px] lowercase font-normal">(optional)</span>
                            </label>
                            <input 
                                id="conn-username"
                                name="username" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.username || ''} 
                                onChange={handleChange} 
                                placeholder="Username"
                            />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="conn-password" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Password <span className="text-outline/60 text-[9px] lowercase font-normal">(optional)</span>
                            </label>
                            <input 
                                id="conn-password"
                                name="password" 
                                type="password" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.password || ''} 
                                onChange={handleChange} 
                                placeholder="••••••••"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 items-center">
                        <div className="space-y-1">
                            <label htmlFor="conn-keepalive" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                Keep Alive (seconds)
                            </label>
                            <input 
                                id="conn-keepalive"
                                name="keepAlive" 
                                type="number" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.keepAlive ?? 60} 
                                onChange={handleChange} 
                            />
                        </div>
                        <div className="flex items-center gap-2 pt-4">
                            <input 
                                id="conn-cleansession"
                                name="cleanSession" 
                                type="checkbox" 
                                className="h-4 w-4 rounded border-outline-variant/30 bg-surface-container-lowest text-primary focus:ring-primary focus:ring-offset-0 cursor-pointer accent-primary" 
                                checked={config.cleanSession ?? true} 
                                onChange={handleCheckboxChange} 
                            />
                            <label htmlFor="conn-cleansession" className="text-xs text-on-surface select-none cursor-pointer">
                                Clean Session / Clean Start
                            </label>
                        </div>
                    </div>

                    {(config.protocol === 'tls' || config.protocol === 'wss') && (
                        <div className="space-y-3 p-3 bg-surface-container-lowest/50 rounded-sm border border-outline-variant/10">
                            <div className="flex items-center justify-between">
                                <h4 className="text-[10px] font-black text-primary uppercase tracking-widest">TLS / SSL Configuration</h4>
                                <span className="text-[9px] text-outline font-mono">mTLS & CA Options</span>
                            </div>
                            <div className="space-y-1">
                                <label htmlFor="conn-ca-file" className="text-[9px] font-bold text-outline uppercase tracking-wider block">
                                    CA File Path
                                </label>
                                <input 
                                    id="conn-ca-file"
                                    name="caFile" 
                                    placeholder="/path/to/ca.crt"
                                    className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-1.5 text-[11px] text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                    value={config.caFile || ''} 
                                    onChange={handleChange} 
                                />
                                <p className="text-[9px] text-outline">
                                    Root Certificate Authority file for verifying custom or self-signed certificates.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                    <label htmlFor="conn-cert-file" className="text-[9px] font-bold text-outline uppercase tracking-wider block">
                                        Client Certificate
                                    </label>
                                    <input 
                                        id="conn-cert-file"
                                        name="certFile" 
                                        placeholder="/path/to/client.crt"
                                        className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-1.5 text-[11px] text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                        value={config.certFile || ''} 
                                        onChange={handleChange} 
                                    />
                                    <p className="text-[9px] text-outline">
                                        Client certificate for mutual TLS.
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="conn-key-file" className="text-[9px] font-bold text-outline uppercase tracking-wider block">
                                        Client Key
                                    </label>
                                    <input 
                                        id="conn-key-file"
                                        name="keyFile" 
                                        placeholder="/path/to/client.key"
                                        className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-1.5 text-[11px] text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                        value={config.keyFile || ''} 
                                        onChange={handleChange} 
                                    />
                                    <p className="text-[9px] text-outline">
                                        Client private key for mutual TLS.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {(config.protocol === 'ws' || config.protocol === 'wss') && (
                        <div className="space-y-1 p-3 bg-surface-container-lowest/50 rounded-sm border border-outline-variant/10">
                            <label htmlFor="conn-ws-path" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                                WebSocket Path
                            </label>
                            <input 
                                id="conn-ws-path"
                                name="wsPath" 
                                placeholder="/mqtt"
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.wsPath ?? '/mqtt'} 
                                onChange={handleChange} 
                            />
                            <p className="text-[9px] text-outline">
                                WebSocket endpoint path on the broker (e.g. <code className="text-primary font-mono">/mqtt</code> or <code className="text-primary font-mono">/ws</code>).
                            </p>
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
