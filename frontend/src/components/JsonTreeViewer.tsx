import React, { useState, useMemo, useCallback } from 'react';
import { ChevronRight, ChevronDown, Copy, Check, Search, Code, CornerDownRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export interface JsonTreeViewerProps {
    data: unknown;
    initialExpandedDepth?: number;
    className?: string;
    showControls?: boolean;
}

type JsonPrimitive = string | number | boolean | null | undefined;

function getDataType(val: unknown): 'string' | 'number' | 'boolean' | 'null' | 'undefined' | 'object' | 'array' {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (Array.isArray(val)) return 'array';
    return typeof val as any;
}

function formatPathKey(parentPath: string, key: string | number, isArray: boolean): string {
    if (isArray) {
        return parentPath ? `${parentPath}[${key}]` : `[${key}]`;
    }
    // If key contains special characters, use bracket notation
    if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(String(key))) {
        return parentPath ? `${parentPath}.${key}` : String(key);
    }
    return parentPath ? `${parentPath}["${key}"]` : `["${key}"]`;
}

interface TreeNodeProps {
    name?: string | number;
    value: unknown;
    path: string;
    depth: number;
    isArrayItem?: boolean;
    isLast?: boolean;
    expandedMap: Record<string, boolean>;
    toggleExpand: (path: string) => void;
    filter: string;
    onCopyPath: (path: string) => void;
    onCopyValue: (val: unknown) => void;
}

const TreeNode: React.FC<TreeNodeProps> = React.memo(({
    name,
    value,
    path,
    depth,
    isArrayItem = false,
    isLast = true,
    expandedMap,
    toggleExpand,
    filter,
    onCopyPath,
    onCopyValue,
}) => {
    const type = getDataType(value);
    const isComposite = type === 'object' || type === 'array';
    const isExpanded = expandedMap[path] ?? (depth < 2);

    const [copied, setCopied] = useState(false);

    const handleCopyVal = (e: React.MouseEvent) => {
        e.stopPropagation();
        onCopyValue(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
    };

    const handleCopyKeyPath = (e: React.MouseEvent) => {
        e.stopPropagation();
        onCopyPath(path);
    };

    // Filter matching
    const matchesFilter = useMemo(() => {
        if (!filter) return true;
        const q = filter.toLowerCase();
        if (name !== undefined && String(name).toLowerCase().includes(q)) return true;
        if (!isComposite && String(value).toLowerCase().includes(q)) return true;
        if (path.toLowerCase().includes(q)) return true;
        return false;
    }, [filter, name, value, isComposite, path]);

    // Render Primitives
    const renderPrimitive = (val: JsonPrimitive, valType: string) => {
        switch (valType) {
            case 'string':
                return (
                    <span 
                        className="text-emerald-700 dark:text-emerald-400 font-mono select-text break-all cursor-pointer hover:underline"
                        title="Click to copy value"
                        onClick={handleCopyVal}
                    >
                        "{String(val)}"
                    </span>
                );
            case 'number':
                return (
                    <span 
                        className="text-amber-800 dark:text-amber-400 font-mono font-medium select-text cursor-pointer hover:underline"
                        title="Click to copy value"
                        onClick={handleCopyVal}
                    >
                        {String(val)}
                    </span>
                );
            case 'boolean':
                return (
                    <span 
                        className="text-blue-700 dark:text-blue-400 font-mono font-semibold select-text cursor-pointer hover:underline"
                        title="Click to copy value"
                        onClick={handleCopyVal}
                    >
                        {String(val)}
                    </span>
                );
            case 'null':
                return (
                    <span 
                        className="text-blue-700 dark:text-blue-400 font-mono italic select-text cursor-pointer hover:underline"
                        title="Click to copy value"
                        onClick={handleCopyVal}
                    >
                        null
                    </span>
                );
            case 'undefined':
                return <span className="text-muted-foreground/60 font-mono italic select-text">undefined</span>;
            default:
                return <span className="text-foreground font-mono select-text">{String(val)}</span>;
        }
    };

    if (isComposite) {
        const isArr = type === 'array';
        const entries = isArr 
            ? (value as unknown[]).map((v, i) => [i, v] as [number, unknown])
            : Object.entries(value as Record<string, unknown>);
        const count = entries.length;

        return (
            <div className={cn("flex flex-col text-xs font-mono select-text", !matchesFilter && filter && "opacity-40")}>
                {/* Node Line */}
                <div 
                    className="group flex items-center py-0.5 px-1.5 rounded-sm hover:bg-muted/40 transition-colors cursor-pointer"
                    onClick={() => toggleExpand(path)}
                >
                    {/* Chevron Toggle */}
                    <button
                        type="button"
                        className="h-4 w-4 shrink-0 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors mr-0.5 cursor-pointer"
                        aria-label={isExpanded ? "Collapse" : "Expand"}
                    >
                        {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                        )}
                    </button>

                    {/* Key or Index */}
                    {name !== undefined && (
                        <span 
                            className={cn(
                                "mr-1 font-semibold select-text hover:text-primary transition-colors cursor-pointer",
                                isArrayItem ? "text-muted-foreground text-[11px]" : "text-foreground"
                            )}
                            title={`Path: ${path} (Click to copy)`}
                            onClick={handleCopyKeyPath}
                        >
                            {isArrayItem ? `[${name}]` : `"${name}"`}:
                        </span>
                    )}

                    {/* Collapsed Preview vs Expanded Opening Bracket */}
                    {isExpanded ? (
                        <span className="text-muted-foreground font-bold select-none">
                            {isArr ? '[' : '{'}
                        </span>
                    ) : (
                        <div className="flex items-center gap-1.5 select-none">
                            <span className="text-muted-foreground font-bold">
                                {isArr ? '[...]' : '{...}'}
                            </span>
                            <span className="text-[10px] text-muted-foreground/80 bg-muted/50 px-1.5 py-0.2 rounded border border-border/40">
                                {count} {count === 1 ? (isArr ? 'item' : 'key') : (isArr ? 'items' : 'keys')}
                            </span>
                            {!isLast && <span className="text-muted-foreground">,</span>}
                        </div>
                    )}

                    {/* Hover Actions */}
                    <div className="ml-auto opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 pl-2 transition-opacity">
                        <button
                            type="button"
                            onClick={handleCopyKeyPath}
                            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer transition-colors"
                            title={`Copy Path: ${path}`}
                        >
                            <Code className="w-3 h-3" />
                        </button>
                        <button
                            type="button"
                            onClick={handleCopyVal}
                            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer transition-colors"
                            title="Copy Object JSON"
                        >
                            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                    </div>
                </div>

                {/* Children */}
                {isExpanded && (
                    <div className="pl-4 ml-2 border-l border-border/50 flex flex-col space-y-0.5 my-0.5">
                        {count === 0 ? (
                            <span className="text-muted-foreground/60 text-[11px] italic py-0.5 pl-1.5">
                                (empty)
                            </span>
                        ) : (
                            entries.map(([childKey, childVal], idx) => {
                                const childPath = formatPathKey(path, childKey, isArr);
                                return (
                                    <TreeNode
                                        key={String(childKey)}
                                        name={childKey}
                                        value={childVal}
                                        path={childPath}
                                        depth={depth + 1}
                                        isArrayItem={isArr}
                                        isLast={idx === count - 1}
                                        expandedMap={expandedMap}
                                        toggleExpand={toggleExpand}
                                        filter={filter}
                                        onCopyPath={onCopyPath}
                                        onCopyValue={onCopyValue}
                                    />
                                );
                            })
                        )}
                    </div>
                )}

                {/* Closing Bracket */}
                {isExpanded && (
                    <div className="flex items-center pl-6 text-muted-foreground font-bold select-none py-0.5">
                        <span>{isArr ? ']' : '}'}</span>
                        {!isLast && <span className="text-muted-foreground">,</span>}
                    </div>
                )}
            </div>
        );
    }

    // Leaf Primitive Node
    return (
        <div className={cn("group flex items-center py-0.5 px-1.5 rounded-sm hover:bg-muted/40 transition-colors text-xs font-mono select-text", !matchesFilter && filter && "opacity-40")}>
            <div className="w-4 shrink-0 flex items-center justify-center mr-0.5">
                <CornerDownRight className="w-2.5 h-2.5 text-muted-foreground/40" />
            </div>

            {name !== undefined && (
                <span 
                    className={cn(
                        "mr-1 font-semibold select-text hover:text-primary transition-colors cursor-pointer",
                        isArrayItem ? "text-zinc-400 text-[11px]" : "text-foreground"
                    )}
                    title={`Path: ${path} (Click to copy)`}
                    onClick={handleCopyKeyPath}
                >
                    {isArrayItem ? `[${name}]` : `"${name}"`}:
                </span>
            )}

            <div className="flex items-center gap-1 min-w-0">
                {renderPrimitive(value as JsonPrimitive, type)}
                {!isLast && <span className="text-muted-foreground select-none">,</span>}
            </div>

            {/* Hover Actions */}
            <div className="ml-auto opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 pl-2 transition-opacity">
                <button
                    type="button"
                    onClick={handleCopyKeyPath}
                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer transition-colors"
                    title={`Copy Path: ${path}`}
                >
                    <Code className="w-3 h-3" />
                </button>
                <button
                    type="button"
                    onClick={handleCopyVal}
                    className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer transition-colors"
                    title="Copy Value"
                >
                    {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
            </div>
        </div>
    );
});

TreeNode.displayName = 'TreeNode';

export const JsonTreeViewer: React.FC<JsonTreeViewerProps> = ({
    data,
    initialExpandedDepth = 2,
    className,
    showControls = true,
}) => {
    const [filter, setFilter] = useState('');
    const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

    // Parse input data if given as string
    const parsedData = useMemo(() => {
        if (typeof data === 'string') {
            try {
                return JSON.parse(data);
            } catch {
                return data;
            }
        }
        return data;
    }, [data]);

    const isParsedComposite = typeof parsedData === 'object' && parsedData !== null;

    // Collect all composite paths recursively
    const allCompositePaths = useMemo(() => {
        const paths: string[] = [];
        function walk(node: unknown, currentPath: string) {
            if (typeof node === 'object' && node !== null) {
                paths.push(currentPath);
                if (Array.isArray(node)) {
                    node.forEach((item, idx) => walk(item, formatPathKey(currentPath, idx, true)));
                } else {
                    Object.entries(node).forEach(([k, v]) => walk(v, formatPathKey(currentPath, k, false)));
                }
            }
        }
        if (isParsedComposite) {
            walk(parsedData, 'root');
        }
        return paths;
    }, [parsedData, isParsedComposite]);

    const toggleExpand = useCallback((path: string) => {
        setExpandedMap((prev) => {
            const current = prev[path] ?? false;
            return { ...prev, [path]: !current };
        });
    }, []);

    const handleExpandAll = () => {
        const next: Record<string, boolean> = {};
        allCompositePaths.forEach((p) => {
            next[p] = true;
        });
        setExpandedMap(next);
        toast.info("Expanded all nodes");
    };

    const handleCollapseAll = () => {
        const next: Record<string, boolean> = {};
        allCompositePaths.forEach((p) => {
            next[p] = false;
        });
        setExpandedMap(next);
        toast.info("Collapsed all nodes");
    };

    const handleCopyPath = (path: string) => {
        // Strip leading 'root.' or 'root'
        const cleanPath = path === 'root' ? '$' : path.replace(/^root\./, '').replace(/^root/, '$');
        navigator.clipboard.writeText(cleanPath);
        toast.success(`Copied path: ${cleanPath}`);
    };

    const handleCopyValue = (val: unknown) => {
        let text = '';
        if (typeof val === 'object' && val !== null) {
            text = JSON.stringify(val, null, 2);
        } else {
            text = String(val ?? '');
        }
        navigator.clipboard.writeText(text);
        toast.success("Copied value to clipboard");
    };

    const handleCopyAll = () => {
        const text = typeof parsedData === 'object' 
            ? JSON.stringify(parsedData, null, 2)
            : String(parsedData);
        navigator.clipboard.writeText(text);
        toast.success("Full JSON payload copied");
    };

    if (parsedData === null || parsedData === undefined) {
        return (
            <div className="p-4 text-xs font-mono text-muted-foreground text-center italic">
                (empty payload)
            </div>
        );
    }

    if (!isParsedComposite) {
        return (
            <div className="p-4 text-xs font-mono flex flex-col gap-2">
                <div className="text-muted-foreground text-[11px]">Non-object payload:</div>
                <div className="p-2.5 rounded bg-muted/20 border border-border text-foreground break-all select-text">
                    {String(parsedData)}
                </div>
            </div>
        );
    }

    return (
        <div className={cn("flex flex-col h-full overflow-hidden text-foreground select-text", className)}>
            {/* Toolbar */}
            {showControls && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-card/40 shrink-0 select-none">
                    <div className="relative flex-1 max-w-xs flex items-center">
                        <Search className="w-3 h-3 text-muted-foreground absolute left-2 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Filter keys or values..."
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                            className="h-6.5 w-full rounded border border-input bg-background/50 pl-7 pr-2 text-[11px] font-mono placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:bg-background"
                        />
                        {filter && (
                            <button
                                type="button"
                                onClick={() => setFilter('')}
                                className="absolute right-1.5 text-muted-foreground hover:text-foreground text-xs leading-none cursor-pointer"
                            >
                                ×
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={handleExpandAll}
                            className="h-6.5 px-2 text-[10px] font-mono font-medium rounded border border-border bg-background hover:bg-accent text-foreground transition-colors cursor-pointer"
                            title="Expand all tree nodes"
                        >
                            + Expand All
                        </button>
                        <button
                            type="button"
                            onClick={handleCollapseAll}
                            className="h-6.5 px-2 text-[10px] font-mono font-medium rounded border border-border bg-background hover:bg-accent text-foreground transition-colors cursor-pointer"
                            title="Collapse all tree nodes"
                        >
                            - Collapse All
                        </button>
                        <button
                            type="button"
                            onClick={handleCopyAll}
                            className="h-6.5 px-2 text-[10px] font-mono font-medium rounded border border-border bg-background hover:bg-accent text-foreground flex items-center gap-1 transition-colors cursor-pointer"
                            title="Copy full JSON payload"
                        >
                            <Copy className="w-3 h-3 text-muted-foreground" />
                            <span>Copy All</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Tree View Content */}
            <div className="flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed">
                <TreeNode
                    value={parsedData}
                    path="root"
                    depth={0}
                    expandedMap={expandedMap}
                    toggleExpand={toggleExpand}
                    filter={filter}
                    onCopyPath={handleCopyPath}
                    onCopyValue={handleCopyValue}
                />
            </div>
        </div>
    );
};

export default JsonTreeViewer;
