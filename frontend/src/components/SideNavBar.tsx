import React, { useState } from 'react';
import { Cpu, Server, Globe } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useMqttStore } from '../store/useMqttStore';
import SubscribeModal from './SubscribeModal';

const SideNavBar = () => {
    const [isSubModalOpen, setIsSubModalOpen] = useState(false);
    const { activeConnectionId, addSubscription, currentView, setView } = useMqttStore();

    return (
        <aside className="bg-[#131b2e] flex flex-col items-center py-4 h-full w-16 shrink-0 z-40 border-r border-outline-variant/10 select-none">
            <div className="flex flex-col items-center gap-1 mb-8">
                <div className="w-10 h-10 bg-surface-container-highest rounded-lg flex items-center justify-center text-[#adc6ff] border border-primary/20 shadow-sm">
                    <Cpu className="w-5 h-5 text-[#adc6ff]" />
                </div>
                <span className="text-[10px] font-bold text-[#adc6ff] font-headline uppercase leading-none mt-1">MQTT_ENG</span>
            </div>
            
            <div className="flex flex-col gap-6 w-full items-center">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button 
                            onClick={() => setView('connections')}
                            aria-label="Brokers View"
                            className={`group flex flex-col items-center cursor-pointer transition-all ${currentView === 'connections' ? 'text-[#4edea3] bg-[#171f33] border-r-2 border-[#4edea3] w-16 py-2 scale-95' : 'text-[#424754] hover:text-[#adc6ff]'}`}
                        >
                            <Server className="w-5 h-5 mb-1" />
                            <span className="text-[10px] font-medium font-body uppercase tracking-tighter">Broker</span>
                        </button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                        Brokers View
                    </TooltipContent>
                </Tooltip>

                <Tooltip>
                    <TooltipTrigger asChild>
                        <button 
                            onClick={() => setView('global')}
                            aria-label="Global Stream"
                            className={`group flex flex-col items-center cursor-pointer transition-all ${currentView === 'global' ? 'text-[#4edea3] bg-[#171f33] border-r-2 border-[#4edea3] w-16 py-2 scale-95' : 'text-[#424754] hover:text-[#adc6ff]'}`}
                        >
                            <Globe className="w-5 h-5 mb-1" />
                            <span className="text-[10px] font-medium font-body uppercase tracking-tighter">Global</span>
                        </button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                        Global Stream
                    </TooltipContent>
                </Tooltip>
            </div>
            
            <div className="mt-auto flex flex-col gap-4 pb-4 items-center">
            </div>

            {isSubModalOpen && activeConnectionId && (
                <SubscribeModal 
                    onClose={() => setIsSubModalOpen(false)} 
                    onSave={(topic, qos) => {
                        addSubscription(activeConnectionId, topic, qos);
                        setIsSubModalOpen(false);
                    }} 
                />
            )}
        </aside>
    );
};

export default SideNavBar;
