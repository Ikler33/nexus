import { invoke } from '@tauri-apps/api/core';
import { save as saveDialog } from '@tauri-apps/plugin-dialog';
import type { DiagPack } from '../../diagnostics/types';
import * as mockDiagnostics from '../../mock/diagnostics';
import { isTauri } from '../bridge';

/**
 * Diagnostics-домен (U12): redacted support pack + latest app log export.
 * fs в доверенном бэкенде; путь выбирает пользователь OS-диалогом.
 * Bridge-исключения (см. `../bridge.ts`): путь с OS-диалогом → dialog, затем invoke
 * (как backup / news.exportLogs).
 */
export const diagnostics = {
  /**
   * Save diag pack JSON via save-dialog (`orvin-diag.json`).
   * Returns path or null if cancelled.
   */
  exportPackToFile: async (pack: DiagPack): Promise<string | null> => {
    if (!isTauri()) return mockDiagnostics.exportPackToFile(pack);
    const path = await saveDialog({
      defaultPath: 'orvin-diag.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (!path) return null;
    const content = JSON.stringify(pack, null, 2);
    await invoke<void>('export_text_to_path', { path, content });
    return path;
  },

  /**
   * Copy latest full app log via save-dialog (`orvin-app.log`).
   * Uses existing backend `export_news_logs` (W-39 — latest app log, not news-only).
   * Returns path or null if cancelled.
   */
  exportLatestLog: async (): Promise<string | null> => {
    if (!isTauri()) return mockDiagnostics.exportLatestLog();
    const path = await saveDialog({
      defaultPath: 'orvin-app.log',
      filters: [{ name: 'Log', extensions: ['log'] }],
    });
    if (!path) return null;
    await invoke<void>('export_news_logs', { path });
    return path;
  },
};
