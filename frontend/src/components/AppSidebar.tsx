import React from 'react';
import { Server, Globe, Sun, Moon, Laptop, CircleDot, Command as CommandIcon, BarChart3, ScrollText, Code2, Settings } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import appIcon from '../assets/images/app_icon.png';
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useMqttStore } from '../store/useMqttStore';

export const AppSidebar: React.FC = () => {
    const {
        connections,
        currentView,
        setView,
        theme,
        setTheme,
    } = useMqttStore();

    return (
        <aside className="bg-card text-card-foreground flex flex-col items-center justify-between h-full w-12 shrink-0 z-40 border-r border-border select-none py-2.5 overflow-hidden">
            {/* Top: App Logo / Branding */}
            <div className="flex flex-col items-center gap-4">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <div className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center cursor-default shadow-xs border border-border/50 bg-background/50 hover:border-primary/50 transition-colors">
                            <img src={appIcon} alt="MQTTGO" className="w-full h-full object-cover rounded-lg" />
                        </div>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="font-semibold">
                        MQTTGO
                    </TooltipContent>
                </Tooltip>

                {/* Navigation Rail Buttons */}
                <nav className="flex flex-col items-center gap-1.5">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setView('connections')}
                                className={cn(
                                    "w-8 h-8 rounded-md transition-colors relative",
                                    currentView === 'connections'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                )}
                                aria-label="Brokers & Topics"
                            >
                                <Server className="w-4 h-4" />
                                {connections.length > 0 && (
                                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-primary text-primary-foreground text-[9px] font-mono font-bold flex items-center justify-center leading-none">
                                        {connections.length}
                                    </span>
                                )}
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Brokers & Topics
                        </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setView('global')}
                                className={cn(
                                    "w-8 h-8 rounded-md transition-colors",
                                    currentView === 'global'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                )}
                                aria-label="Global Stream"
                            >
                                <Globe className="w-4 h-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Global Stream
                        </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setView('analytics')}
                                className={cn(
                                    "w-8 h-8 rounded-md transition-colors",
                                    currentView === 'analytics'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                )}
                                aria-label="Traffic Monitor"
                            >
                                <BarChart3 className="w-4 h-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Traffic Monitor
                        </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setView('scripts')}
                                className={cn(
                                    "w-8 h-8 rounded-md transition-colors",
                                    currentView === 'scripts'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                )}
                                aria-label="Scripts"
                            >
                                <Code2 className="w-4 h-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Scripts
                        </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setView('logs')}
                                className={cn(
                                    "w-8 h-8 rounded-md transition-colors",
                                    currentView === 'logs'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                )}
                                aria-label="Logs"
                            >
                                <ScrollText className="w-4 h-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Logs
                        </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setView('settings')}
                                className={cn(
                                    "w-8 h-8 rounded-md transition-colors",
                                    currentView === 'settings'
                                        ? "bg-accent text-accent-foreground font-semibold shadow-xs"
                                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                                )}
                                aria-label="Settings"
                            >
                                <Settings className="w-4 h-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Settings
                        </TooltipContent>
                    </Tooltip>
                </nav>
            </div>

            {/* Bottom Actions: Theme Toggle & Command Menu Helper */}
            <div className="flex flex-col items-center gap-1.5">
                {/* Theme Selector */}
                <DropdownMenu>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="w-8 h-8 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                                    aria-label="Toggle theme"
                                >
                                    {theme === 'dark' ? (
                                        <Moon className="w-4 h-4 text-primary" />
                                    ) : theme === 'oled' ? (
                                        <CircleDot className="w-4 h-4 text-primary" />
                                    ) : theme === 'light' ? (
                                        <Sun className="w-4 h-4 text-amber-500" />
                                    ) : (
                                        <Laptop className="w-4 h-4" />
                                    )}
                                </Button>
                            </DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right">
                            Theme: {theme === 'oled' ? 'OLED Black' : theme === 'dark' ? 'Slate Dark' : theme === 'light' ? 'Light' : 'System'}
                        </TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent side="right" align="end" className="w-40">
                        <DropdownMenuItem onClick={() => setTheme('light')} className={cn("cursor-pointer gap-2 text-xs", theme === 'light' && "font-semibold text-primary")}>
                            <Sun className="w-3.5 h-3.5 text-amber-500" />
                            <span>Light</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setTheme('dark')} className={cn("cursor-pointer gap-2 text-xs", theme === 'dark' && "font-semibold text-primary")}>
                            <Moon className="w-3.5 h-3.5 text-primary" />
                            <span>Slate Dark (Soft)</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setTheme('oled')} className={cn("cursor-pointer gap-2 text-xs", theme === 'oled' && "font-semibold text-primary")}>
                            <CircleDot className="w-3.5 h-3.5 text-primary" />
                            <span>Midnight (OLED)</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setTheme('system')} className={cn("cursor-pointer gap-2 text-xs", theme === 'system' && "font-semibold text-primary")}>
                            <Laptop className="w-3.5 h-3.5" />
                            <span>System</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>

                {/* Command Menu Shortcut Trigger */}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                                const event = new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true });
                                document.dispatchEvent(event);
                            }}
                            className="w-8 h-8 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                            aria-label="Command palette (⌘K)"
                        >
                            <CommandIcon className="w-3.5 h-3.5" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                        Command Menu (⌘K)
                    </TooltipContent>
                </Tooltip>
            </div>
        </aside>
    );
};

export default AppSidebar;
