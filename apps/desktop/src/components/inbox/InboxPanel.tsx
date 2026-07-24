import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { FilePlus, Inbox, ListChecks, RefreshCw, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useFocusTrap } from '../../hooks/useFocusTrap';
import { discard, loadInbox, toNote, toTask } from '../../lib/inbox/actions';
import type { InboxItem } from '../../lib/inbox/parse';
import { tauriApi } from '../../lib/tauri-api';
import { useUIStore } from '../../stores/ui';
import { useVaultStore } from '../../stores/vault';
import { BrandThinking } from '../common/BrandThinking';
import styles from './InboxPanel.module.css';

function clampIndex(i: number, len: number): number {
  if (len <= 0) return 0;
  return Math.max(0, Math.min(i, len - 1));
}

/**
 * Панель «Входящие» (INBOX-1 + U11 triage ritual): строки быстрого захвата из Inbox.md (CAP-2) с
 * действиями «В задачу» / «В заметку» / «Удалить» + клавиатура j/k · t/n/d · r · Esc, selected row,
 * count, auto-reload на vault:changed. Офлайн, строгий CSP (текст как узлы).
 *
 * Adversary fix: action lock + ignore key-repeat; monotonic reload generation (stale load ignored).
 */
export function InboxPanel() {
  const { t } = useTranslation();
  const close = useUIStore((s) => s.closeInbox);
  const trapRef = useFocusTrap<HTMLDivElement>(close);
  const hasVault = useVaultStore((s) => s.info != null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIndex, setSelectedIndex] = useState(0);
  /** Blocks concurrent toTask/toNote/discard (keyboard repeat / double-tap). */
  const actingRef = useRef(false);
  /** Monotonic generation: later loadInbox must not overwrite a fresher snapshot. */
  const reloadGen = useRef(0);

  const reload = useCallback(async (opts?: { soft?: boolean }) => {
    const soft = opts?.soft === true;
    const gen = ++reloadGen.current;
    if (!soft) setLoading(true);
    try {
      const next = await loadInbox();
      if (gen !== reloadGen.current) return; // stale response
      setItems(next);
    } finally {
      if (gen === reloadGen.current && !soft) setLoading(false);
      // soft: leave loading as-is (usually false after first paint)
      if (gen === reloadGen.current && soft) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasVault) void reload();
  }, [hasVault, reload]);

  // Clamp selection when list shrinks/grows (after action or vault reload).
  useEffect(() => {
    setSelectedIndex((i) => clampIndex(i, items.length));
  }, [items]);

  // U11: while open, vault edits (capture on disk path) re-load inbox — soft, debounced.
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (!alive || actingRef.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (alive && !actingRef.current) void reload({ soft: true });
      }, 300);
    };
    let unlisten = () => {};
    void tauriApi.events.onVaultChanged(schedule).then((fn) => {
      if (!alive) {
        fn();
        return;
      }
      unlisten = fn;
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      unlisten();
    };
  }, [reload]);

  /** Применяет действие; после успеха «В заметку» закрывает панель (открылась заметка), иначе —
   *  перезагружает список (строки сдвинулись / дрейф). Serialized via actingRef. */
  const run = async (
    item: InboxItem,
    action: (i: InboxItem) => Promise<boolean>,
    navigates = false,
  ) => {
    if (actingRef.current) return;
    actingRef.current = true;
    try {
      const ok = await action(item);
      if (ok && navigates) {
        close();
        return;
      }
      await reload({ soft: true });
    } finally {
      actingRef.current = false;
    }
  };

  const selected = items[selectedIndex];

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
    // OS key-repeat must not fire t/n/d twice (duplicate daily tasks).
    if (e.repeat) return;
    if (actingRef.current) return;

    const key = e.key;
    if (key === 'j' || key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => clampIndex(i + 1, items.length));
      return;
    }
    if (key === 'k' || key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => clampIndex(i - 1, items.length));
      return;
    }
    if (key === 'r') {
      e.preventDefault();
      void reload({ soft: true });
      return;
    }
    if (key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (!selected) return;
    if (key === 't') {
      e.preventDefault();
      void run(selected, toTask);
      return;
    }
    if (key === 'n') {
      e.preventDefault();
      void run(selected, toNote, true);
      return;
    }
    if (key === 'd' || key === 'Backspace') {
      e.preventDefault();
      void run(selected, discard);
    }
  };

  return (
    <div className={styles.backdrop} onClick={close} role="presentation">
      <div
        ref={trapRef}
        tabIndex={-1}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={t('inbox.title')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <header className={styles.head}>
          <span className={styles.iconBox}>
            <Inbox size={16} aria-hidden />
          </span>
          <span className={styles.title}>{t('inbox.title')}</span>
          {!loading && items.length > 0 ? (
            <span className={styles.count} aria-live="polite">
              {t('inbox.count', { count: items.length })}
            </span>
          ) : null}
          <span className={styles.spacer} />
          <button
            className={styles.iconBtn}
            onClick={() => void reload({ soft: true })}
            title={t('inbox.refresh')}
            aria-label={t('inbox.refresh')}
          >
            <RefreshCw size={15} aria-hidden />
          </button>
          <button
            className={styles.iconBtn}
            onClick={close}
            title={t('inbox.close')}
            aria-label={t('inbox.close')}
          >
            <X size={15} aria-hidden />
          </button>
        </header>

        {loading ? (
          <div className={styles.thinking}>
            <BrandThinking size={26} />
            <span className="mt-label">{t('inbox.loading')}</span>
          </div>
        ) : items.length === 0 ? (
          <div className={styles.emptyState}>
            <span className={styles.emptyIcoBox}>
              <Inbox size={22} className={styles.emptyIco} aria-hidden />
            </span>
            <p className={styles.empty}>{t('inbox.empty')}</p>
          </div>
        ) : (
          <ul className={styles.list} role="listbox" aria-label={t('inbox.title')}>
            {items.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <li
                  key={`${item.line}:${item.text}`}
                  className={`${styles.row}${isSelected ? ` ${styles.rowSelected}` : ''}`}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => setSelectedIndex(idx)}
                >
                  <span className={styles.time}>{item.time}</span>
                  <span className={styles.text}>{item.text}</span>
                  <button
                    className={styles.actBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      void run(item, toTask);
                    }}
                    title={t('inbox.toTask')}
                    aria-label={t('inbox.toTask')}
                  >
                    <ListChecks size={14} aria-hidden />
                  </button>
                  <button
                    className={styles.actBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      void run(item, toNote, true);
                    }}
                    title={t('inbox.toNote')}
                    aria-label={t('inbox.toNote')}
                  >
                    <FilePlus size={14} aria-hidden />
                  </button>
                  <button
                    className={`${styles.actBtn} ${styles.danger}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void run(item, discard);
                    }}
                    title={t('inbox.discard')}
                    aria-label={t('inbox.discard')}
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
