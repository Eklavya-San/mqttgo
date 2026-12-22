import React from 'react';
import { useMqttStore, ThemeMode } from '@/store/useMqttStore';
import { Input } from '@/components/ui/input';

export const SettingsView: React.FC = () => {
    const theme = useMqttStore(s => s.theme);
    const setTheme = useMqttStore(s => s.setTheme);
    const textSize = useMqttStore(s => s.textSize);
    const setTextSize = useMqttStore(s => s.setTextSize);
    const viewZoom = useMqttStore(s => s.viewZoom);
    const setViewZoom = useMqttStore(s => s.setViewZoom);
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
                <label className="text-xs font-medium text-muted-foreground">Text Size (px)</label>
                <div className="flex items-center gap-2 flex-wrap">
                    {[12, 14, 16, 18, 20].map((size) => (
                        <button
                            key={size}
                            type="button"
                            onClick={() => setTextSize(size)}
                            className={`px-2.5 py-1 rounded border text-xs font-mono ${textSize === size ? 'bg-primary text-primary-foreground' : 'bg-card'}`}
                        >
                            {size}px
                        </button>
                    ))}
                    <Input
                        type="number"
                        min={12}
                        max={22}
                        value={textSize}
                        onChange={(e) => setTextSize(Number(e.target.value) || 16)}
                        className="h-7 text-xs font-mono w-20"
                    />
                </div>
            </div>
            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">View Zoom (%)</label>
                <div className="flex items-center gap-2 flex-wrap">
                    {[80, 90, 100, 110, 125].map((zoom) => (
                        <button
                            key={zoom}
                            type="button"
                            onClick={() => setViewZoom(zoom)}
                            className={`px-2.5 py-1 rounded border text-xs font-mono ${viewZoom === zoom ? 'bg-primary text-primary-foreground' : 'bg-card'}`}
                        >
                            {zoom}%
                        </button>
                    ))}
                    <Input
                        type="number"
                        min={75}
                        max={150}
                        step={5}
                        value={viewZoom}
                        onChange={(e) => setViewZoom(Number(e.target.value) || 100)}
                        className="h-7 text-xs font-mono w-20"
                    />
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
