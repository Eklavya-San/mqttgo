import React, { useState } from 'react';
import { ExecuteScript } from '../../wailsjs/go/main/App';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export const ScriptsView: React.FC = () => {
    const [script, setScript] = useState('execute((value, msgType, dir) => ({\n  ...value,\n  transformedBy: "mqttgo",\n  dir\n}))');
    const [sampleInput, setSampleInput] = useState('{"temp": 24.5}');
    const [output, setOutput] = useState('');

    const handleRun = async () => {
        try {
            const res = await ExecuteScript(script, sampleInput, 'JSON', 'publish');
            setOutput(res);
        } catch (err: any) {
            toast.error(`Script error: ${err?.message || err}`);
        }
    };

    return (
        <div className="flex-1 p-6 overflow-auto space-y-4">
            <div className="flex items-center justify-between">
                <h1 className="text-lg font-semibold">Payload Transform Scripts (goja)</h1>
                <Button size="sm" onClick={handleRun}>Test Script</Button>
            </div>
            <Textarea value={script} onChange={(e) => setScript(e.target.value)} className="font-mono text-xs min-h-[160px]" />
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <div className="text-xs text-muted-foreground mb-1">Sample JSON Input</div>
                    <Textarea value={sampleInput} onChange={(e) => setSampleInput(e.target.value)} className="font-mono text-xs min-h-[120px]" />
                </div>
                <div>
                    <div className="text-xs text-muted-foreground mb-1">Output</div>
                    <Textarea value={output} readOnly className="font-mono text-xs min-h-[120px]" />
                </div>
            </div>
        </div>
    );
};

export default ScriptsView;
