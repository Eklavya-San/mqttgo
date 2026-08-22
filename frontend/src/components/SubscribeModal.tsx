import React, { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface SubscribeModalProps {
    onClose: () => void;
    onSave: (topic: string, qos: number) => void;
}

const SubscribeModal: React.FC<SubscribeModalProps> = ({ onClose, onSave }) => {
    const [topic, setTopic] = useState('');
    const [qos, setQos] = useState(1);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(topic.trim(), qos);
        onClose();
    };

    return (
        <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle className="text-tertiary">Target Topic Stream</DialogTitle>
                    <DialogDescription>
                        Subscribe to an MQTT topic filter with a selected Quality of Service level.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1">
                        <label htmlFor="subscribe-topic" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                            Topic Filter
                        </label>
                        <input 
                            id="subscribe-topic"
                            name="topic"
                            className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-tertiary transition-colors" 
                            value={topic} 
                            onChange={(e) => setTopic(e.target.value)} 
                            placeholder="e.g. factory/line4/#" 
                            required 
                            autoFocus
                        />
                        <p className="text-[10px] text-outline">
                            Wildcards: <span className="text-tertiary font-mono font-bold">+</span> (single-level) and <span className="text-tertiary font-mono font-bold">#</span> (multi-level).
                        </p>
                    </div>
                    
                    <div className="space-y-1">
                        <label htmlFor="subscribe-qos" className="text-[10px] font-bold text-outline uppercase tracking-wider block">
                            Quality of Service (QoS)
                        </label>
                        <select 
                            id="subscribe-qos"
                            name="qos"
                            className="w-full bg-surface-container-lowest border border-outline-variant/30 rounded-sm px-3 py-2 text-sm text-on-surface font-mono focus:outline-none focus:border-tertiary transition-colors appearance-none" 
                            value={qos} 
                            onChange={(e) => setQos(parseInt(e.target.value))}
                        >
                            <option value={0}>0 - Minimal (At most once)</option>
                            <option value={1}>1 - Guaranteed (At least once)</option>
                            <option value={2}>2 - Precise (Exactly once)</option>
                        </select>
                        <p className="text-[10px] text-outline">
                            {qos === 0 && 'QoS 0: Best-effort message delivery without acknowledgment.'}
                            {qos === 1 && 'QoS 1: Guaranteed delivery with PUBACK acknowledgment.'}
                            {qos === 2 && 'QoS 2: Exactly-once delivery via two-phase handshake.'}
                        </p>
                    </div>
                    
                    <DialogFooter className="pt-4 flex justify-end gap-2">
                        <Button 
                            type="button" 
                            variant="outline" 
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button 
                            type="submit" 
                            className="bg-gradient-to-br from-tertiary to-tertiary-container text-on-tertiary hover:brightness-110 border-0"
                        >
                            Attach Stream
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default SubscribeModal;
