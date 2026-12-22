import { create } from "zustand";
import { mqtt } from "../../wailsjs/go/models";
import * as App from "../../wailsjs/go/main/App";
import { EventsOn } from "../../wailsjs/runtime/runtime";
import type { Locale } from "../i18n";

const eventUnsubs = new Map<string, () => void>();
const historySeq: Record<string, number> = {};
const replaySeq: Record<string, number> = {};

export interface Message {
  id: string;
  topic: string;
  payload: string;
  qos: number;
  retain: boolean;
  timestamp: string;
  timestampMs?: number;
  payloadBytes?: number;
  direction: "incoming" | "outgoing";
  properties?: any;
}

export type MqttMessage = Message;

export type ThemeMode = 'light' | 'dark' | 'oled' | 'system';

interface ConnectionState {
  connections: mqtt.ConnectionConfig[];
  activeConnectionId: string | null;
  messages: Record<string, Message[]>;
  statuses: Record<string, string>;
  connectionErrors: Record<string, string>;
  isPaused: Record<string, boolean>;
  globalPaused: boolean;
  isReplaying: Record<string, boolean>;
  replayTimeRange: Record<string, any>;
  replayMessages: Record<string, Message[]>;
  bufferCapacity: number;
  setBufferCapacity: (capacity: number) => void;

  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;

  textSize: number;
  setTextSize: (size: number) => void;

  viewZoom: number;
  setViewZoom: (zoom: number) => void;

  locale: Locale;
  setLocale: (locale: Locale) => void;

  isPublisherOpen: boolean;
  setPublisherOpen: (open: boolean) => void;
  isPublisherExpanded: boolean;
  setPublisherExpanded: (expanded: boolean) => void;
  togglePublisher: () => void;

  pendingPublisherLoad: { connectionId: string; topic: string; payload: string; qos?: number; retain?: boolean } | null;
  setPendingPublisherLoad: (pending: ConnectionState['pendingPublisherLoad']) => void;

  setConnections: (connections: mqtt.ConnectionConfig[]) => void;
  setActiveConnection: (id: string | null) => void;
  addMessage: (connectionId: string, message: Message) => void;
  batchMessages: (connectionId: string, messages: Message[]) => void;
  clearMessages: (connectionId: string) => void;
  togglePause: (connectionId: string) => void;
  toggleGlobalPause: () => void;
  startReplay: (connectionId: string) => Promise<{ start: number; end: number } | null>;
  stopReplay: (connectionId: string) => void;
  setReplayTime: (connectionId: string, timestamp: number) => Promise<void>;

  setStatus: (connectionId: string, status: string) => void;

  loadConnections: () => Promise<void>;
  saveConnections: () => Promise<void>;
  addConnection: (config: mqtt.ConnectionConfig) => Promise<void>;
  updateConnection: (config: mqtt.ConnectionConfig) => Promise<void>;
  deleteConnection: (id: string) => Promise<void>;
  connect: (config: mqtt.ConnectionConfig) => Promise<void>;
  disconnect: (id: string) => Promise<void>;
  publish: (
    id: string,
    topic: string,
    payload: string,
    qos: number,
    retain: boolean,
    props?: mqtt.PublishPropsInput,
  ) => Promise<void>;

  loadHistory: (id: string) => Promise<void>;
  exportMessages: (id: string, format: "csv" | "json") => Promise<void>;

  addSubscription: (
    connectionId: string,
    topic: string,
    qos: number,
  ) => Promise<void>;
  removeSubscription: (connectionId: string, topic: string) => Promise<void>;
  toggleSubscription: (connectionId: string, topic: string) => Promise<void>;

  selectedTopicFilter: string | null;
  setSelectedTopicFilter: (topic: string | null) => void;

  selectedMessageId: string | null;
  setSelectedMessageId: (id: string | null) => void;
  isExplorerOpen: boolean;
  toggleExplorer: () => void;
  isInspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;

  searchFilter: string;
  setSearchFilter: (filter: string) => void;

  currentView: "connections" | "streams" | "analytics" | "logs" | "global" | "scripts" | "settings";
  setView: (view: "connections" | "streams" | "analytics" | "logs" | "global" | "scripts" | "settings") => void;
}

function decodePayload(payload: unknown): string {
  if (typeof payload === "string") {
    const base64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    if (payload.length > 0 && payload.length % 4 === 0 && base64Regex.test(payload)) {
      try {
        const binary = atob(payload);
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        return payload;
      }
    }
    return payload;
  }

  if (payload instanceof Uint8Array) {
    return new TextDecoder().decode(payload);
  }

  if (payload instanceof ArrayBuffer) {
    return new TextDecoder().decode(new Uint8Array(payload));
  }

  if (Array.isArray(payload)) {
    return new TextDecoder().decode(Uint8Array.from(payload as number[]));
  }

  if (payload == null) {
    return "";
  }

  return String(payload);
}

const textEncoder = new TextEncoder();

function normalizeMessage(msg: any): Message {
  if (msg.id && typeof msg.timestampMs === "number" && typeof msg.payloadBytes === "number") {
    return msg;
  }
  const id = msg.id || crypto.randomUUID();
  const payload = decodePayload(msg.payload);
  const parsedTime = msg.timestamp ? new Date(msg.timestamp).getTime() : NaN;
  const timestampMs =
    typeof msg.timestampMs === "number"
      ? msg.timestampMs
      : Number.isFinite(parsedTime)
        ? parsedTime
        : Date.now();
  const payloadBytes =
    typeof msg.payloadBytes === "number" ? msg.payloadBytes : textEncoder.encode(payload).length;
  return { ...msg, id, payload, timestampMs, payloadBytes };
}

function upsertConnection(
  connections: mqtt.ConnectionConfig[],
  connection: mqtt.ConnectionConfig,
) {
  const index = connections.findIndex((item) => item.id === connection.id);
  if (index === -1) {
    return [...connections, connection];
  }

  const next = [...connections];
  next[index] = connection;
  return next;
}

function clearConnectionListeners(connectionId: string) {
  const unlistenStatus = eventUnsubs.get(`status:${connectionId}`);
  if (unlistenStatus) {
    unlistenStatus();
    eventUnsubs.delete(`status:${connectionId}`);
  }

  const unlistenMessage = eventUnsubs.get(`message:${connectionId}`);
  if (unlistenMessage) {
    unlistenMessage();
    eventUnsubs.delete(`message:${connectionId}`);
  }
}

function applyTheme(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'theme-oled');
  
  if (theme === 'oled') {
    root.classList.add('dark', 'theme-oled');
  } else if (theme === 'dark') {
    root.classList.add('dark');
  } else if (theme === 'light') {
    // Light is default :root
  } else if (theme === 'system') {
    const isDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (isDark) {
      root.classList.add('dark');
    }
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('mqttgo-theme', theme);
  }
}

// Initialize theme on script evaluation
const initialTheme: ThemeMode = (typeof localStorage !== 'undefined' && (localStorage.getItem('mqttgo-theme') as ThemeMode)) || 'dark';
applyTheme(initialTheme);

function clampNumber(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function applyTextSize(size: number) {
  if (typeof document !== 'undefined') {
    document.documentElement.style.fontSize = `${size}px`;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('mqttgo-text-size', String(size));
  }
}

function applyViewZoom(zoom: number) {
  if (typeof document !== 'undefined') {
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom = `${zoom}%`;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('mqttgo-view-zoom', String(zoom));
  }
}

const initialTextSize = clampNumber(
  typeof localStorage !== 'undefined' ? Number(localStorage.getItem('mqttgo-text-size')) || 16 : 16,
  12,
  22,
  16
);
applyTextSize(initialTextSize);

const initialViewZoom = clampNumber(
  typeof localStorage !== 'undefined' ? Number(localStorage.getItem('mqttgo-view-zoom')) || 100 : 100,
  75,
  150,
  100
);
applyViewZoom(initialViewZoom);

// Attach media query listener for system theme
if (typeof window !== 'undefined' && window.matchMedia) {
  try {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', () => {
      const currentStored = (localStorage.getItem('mqttgo-theme') as ThemeMode) || 'dark';
      if (currentStored === 'system') {
        applyTheme('system');
      }
    });
  } catch (e) {
    // Older browser fallback
  }
}

export const useMqttStore = create<ConnectionState>((set, get) => ({
  connections: [],
  activeConnectionId: null,
  messages: {},
  statuses: {},
  connectionErrors: {},
  isPaused: {},
  globalPaused: false,
  isReplaying: {},
  replayTimeRange: {},
  replayMessages: {},
  bufferCapacity: 500,
  setBufferCapacity: (capacity: number) => set({ bufferCapacity: capacity }),

  theme: initialTheme,
  setTheme: (theme: ThemeMode) => {
    applyTheme(theme);
    set({ theme });
  },

  textSize: initialTextSize,
  setTextSize: (size: number) => {
    const clamped = clampNumber(size, 12, 22, 16);
    applyTextSize(clamped);
    set({ textSize: clamped });
  },

  viewZoom: initialViewZoom,
  setViewZoom: (zoom: number) => {
    const clamped = clampNumber(zoom, 75, 150, 100);
    applyViewZoom(clamped);
    set({ viewZoom: clamped });
  },

  locale: (typeof localStorage !== 'undefined' && (localStorage.getItem('mqttgo-locale') as Locale)) || 'en',
  setLocale: (locale: Locale) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('mqttgo-locale', locale);
    }
    set({ locale });
  },

  isPublisherOpen: false,
  setPublisherOpen: (open: boolean) => set({ isPublisherOpen: open }),
  isPublisherExpanded: false,
  setPublisherExpanded: (expanded: boolean) => set({ isPublisherExpanded: expanded }),
  togglePublisher: () => set((state) => ({ isPublisherExpanded: !state.isPublisherExpanded })),

  pendingPublisherLoad: null,
  setPendingPublisherLoad: (pending) => set({ pendingPublisherLoad: pending }),

  selectedTopicFilter: null,
  setSelectedTopicFilter: (topic) => set({ selectedTopicFilter: topic }),

  selectedMessageId: null,
  setSelectedMessageId: (id) => set({ selectedMessageId: id }),
  isExplorerOpen: true,
  toggleExplorer: () => set((state) => ({ isExplorerOpen: !state.isExplorerOpen })),
  isInspectorOpen: false,
  setInspectorOpen: (open) => set({ isInspectorOpen: open }),
  toggleInspector: () => set((state) => ({ isInspectorOpen: !state.isInspectorOpen })),

  searchFilter: '',
  setSearchFilter: (filter) => set({ searchFilter: filter }),

  setConnections: (connections) => set({ connections }),
  setActiveConnection: (id) => {
    set({ activeConnectionId: id, selectedTopicFilter: null, selectedMessageId: null });
    if (id) {
      get().loadHistory(id);
    }
  },
  addMessage: (connectionId, message) => set((state) => {
      const currentMsgs = state.messages[connectionId] || [];
      const capacity = state.bufferCapacity || 500;
      const updatedMsgs = [...currentMsgs, normalizeMessage(message)].slice(-capacity);
      return {
          messages: {
              ...state.messages,
              [connectionId]: updatedMsgs
          }
      };
  }),
  batchMessages: (connectionId, newMessages) => set((state) => {
      const currentMsgs = state.messages[connectionId] || [];
      const capacity = state.bufferCapacity || 500;
      const normalized = newMessages.map(normalizeMessage);
      const updatedMsgs = [...currentMsgs, ...normalized].slice(-capacity);
      return {
          messages: {
              ...state.messages,
              [connectionId]: updatedMsgs
          }
      };
  }),

  clearMessages: (connectionId) => {
    set((state) => ({
      messages: {
        ...state.messages,
        [connectionId]: [],
      },
    }));
    App.ClearMessageHistory(connectionId).catch((err) => {
      console.error("Clear message history error:", err);
    });
  },

  togglePause: (connectionId) =>
    set((state) => ({
      isPaused: {
        ...state.isPaused,
        [connectionId]: !state.isPaused[connectionId],
      },
    })),

  toggleGlobalPause: () => set((state) => ({ globalPaused: !state.globalPaused })),

  startReplay: async (connectionId) => {
    try {
        const range = await App.GetConnectionTimeRange(connectionId);
        if (range && (range as any).start > 0) {
            set((state) => ({
                isReplaying: { ...state.isReplaying, [connectionId]: true },
                isPaused: { ...state.isPaused, [connectionId]: true }, // Pause live updates
                replayTimeRange: { ...state.replayTimeRange, [connectionId]: range }
            }));
            // Fetch initial slice at the end of the range
            await get().setReplayTime(connectionId, (range as any).end);
            return { start: (range as any).start, end: (range as any).end };
        }
        return null;
    } catch (err) {
        console.error("Start replay error:", err);
        return null;
    }
  },

  stopReplay: (connectionId) => {
    replaySeq[connectionId] = (replaySeq[connectionId] || 0) + 1;
    set((state) => ({
      isReplaying: { ...state.isReplaying, [connectionId]: false },
      isPaused: { ...state.isPaused, [connectionId]: false }, // Resume live
      replayMessages: { ...state.replayMessages, [connectionId]: [] }
    }));
  },

  setReplayTime: async (connectionId, timestamp) => {
    const seq = (replaySeq[connectionId] = (replaySeq[connectionId] || 0) + 1);
    try {
        const history = await App.GetMessagesAtTime(connectionId, timestamp, 200);
        if (replaySeq[connectionId] !== seq) return;
        if (history) {
            const decoded = history.map((m: any) => normalizeMessage(m)).reverse();
            set((state) => ({
                replayMessages: { ...state.replayMessages, [connectionId]: decoded }
            }));
        }
    } catch (err) {
        console.error("Set replay time error:", err);
    }
  },

  setStatus: (connectionId, status) =>
    set((state) => ({
      statuses: { ...state.statuses, [connectionId]: status },
    })),

  currentView: "connections",
  setView: (view) => set({ currentView: view }),

  loadConnections: async () => {
    const connections = await App.GetConnections();
    set({ connections });
  },

  addConnection: async (config) => {
    const { connections } = get();
    const updated = [...connections, config];
    set({ connections: updated as any });
    await App.SaveConnections(updated as any);
  },

  updateConnection: async (config) => {
    const { connections } = get();
    const updated = connections.map((c) => (c.id === config.id ? config : c));
    set({ connections: updated as any });
    await App.SaveConnections(updated as any);
  },

  deleteConnection: async (id) => {
    const { connections, statuses, disconnect } = get();
    if (statuses[id] === "CONNECTED") {
      await disconnect(id);
    }
    const updated = connections.filter((c) => c.id !== id);
    set((state) => ({
      connections: updated as any,
      activeConnectionId: state.activeConnectionId === id ? null : state.activeConnectionId,
      selectedMessageId: state.activeConnectionId === id ? null : state.selectedMessageId,
    }));
    await App.SaveConnections(updated as any);
  },

  saveConnections: async () => {
    await App.SaveConnections(get().connections as any);
  },

  connect: async (config) => {
    clearConnectionListeners(config.id);

    const statusUnlisten = EventsOn(`mqtt:status:${config.id}`, (data: any) => {
      if (data?.error) {
        console.error(`Status event error for ${config.id}:`, data.error);
        set((state) => ({
          connectionErrors: { ...state.connectionErrors, [config.id]: data.error },
        }));
      } else if (data?.status === "CONNECTED") {
        set((state) => ({
          connectionErrors: { ...state.connectionErrors, [config.id]: "" },
        }));
      }
      get().setStatus(config.id, data.status);
    });

    let messageBatch: Message[] = [];
    const batchInterval = setInterval(() => {
        if (messageBatch.length > 0) {
            if (!get().globalPaused && !get().isPaused[config.id]) {
                get().batchMessages(config.id, messageBatch);
            }
            messageBatch = [];
        }
    }, 100);

    const messageUnlisten = EventsOn(
      `mqtt:message:${config.id}`,
      (msg: any) => {
        const { connections } = get();
        const conn = connections.find((c) => c.id === config.id);
        const sub = conn?.subscriptions?.find((s) => s.topic === msg.topic);

        if (sub && !sub.enabled) return;

        messageBatch.push(normalizeMessage(msg));
      },
    );

    eventUnsubs.set(`status:${config.id}`, statusUnlisten);
    eventUnsubs.set(`message:${config.id}`, () => {
        messageUnlisten();
        clearInterval(batchInterval);
    });

    const nextConnections = upsertConnection(get().connections, config) as any;
    set((state) => ({
      connections: (state.connections.some((item) => item.id === config.id)
        ? state.connections.map((item) =>
            item.id === config.id ? config : item,
          )
        : [...state.connections, config]) as any,
      activeConnectionId: config.id,
      statuses: { ...state.statuses, [config.id]: "CONNECTING" },
      connectionErrors: { ...state.connectionErrors, [config.id]: "" },
    }));

    try {
      await App.Connect(config as any);

      // Auto-subscribe to enabled topics
      if (config.subscriptions) {
        for (const sub of config.subscriptions) {
          if (sub.enabled) {
            try {
              await App.Subscribe(config.id, sub.topic, sub.qos);
            } catch (subErr) {
              console.error(`Auto-subscribe failed for ${sub.topic}:`, subErr);
            }
          }
        }
      }

      try {
        await App.SaveConnections(nextConnections as any);
      } catch (saveErr) {
        console.error("Save connections error:", saveErr);
      }
    } catch (err: any) {
      const errorMsg = err?.message || String(err) || "Failed to connect to broker";
      console.error("Connect error:", err);
      set((state) => ({
        statuses: { ...state.statuses, [config.id]: "ERROR" },
        connectionErrors: { ...state.connectionErrors, [config.id]: errorMsg },
      }));
      clearConnectionListeners(config.id);
    }
  },

  disconnect: async (id: string) => {
    clearConnectionListeners(id);
    try {
      await App.Disconnect(id);
    } finally {
      set((state) => {
        const nextErrors = { ...state.connectionErrors };
        delete nextErrors[id];
        return {
          statuses: { ...state.statuses, [id]: "DISCONNECTED" },
          connectionErrors: nextErrors,
        };
      });
    }
  },

  addSubscription: async (connectionId: string, topic: string, qos: number) => {
    const { connections } = get();
    const updated = connections.map((c) => {
      if (c.id === connectionId) {
        const subs = c.subscriptions || [];
        if (subs.some((s) => s.topic === topic)) return c;
        return {
          ...c,
          subscriptions: [...subs, { topic, qos, enabled: true }],
        };
      }
      return c;
    });

    set({ connections: updated as any });
    await App.SaveConnections(updated as any);

    if (get().statuses[connectionId] === "CONNECTED") {
      await App.Subscribe(connectionId, topic, qos);
    }
  },

  removeSubscription: async (connectionId: string, topic: string) => {
    const { connections } = get();
    const updated = connections.map((c) => {
      if (c.id === connectionId) {
        return {
          ...c,
          subscriptions: (c.subscriptions || []).filter(
            (s) => s.topic !== topic,
          ),
        };
      }
      return c;
    });

    set({ connections: updated as any });
    await App.SaveConnections(updated as any);

    if (get().statuses[connectionId] === "CONNECTED") {
      await App.Unsubscribe(connectionId, topic);
    }
  },

  toggleSubscription: async (connectionId: string, topic: string) => {
    const { connections } = get();
    let newState = false;
    let qos = 1;
    const updated = connections.map((c) => {
      if (c.id === connectionId) {
        const subs = (c.subscriptions || []).map((s) => {
          if (s.topic === topic) {
            newState = !s.enabled;
            qos = s.qos;
            return { ...s, enabled: newState };
          }
          return s;
        });
        return { ...c, subscriptions: subs };
      }
      return c;
    });

    set({ connections: updated as any });
    await App.SaveConnections(updated as any);

    if (get().statuses[connectionId] === "CONNECTED") {
      if (newState) {
        await App.Subscribe(connectionId, topic, qos);
      } else {
        await App.Unsubscribe(connectionId, topic);
      }
    }
  },

  publish: async (
    id: string,
    topic: string,
    payload: string,
    qos: number,
    retain: boolean,
    props?: mqtt.PublishPropsInput,
  ) => {
    await App.Publish(id, topic, payload, qos, retain, props as any);
  },

  loadHistory: async (id: string) => {
    const seq = (historySeq[id] = (historySeq[id] || 0) + 1);
    try {
      const history = await App.GetMessageHistory(id, 200, 0);
      if (historySeq[id] !== seq) return;
      if (history) {
        const loaded = history
          .map((m: any) => normalizeMessage(m))
          .reverse();
        set((state) => {
          const existing = state.messages[id] || [];
          const capacity = state.bufferCapacity || 500;
          const seen = new Set(loaded.map((m: any) => m.id));
          const merged = [...loaded, ...existing.filter((m: any) => !seen.has(m.id))].slice(-capacity);
          return {
            messages: { ...state.messages, [id]: merged },
          };
        });
      }
    } catch (err) {
      console.error("Load history error:", err);
    }
  },

  exportMessages: async (id: string, format: "csv" | "json") => {
    await App.ExportMessages(id, format);
  },
}));
