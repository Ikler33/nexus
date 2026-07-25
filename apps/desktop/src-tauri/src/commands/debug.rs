//! Журнал действий UI (режим отладки, запрос владельца 2026-06-11): фронт шлёт СОБЫТИЯ интерфейса
//! («открыл дайджест», «отправил вопрос в чат (web)»), бэкенд пишет их общим tracing-потоком —
//! в stdout и файловый журнал (`lib.rs::log_dir`). Зачем: отчёты вида «кликнул — ничего не
//! произошло» невоспроизводимы без следа; журнал показывает, дошло ли действие до обработчика.
//!
//! Приватность (принцип AC-SEC-6): только имена действий и метаданные (режим, длины, коды ошибок);
//! контент заметок/вопросов/статей сюда НЕ попадает — фронт-хелпер `logUi` это документирует.
//!
//! U12: `export_text_to_path` — минимальный write helper для redacted diag JSON (≤1 MiB).

use crate::error::{AppError, AppResult};

/// Пишет UI-событие в журнал. Принимаем как есть (best-effort): это отладочный след, не телеметрия —
/// никуда не уходит, живёт в локальном файле.
#[tauri::command]
pub fn log_ui_event(event: String, detail: Option<String>) {
    tracing::info!(target: "ui", event = %event, detail = %detail.unwrap_or_default(), "ui");
}

/// Макс. размер текста для support-export (diag pack JSON). 1 MiB — хватает с запасом.
const MAX_EXPORT_TEXT_BYTES: usize = 1_048_576;

/// U12: записать UTF-8 текст по пути, выбранному OS save-диалогом (diag pack и т.п.).
/// Не читает vault; не логирует content. Отклоняет oversized payload.
#[tauri::command]
pub async fn export_text_to_path(path: String, content: String) -> AppResult<()> {
    if path.trim().is_empty() {
        return Err(AppError::Msg("export path is empty".into()));
    }
    if content.len() > MAX_EXPORT_TEXT_BYTES {
        return Err(AppError::Msg(format!(
            "export too large: {} bytes (max {MAX_EXPORT_TEXT_BYTES})",
            content.len()
        )));
    }
    tokio::fs::write(&path, content.as_bytes())
        .await
        .map_err(|e| AppError::Msg(format!("export write failed: {e}")))?;
    Ok(())
}
