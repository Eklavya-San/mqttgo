import React from 'react';
import { useMqttStore } from '../store/useMqttStore';

const ConnectionTable = () => {
    const { connections, statuses, setActiveConnection, activeConnectionId, connect, disconnect } = useMqttStore();

    const handleToggle = (e: React.MouseEvent, config: any) => {
        e.stopPropagation();
        if (statuses[config.id] === 'CONNECTED') {
            disconnect(config.id);
        } else {
            connect(config);
        }
    };

    return (
        <div className="flex-1 overflow-auto bg-surface-container">
            <table className="w-full border-collapse text-xs font-mono">
                <thead className="sticky top-0 bg-surface-container-high z-10 shadow-sm border-b border-outline-variant/20">
                    <tr className="text-left text-outline uppercase text-[10px]">
                        <th className="px-2 py-1 font-bold border-r border-outline-variant/10">Status</th>
                        <th className="px-2 py-1 font-bold border-r border-outline-variant/10">Broker Address</th>
                        <th className="px-2 py-1 font-bold border-r border-outline-variant/10">Client ID</th>
                        <th className="px-2 py-1 font-bold border-r border-outline-variant/10 text-right">Throughput</th>
                        <th className="px-2 py-1 font-bold border-r border-outline-variant/10 text-right">Msg Count</th>
                        <th className="px-2 py-1 font-bold border-r border-outline-variant/10 text-right">Latency</th>
                        <th className="px-2 py-1 font-bold text-center">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/5">
                    {connections.length === 0 && (
                        <tr>
                            <td colSpan={7} className="px-4 py-8 text-center text-outline-variant">
                                No nodes configured. Click "Connect" to add a broker.
                            </td>
                        </tr>
                    )}
                    {connections.map((conn, idx) => {
                        const isConnected = statuses[conn.id] === 'CONNECTED';
                        const isConnecting = statuses[conn.id] === 'CONNECTING';
                        const isError = statuses[conn.id] === 'ERROR';
                        const isActive = activeConnectionId === conn.id;

                        return (
                            <tr 
                                key={conn.id} 
                                className={`${idx % 2 === 0 ? 'bg-surface-container-low' : 'bg-surface-container'} hover:bg-surface-container-highest transition-colors group cursor-pointer ${isActive ? 'ring-1 ring-inset ring-primary/30' : ''}`}
                                onClick={() => setActiveConnection(conn.id)}
                            >
                                <td className="px-2 py-1">
                                    <span className={`flex items-center gap-1.5 font-bold ${isConnected ? 'text-secondary' : isError ? 'text-tertiary' : isConnecting ? 'text-primary' : 'text-outline'}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-secondary shadow-[0_0_8px_#4edea3]' : isError ? 'bg-tertiary' : isConnecting ? 'bg-primary animate-pulse' : 'bg-outline'}`}></span>
                                        {statuses[conn.id] || 'OFFLINE'}
                                    </span>
                                </td>
                                <td className="px-2 py-1 font-bold text-primary truncate max-w-[300px]" title={`${conn.protocol}://${conn.host}:${conn.port}`}>
                                    {conn.protocol}://{conn.host}:{conn.port}
                                </td>
                                <td className="px-2 py-1 text-on-surface-variant truncate max-w-[200px]" title={conn.clientId}>
                                    {conn.clientId}
                                </td>
                                <td className={`px-2 py-1 text-right font-bold ${isConnected ? 'text-secondary-fixed-dim' : 'text-outline-variant'}`}>
                                    {isConnected ? '142.5 kb/s' : '-- kb/s'}
                                </td>
                                <td className="px-2 py-1 text-right text-on-surface-variant">
                                    {isConnected ? '452,192' : '0'}
                                </td>
                                <td className={`px-2 py-1 text-right font-bold ${isConnected ? 'text-secondary' : isError ? 'text-tertiary' : 'text-outline'}`}>
                                    {isConnected ? '12ms' : isError ? 'ERR' : '--'}
                                </td>
                                <td className="px-2 py-1">
                                    <div className="flex justify-center gap-1">
                                        <button 
                                            className="material-symbols-outlined text-outline hover:text-primary transition-colors"
                                            onClick={(e) => handleToggle(e, conn)}
                                            title={isConnected ? "Disconnect" : "Connect"}
                                        >
                                            {isConnected ? 'power_settings_new' : 'play_arrow'}
                                        </button>
                                        <button className="material-symbols-outlined text-outline hover:text-primary transition-colors" title="Edit">edit</button>
                                        <button className="material-symbols-outlined text-outline hover:text-tertiary transition-colors" title="Delete">delete</button>
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

export default ConnectionTable;
