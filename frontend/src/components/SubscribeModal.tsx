import React, { useState } from 'react';

interface SubscribeModalProps {
    onClose: () => void;
    onSave: (topic: string, qos: number) => void;
}

const SubscribeModal: React.FC<SubscribeModalProps> = ({ onClose, onSave }) => {
    const [topic, setTopic] = useState('');
    const [qos, setQos] = useState(1);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(topic, qos);
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-surface-container-lowest/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-surface-container border border-outline-variant/30 w-full max-w-sm shadow-2xl rounded-sm overflow-hidden flex flex-col">
                <div className="bg-surface-container-high px-4 py-2 flex justify-between items-center border-b border-outline-variant/20">
                    <h3 className="text-xs font-black text-tertiary font-headline tracking-widest uppercase">Target Topic Stream</h3>
                    <button onClick={onClose} className="material-symbols-outlined text-outline hover:text-white transition-colors">close</button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-4 space-y-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Topic Filter</label>
                        <input 
                            className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-tertiary transition-colors" 
                            value={topic} 
                            onChange={(e) => setTopic(e.target.value)} 
                            placeholder="e.g. factory/line4/#"
                            required 
                            autoFocus
                        />
                    </div>
                    
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-outline uppercase tracking-wider">Quality of Service (QoS)</label>
                        <select 
                            className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-tertiary transition-colors appearance-none" 
                            value={qos} 
                            onChange={(e) => setQos(parseInt(e.target.value))}
                        >
                            <option value={0}>0 - Minimal (At most once)</option>
                            <option value={1}>1 - Guaranteed (At least once)</option>
                            <option value={2}>2 - Precise (Exactly once)</option>
                        </select>
                    </div>
                    
                    <div className="pt-4 flex justify-end gap-2">
                        <button 
                            type="button" 
                            className="px-4 py-2 text-xs font-bold text-outline hover:text-white transition-colors" 
                            onClick={onClose}
                        >
                            CANCEL
                        </button>
                        <button 
                            type="submit" 
                            className="bg-gradient-to-br from-tertiary to-tertiary-container text-on-tertiary font-bold text-xs px-4 py-2 rounded-sm active:scale-95 transition-all"
                        >
                            ATTACH STREAM
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SubscribeModal;
