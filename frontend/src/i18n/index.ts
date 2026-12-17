export type Locale = 'en' | 'zh';

const dictionaries: Record<Locale, Record<string, string>> = {
    en: {
        'nav.connections': 'Connections',
        'nav.globalStream': 'Global Stream',
        'action.newConnection': 'New Connection',
        'action.exportMessages': 'Export Messages',
        'action.checkUpdates': 'Check for Updates',
        'status.connected': 'Connected',
        'status.disconnected': 'Disconnected',
    },
    zh: {
        'nav.connections': '连接管理',
        'nav.globalStream': '全局消息流',
        'action.newConnection': '新建连接',
        'action.exportMessages': '导出消息',
        'action.checkUpdates': '检查更新',
        'status.connected': '已连接',
        'status.disconnected': '未连接',
    },
};

export function t(locale: Locale, key: string): string {
    return dictionaries[locale]?.[key] ?? dictionaries.en[key] ?? key;
}
