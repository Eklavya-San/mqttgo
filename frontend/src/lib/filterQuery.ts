export interface FilterToken {
  type: 'topic' | 'payload' | 'qos' | 'dir' | 'retain' | 'broker' | 'text';
  key?: string;
  value: string;
  raw: string;
}

export interface ParsedFilter {
  raw: string;
  isEmpty: boolean;
  topics: string[];
  payloads: string[];
  qos: number | null;
  direction: 'incoming' | 'outgoing' | null;
  retain: boolean | null;
  brokers: string[];
  textTerms: string[];
  tokens: FilterToken[];
  hasPrefixFilters: boolean;
}

export interface MessageLike {
  topic: string;
  payload: string;
  qos?: number;
  retain?: boolean;
  direction?: 'incoming' | 'outgoing';
  connName?: string;
}

/**
 * Tokenize a search query string respecting quotes (single or double).
 */
export function tokenizeQuery(query: string): string[] {
  if (!query) return [];
  const tokens: string[] = [];
  let current = '';
  let inQuote: '"' | "'" | null = null;
  let escaped = false;

  for (let i = 0; i < query.length; i++) {
    const char = query[i];

    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === '\\') {
      escaped = true;
      continue;
    }

    if (inQuote) {
      if (char === inQuote) {
        inQuote = null;
      } else {
        current += char;
      }
    } else {
      if (char === '"' || char === "'") {
        inQuote = char;
      } else if (/\s/.test(char)) {
        if (current.length > 0) {
          tokens.push(current);
          current = '';
        }
      } else {
        current += char;
      }
    }
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  return tokens;
}

/**
 * Parses a structured filter query with prefixes:
 * - topic:<value> / t:<value>
 * - payload:<value> / body:<value> / p:<value> / b:<value> / msg:<value>
 * - qos:<0|1|2> / q:<0|1|2>
 * - dir:<in|out> / direction:<in|out> / d:<in|out>
 * - retain:<true|false> / retained:<true|false> / r:<true|false>
 * - broker:<value> / conn:<value>
 * - plain text terms (searches topic and payload)
 */
export function parseFilterQuery(query: string): ParsedFilter {
  const raw = (query || '').trim();
  if (!raw) {
    return {
      raw: '',
      isEmpty: true,
      topics: [],
      payloads: [],
      qos: null,
      direction: null,
      retain: null,
      brokers: [],
      textTerms: [],
      tokens: [],
      hasPrefixFilters: false,
    };
  }

  const rawTokens = tokenizeQuery(raw);
  const topics: string[] = [];
  const payloads: string[] = [];
  let qos: number | null = null;
  let direction: 'incoming' | 'outgoing' | null = null;
  let retain: boolean | null = null;
  const brokers: string[] = [];
  const textTerms: string[] = [];
  const tokens: FilterToken[] = [];
  let hasPrefixFilters = false;

  for (const token of rawTokens) {
    const colonIdx = token.indexOf(':');

    if (colonIdx > 0) {
      const key = token.slice(0, colonIdx).toLowerCase();
      const val = token.slice(colonIdx + 1);

      if (key === 'topic' || key === 't') {
        if (val) {
          topics.push(val);
          tokens.push({ type: 'topic', key, value: val, raw: token });
          hasPrefixFilters = true;
        }
      } else if (key === 'payload' || key === 'body' || key === 'p' || key === 'b' || key === 'msg') {
        if (val) {
          payloads.push(val);
          tokens.push({ type: 'payload', key, value: val, raw: token });
          hasPrefixFilters = true;
        }
      } else if (key === 'qos' || key === 'q') {
        const parsedQos = /^[0-2]$/.test(val) ? Number(val) : NaN;
        if (!isNaN(parsedQos) && parsedQos >= 0 && parsedQos <= 2) {
          qos = parsedQos;
          tokens.push({ type: 'qos', key, value: String(parsedQos), raw: token });
          hasPrefixFilters = true;
        } else {
          textTerms.push(token);
          tokens.push({ type: 'text', value: token, raw: token });
        }
      } else if (key === 'dir' || key === 'direction' || key === 'd') {
        const lowerVal = val.toLowerCase();
        if (lowerVal === 'in' || lowerVal === 'incoming' || lowerVal === 'rx' || lowerVal === 'recv') {
          direction = 'incoming';
          tokens.push({ type: 'dir', key, value: 'incoming', raw: token });
          hasPrefixFilters = true;
        } else if (lowerVal === 'out' || lowerVal === 'outgoing' || lowerVal === 'tx' || lowerVal === 'send') {
          direction = 'outgoing';
          tokens.push({ type: 'dir', key, value: 'outgoing', raw: token });
          hasPrefixFilters = true;
        } else {
          textTerms.push(token);
          tokens.push({ type: 'text', value: token, raw: token });
        }
      } else if (key === 'retain' || key === 'retained' || key === 'r') {
        const lowerVal = val.toLowerCase();
        if (lowerVal === 'true' || lowerVal === '1' || lowerVal === 'yes') {
          retain = true;
          tokens.push({ type: 'retain', key, value: 'true', raw: token });
          hasPrefixFilters = true;
        } else if (lowerVal === 'false' || lowerVal === '0' || lowerVal === 'no') {
          retain = false;
          tokens.push({ type: 'retain', key, value: 'false', raw: token });
          hasPrefixFilters = true;
        } else {
          textTerms.push(token);
          tokens.push({ type: 'text', value: token, raw: token });
        }
      } else if (key === 'broker' || key === 'conn' || key === 'server') {
        if (val) {
          brokers.push(val);
          tokens.push({ type: 'broker', key, value: val, raw: token });
          hasPrefixFilters = true;
        }
      } else {
        textTerms.push(token);
        tokens.push({ type: 'text', value: token, raw: token });
      }
    } else {
      textTerms.push(token);
      tokens.push({ type: 'text', value: token, raw: token });
    }
  }

  const isEmpty =
    topics.length === 0 &&
    payloads.length === 0 &&
    qos === null &&
    direction === null &&
    retain === null &&
    brokers.length === 0 &&
    textTerms.length === 0;

  return {
    raw,
    isEmpty,
    topics,
    payloads,
    qos,
    direction,
    retain,
    brokers,
    textTerms,
    tokens,
    hasPrefixFilters,
  };
}

/**
 * Checks whether a single message satisfies the parsed filter criteria.
 */
export function matchesFilter(message: MessageLike, parsed: ParsedFilter): boolean {
  if (parsed.isEmpty) return true;

  // 1. Topic prefixes
  if (parsed.topics.length > 0) {
    const msgTopic = (message.topic || '').toLowerCase();
    for (const t of parsed.topics) {
      if (!msgTopic.includes(t.toLowerCase())) {
        return false;
      }
    }
  }

  // 2. Payload prefixes
  if (parsed.payloads.length > 0) {
    const msgPayload = (message.payload || '').toLowerCase();
    for (const p of parsed.payloads) {
      if (!msgPayload.includes(p.toLowerCase())) {
        return false;
      }
    }
  }

  // 3. QoS prefix
  if (parsed.qos !== null) {
    if (message.qos !== parsed.qos) {
      return false;
    }
  }

  // 4. Direction prefix
  if (parsed.direction !== null) {
    if (message.direction !== parsed.direction) {
      return false;
    }
  }

  // 5. Retain prefix
  if (parsed.retain !== null) {
    if (Boolean(message.retain) !== parsed.retain) {
      return false;
    }
  }

  // 6. Broker prefix (for global stream)
  if (parsed.brokers.length > 0) {
    const brokerName = (message.connName || '').toLowerCase();
    for (const b of parsed.brokers) {
      if (!brokerName.includes(b.toLowerCase())) {
        return false;
      }
    }
  }

  // 7. Plain text terms (case-insensitive substring across topic, payload, and broker name)
  if (parsed.textTerms.length > 0) {
    const msgTopic = (message.topic || '').toLowerCase();
    const msgPayload = (message.payload || '').toLowerCase();
    const msgBroker = (message.connName || '').toLowerCase();

    for (const term of parsed.textTerms) {
      const termLower = term.toLowerCase();
      const match =
        msgTopic.includes(termLower) ||
        msgPayload.includes(termLower) ||
        (Boolean(message.connName) && msgBroker.includes(termLower));
      if (!match) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Filter an array of messages using a raw search query string.
 */
export function filterMessages<T extends MessageLike>(messages: T[], query: string): T[] {
  const parsed = parseFilterQuery(query);
  if (parsed.isEmpty) return messages;
  return messages.filter((m) => matchesFilter(m, parsed));
}

/**
 * Remove a specific raw token from a query string.
 */
export function removeTokenFromQuery(query: string, tokenRaw: string): string {
  const rawTokens = query.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const remaining = rawTokens.filter(
    (t) =>
      t !== tokenRaw &&
      t !== `"${tokenRaw}"` &&
      t !== `'${tokenRaw}'` &&
      t.replace(/^([^:]+:)["'](.*)["']$/, '$1$2') !== tokenRaw
  );
  return remaining.join(' ');
}

/**
 * Append a prefix keyword to the query.
 */
export function appendPrefixToQuery(query: string, prefix: string): string {
  const trimmed = (query || '').trim();
  if (!trimmed) return prefix;
  return `${trimmed} ${prefix}`;
}

