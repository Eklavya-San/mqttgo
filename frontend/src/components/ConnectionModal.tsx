import React, { useState } from 'react';
import { mqtt } from '../../wailsjs/go/models';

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
            [name]: type === 'number' ? parseInt(value) : value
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
        <div className="fixed inset-0 bg-surface-container-lowest/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-surface-container border border-outline-variant/30 w-full max-w-lg shadow-2xl rounded-sm overflow-hidden flex flex-col max-h-[90vh]">
                <div className="bg-surface-container-high px-4 py-2 flex justify-between items-center border-b border-outline-variant/20 shrink-0">
                    <h3 className="text-xs font-black text-primary font-headline tracking-widest uppercase">
                        {isEditing ? 'Edit Connection' : 'Add New Connection'}
                    </h3>
                    <button onClick={onClose} className="material-symbols-outlined text-outline hover:text-white transition-colors">close</button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Broker Name</label>
                            <input 
                                name="name" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.name} 
                                onChange={handleChange} 
                                required 
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Protocol</label>
                            <select 
                                name="protocol" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors appearance-none" 
                                value={config.protocol} 
                                onChange={handleChange}
                            >
                                <option value="tcp">TCP</option>
                                <option value="tls">SSL/TLS</option>
                                <option value="ws">WS</option>
                                <option value="wss">WSS</option>
                            </select>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2 space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Host Address</label>
                            <input 
                                name="host" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.host} 
                                onChange={handleChange} 
                                required 
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Port</label>
                            <input 
                                name="port" 
                                type="number" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.port} 
                                onChange={handleChange} 
                                required 
                            />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-3">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Version</label>
                            <select 
                                name="version" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors appearance-none" 
                                value={config.version} 
                                onChange={handleChange}
                            >
                                <option value="3.1.1">3.1.1</option>
                                <option value="5.0">5.0</option>
                            </select>
                        </div>
                        <div className="col-span-2 space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Client ID</label>
                            <input 
                                name="clientId" 
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.clientId} 
                                onChange={handleChange} 
                                required 
                            />
                        </div>
                    </div>

                    {(config.protocol === 'tls' || config.protocol === 'wss') && (
                        <div className="space-y-3 p-3 bg-surface-container-lowest/50 rounded-sm border border-outline-variant/10">
                            <h4 className="text-[10px] font-black text-primary uppercase tracking-widest">TLS Configuration</h4>
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-outline uppercase tracking-wider">CA File Path</label>
                                <input 
                                    name="caFile" 
                                    placeholder="/path/to/ca.crt"
                                    className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-1.5 text-[11px] text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                    value={config.caFile} 
                                    onChange={handleChange} 
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-outline uppercase tracking-wider">Client Cert</label>
                                    <input 
                                        name="certFile" 
                                        placeholder="client.crt"
                                        className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-1.5 text-[11px] text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                        value={config.certFile} 
                                        onChange={handleChange} 
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-outline uppercase tracking-wider">Client Key</label>
                                    <input 
                                        name="keyFile" 
                                        placeholder="client.key"
                                        className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-1.5 text-[11px] text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                        value={config.keyFile} 
                                        onChange={handleChange} 
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {(config.protocol === 'ws' || config.protocol === 'wss') && (
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-outline uppercase tracking-wider">WS Path</label>
                            <input 
                                name="wsPath" 
                                placeholder="/mqtt"
                                className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-primary transition-colors" 
                                value={config.wsPath || '/mqtt'} 
                                onChange={handleChange} 
                            />
                        </div>
                    )}
                    
                    <div className="pt-4 flex justify-end gap-2 shrink-0">
                        <button 
                            type="button" 
                            className="px-4 py-2 text-xs font-bold text-outline hover:text-white transition-colors" 
                            onClick={onClose}
                        >
                            CANCEL
                        </button>
                        <button 
                            type="submit" 
                            className="bg-gradient-to-br from-primary to-primary-container text-on-primary font-bold text-xs px-4 py-2 rounded-sm active:scale-95 transition-all"
                        >
                            {isEditing ? 'UPDATE CONFIGURATION' : 'ESTABLISH CONNECTION'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ConnectionModal;
