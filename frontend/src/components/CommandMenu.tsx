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
} from '@/components/ui/command';
import { Server, Plus, History, Download, Trash2, Globe, Radio } from 'lucide-react';
import { toast } from 'sonner';

export const CommandMenu: React.FC<{ onOpenAddBroker: () => void }> = ({ onOpenAddBroker }) => {
  const [open, setOpen] = useState(false);
  const { connections, setActiveConnection, activeConnectionId, setView, clearMessages, exportMessages, isReplaying, startReplay, stopReplay } = useMqttStore();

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

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Type a command or search brokers..." />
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
            <Radio className="mr-2 h-4 w-4 text-secondary" />
            <span>Broker View</span>
          </CommandItem>
          <CommandItem onSelect={() => { setView('global'); setOpen(false); }}>
            <Globe className="mr-2 h-4 w-4 text-secondary" />
            <span>Global Multi-Broker Stream</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => { onOpenAddBroker(); setOpen(false); }}>
            <Plus className="mr-2 h-4 w-4 text-primary" />
            <span>Add New Broker</span>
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
              <CommandItem onSelect={() => {
                exportMessages(activeConnectionId, 'csv');
                toast.success('Exporting messages to CSV');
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
                <Trash2 className="mr-2 h-4 w-4 text-tertiary" />
                <span>Clear Message Stream</span>
              </CommandItem>
            </>
          )}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

export default CommandMenu;
