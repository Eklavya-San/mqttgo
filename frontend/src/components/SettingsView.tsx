import React from 'react';
import { useMqttStore, ThemeMode } from '@/store/useMqttStore';
import { Input } from '@/components/ui/input';

export const SettingsView: React.FC = () => {
    const theme = useMqttStore(s => s.theme);
    const setTheme = useMqttStore(s => s.setTheme);
    const bufferCapacity = useMqttStore(s => s.bufferCapacity);
    const setBufferCapacity = useMqttStore(s => s.setBufferCapacity);

    return (
        <div className="flex-1 p-6 overflow-auto space-y-6 max-w-xl">
            <h1 className="text-lg font-semibold">Settings</h1>
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">Theme</label>
                <div className="flex gap-2">
                    {(['light', 'dark', 'oled', 'system'] as ThemeMode[]).map((mode) => (
                        <button
                            key={mode}
                            type="button"
                            onClick={() => setTheme(mode)}
                            className={`px-3 py-1.5 rounded border text-xs capitalize ${theme === mode ? 'bg-primary text-primary-foreground' : 'bg-card'}`}
                        >
                            {mode}
                        </button>
                    ))}
                </div>
            </div>
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">In-Memory Buffer Capacity (messages/connection)</label>
                <Input
                    type="number"
                    min={50}
                    max={10000}
                    value={bufferCapacity}
                    onChange={(e) => setBufferCapacity(Math.max(50, Number(e.target.value) || 500))}
                    className="h-8 text-xs font-mono w-40"
                />
            </div>
        </div>
    );
};

export default SettingsView;
