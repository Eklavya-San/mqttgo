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
import { Input } from '@/components/ui/input';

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
                    <DialogTitle className="text-foreground">Subscribe to Topic</DialogTitle>
                    <DialogDescription>
                        Subscribe to an MQTT topic filter with a selected Quality of Service level.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <label htmlFor="subscribe-topic" className="text-xs font-medium text-foreground block">
                            Topic Filter
                        </label>
                        <Input 
                            id="subscribe-topic"
                            name="topic"
                            className="font-mono text-xs" 
                            value={topic} 
                            onChange={(e) => setTopic(e.target.value)} 
                            placeholder="e.g. factory/line4/# or sensors/+/temperature" 
                            required 
                            autoFocus
                        />
                        <p className="text-[10px] text-muted-foreground">
                            Wildcards: <span className="font-mono font-bold text-primary">+</span> (single-level) and <span className="font-mono font-bold text-primary">#</span> (multi-level).
                        </p>
                    </div>
                    
                    <div className="space-y-1.5">
                        <label htmlFor="subscribe-qos" className="text-xs font-medium text-foreground block">
                            Quality of Service (QoS)
                        </label>
                        <select 
                            id="subscribe-qos"
                            name="qos"
                            className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-ring" 
                            value={qos} 
                            onChange={(e) => setQos(parseInt(e.target.value))}
                        >
                            <option value={0}>0 - At most once (Fastest, no ACK)</option>
                            <option value={1}>1 - At least once (Guaranteed with ACK)</option>
                            <option value={2}>2 - Exactly once (Four-step handshake)</option>
                        </select>
                        <p className="text-[10px] text-muted-foreground">
                            {qos === 0 && 'QoS 0: Best-effort message delivery without acknowledgment.'}
                            {qos === 1 && 'QoS 1: Guaranteed delivery with PUBACK acknowledgment.'}
                            {qos === 2 && 'QoS 2: Exactly-once delivery via two-phase handshake.'}
                        </p>
                    </div>
                    
                    <DialogFooter className="pt-4 flex justify-end gap-2">
                        <Button 
                            type="button" 
                            variant="outline" 
                            size="sm"
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button 
                            type="submit" 
                            size="sm"
                        >
                            Subscribe
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default SubscribeModal;
