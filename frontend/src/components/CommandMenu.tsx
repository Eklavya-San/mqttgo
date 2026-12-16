import React, { useEffect, useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import {
  Server,
  Plus,
  History,
  Download,
  Trash2,
  Globe,
  Radio,
  Filter,
  ArrowDownLeft,
  ArrowUpRight,
  Bookmark,
  Tag,
  XCircle,
  PanelLeft,
  PanelRight,
  Send,
  Sun,
  Moon,
  Contrast,
  Laptop,
} from 'lucide-react';
import { toast } from 'sonner';

export const CommandMenu: React.FC<{ onOpenAddBroker: () => void }> = ({ onOpenAddBroker }) => {
  const [open, setOpen] = useState(false);
  const {
    connections,
    setActiveConnection,
    activeConnectionId,
    setView,
    currentView,
    clearMessages,
    exportMessages,
    isReplaying,
    startReplay,
    stopReplay,
    setSearchFilter,
    setSelectedTopicFilter,
    toggleExplorer,
    toggleInspector,
    setPublisherOpen,
    theme,
    setTheme,
  } = useMqttStore();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  const ensureStreamView = () => {
    if (currentView !== 'connections' && currentView !== 'global' && currentView !== 'streams') {
      setView('connections');
    }
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Type a command, broker name, or search filter..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Brokers">
          {connections.map((c) => (
            <CommandItem
              key={c.id}
              onSelect={() => {
                setActiveConnection(c.id);
                setView('connections');
                setOpen(false);
                toast.info(`Switched to broker: ${c.name || c.host}`);
              }}
            >
              <Server className="mr-2 h-4 w-4 text-primary" />
              <span>{c.name || c.host}:{c.port}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Views">
          <CommandItem onSelect={() => { setView('connections'); setOpen(false); }}>
            <Radio className="mr-2 h-4 w-4 text-primary" />
            <span>Broker View</span>
          </CommandItem>
          <CommandItem onSelect={() => { setView('global'); setOpen(false); }}>
            <Globe className="mr-2 h-4 w-4 text-primary" />
            <span>Global Multi-Broker Stream</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Stream Filters">
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('qos:0');
            toast.info('Filtered stream by QoS 0 (qos:0)');
            setOpen(false);
          }}>
            <Filter className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Filter: QoS 0</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('qos:1');
            toast.info('Filtered stream by QoS 1 (qos:1)');
            setOpen(false);
          }}>
            <Filter className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Filter: QoS 1</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('qos:2');
            toast.info('Filtered stream by QoS 2 (qos:2)');
            setOpen(false);
          }}>
            <Filter className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Filter: QoS 2</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('dir:in');
            toast.info('Filtered stream: Incoming Only (dir:in)');
            setOpen(false);
          }}>
            <ArrowDownLeft className="mr-2 h-4 w-4 text-emerald-500" />
            <span>Filter: Incoming Messages Only (`dir:in`)</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('dir:out');
            toast.info('Filtered stream: Outgoing Only (dir:out)');
            setOpen(false);
          }}>
            <ArrowUpRight className="mr-2 h-4 w-4 text-blue-500" />
            <span>Filter: Outgoing Messages Only (`dir:out`)</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('retain:true');
            toast.info('Filtered stream: Retained Messages Only (retain:true)');
            setOpen(false);
          }}>
            <Bookmark className="mr-2 h-4 w-4 text-amber-500" />
            <span>Filter: Retained Messages Only (`retain:true`)</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            ensureStreamView();
            setSearchFilter('topic:');
            toast.info('Topic filter prefix added');
            setOpen(false);
          }}>
            <Tag className="mr-2 h-4 w-4 text-primary" />
            <span>Filter by Topic... (`topic:`)</span>
          </CommandItem>
          <CommandItem onSelect={() => {
            setSearchFilter('');
            setSelectedTopicFilter(null);
            toast.info('Cleared stream filter');
            setOpen(false);
          }}>
            <XCircle className="mr-2 h-4 w-4 text-destructive" />
            <span>Clear Filter</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => { onOpenAddBroker(); setOpen(false); }}>
            <Plus className="mr-2 h-4 w-4 text-primary" />
            <span>Add New Broker</span>
          </CommandItem>
          <CommandItem onSelect={() => { toggleExplorer(); setOpen(false); }}>
            <PanelLeft className="mr-2 h-4 w-4 text-primary" />
            <span>Toggle Explorer</span>
            <CommandShortcut>⌘B</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => { toggleInspector(); setOpen(false); }}>
            <PanelRight className="mr-2 h-4 w-4 text-primary" />
            <span>Toggle Inspector</span>
            <CommandShortcut>⌘I</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => { setPublisherOpen(true); setOpen(false); }}>
            <Send className="mr-2 h-4 w-4 text-primary" />
            <span>Toggle Publisher</span>
            <CommandShortcut>⌘P</CommandShortcut>
          </CommandItem>
          {activeConnectionId && (
            <>
              <CommandItem onSelect={() => {
                if (isReplaying[activeConnectionId]) {
                  stopReplay(activeConnectionId);
                } else {
                  startReplay(activeConnectionId);
                }
                setOpen(false);
              }}>
                <History className="mr-2 h-4 w-4 text-primary" />
                <span>Toggle Timeline Replay</span>
              </CommandItem>
              <CommandItem onSelect={async () => {
                try {
                  await exportMessages(activeConnectionId, 'csv');
                  toast.success('Exporting messages to CSV');
                } catch (err: any) {
                  toast.error(`Export failed: ${err?.message || err}`);
                }
                setOpen(false);
              }}>
                <Download className="mr-2 h-4 w-4 text-primary" />
                <span>Export Messages (CSV)</span>
              </CommandItem>
              <CommandItem onSelect={() => {
                clearMessages(activeConnectionId);
                toast.info('Cleared message log');
                setOpen(false);
              }}>
                <Trash2 className="mr-2 h-4 w-4 text-destructive" />
                <span>Clear Message Stream</span>
              </CommandItem>
            </>
          )}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Theme">
          <CommandItem onSelect={() => { setTheme('light'); setOpen(false); }}>
            <Sun className="mr-2 h-4 w-4 text-amber-500" />
            <span>Theme: Light</span>
            {theme === 'light' && <CommandShortcut>Active</CommandShortcut>}
          </CommandItem>
          <CommandItem onSelect={() => { setTheme('dark'); setOpen(false); }}>
            <Moon className="mr-2 h-4 w-4 text-blue-400" />
            <span>Theme: Dark</span>
            {theme === 'dark' && <CommandShortcut>Active</CommandShortcut>}
          </CommandItem>
          <CommandItem onSelect={() => { setTheme('oled'); setOpen(false); }}>
            <Contrast className="mr-2 h-4 w-4 text-primary" />
            <span>Theme: OLED</span>
            {theme === 'oled' && <CommandShortcut>Active</CommandShortcut>}
          </CommandItem>
          <CommandItem onSelect={() => { setTheme('system'); setOpen(false); }}>
            <Laptop className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Theme: System</span>
            {theme === 'system' && <CommandShortcut>Active</CommandShortcut>}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

export default CommandMenu;
