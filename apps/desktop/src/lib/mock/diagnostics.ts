import type { DiagPack } from '../diagnostics/types';

/**
 * Мок diagnostics (U12) для browser/vitest: fs нет — возвращаем фиктивные пути.
 * Имена команд (`export_text_to_path` / `export_news_logs`) зеркалятся в API-слое.
 */
export async function exportPackToFile(pack: DiagPack): Promise<string | null> {
  void pack;
  return 'orvin-diag.json';
}

export async function exportLatestLog(): Promise<string | null> {
  return 'orvin-app.log';
}
