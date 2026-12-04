import type React from 'react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { Menu, MenuItem, CheckMenuItem, PredefinedMenuItem } from '@tauri-apps/api/menu';
import { LogicalPosition } from '@tauri-apps/api/dpi';
import { api, message, type Button, type ButtonInput, type Kind } from './api';
import { AppIcon, COLORS, colorName } from './Tile';
import { s as t } from './i18n';
import { Folder, SquareGrid, UpDownChevron, WarningTriangle } from './symbols';

interface Props {
  initial?: Button;
  /** Opened because the working folder was not found. Shows that row as a warning and focuses the working folder button. */
  cwdMissing?: boolean;
  onSave: (input: ButtonInput) => Promise<void>;
  onClose: () => void;
}

const empty: ButtonInput = { name: '', icon: '', color: COLORS[0], kind: 'url', url: '', command: '', cwd: '' };

/** Folder name as Finder shows it (last path component). */
const folderName = (path: string) => path.replace(/\/$/, '').split('/').pop() || path;

type PopupItem = { text: string; checked?: boolean; action: () => void } | 'separator';

/** Show a native macOS menu right below the button, like NSPopUpButton. */
async function popup(anchor: HTMLElement, items: PopupItem[]) {
  const built = await Promise.all(items.map(item => item === 'separator'
    ? PredefinedMenuItem.new({ item: 'Separator' })
    : item.checked !== undefined
      ? CheckMenuItem.new({ text: item.text, checked: item.checked, action: item.action })
      : MenuItem.new({ text: item.text, action: item.action })));
  const r = anchor.getBoundingClientRect();
  await (await Menu.new({ items: built })).popup(new LogicalPosition(r.left, r.bottom + 4));
}

function Row({ label, children, top, htmlFor }: { label: string; children: ReactNode; top?: boolean; htmlFor?: string }) {
  return (
    <div className={top ? 'row top' : 'row'}>
      <label className="row-label" htmlFor={htmlFor}>{label}</label>
      <div className="row-control">{children}</div>
    </div>
  );
}

export default function ButtonSheet({ initial, cwdMissing, onSave, onClose }: Props) {
  const [form, setForm] = useState<ButtonInput>(() => {
    if (!initial) return empty;
    const { name, icon, color, kind, url, command, cwd } = initial;
    return { name, icon, color, kind, url, command, cwd };
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLButtonElement>(null);
  const missing = !!cwdMissing && !!initial && form.cwd === initial.cwd && form.cwd !== '';

  useEffect(() => { (cwdMissing ? folderRef.current : nameRef.current)?.focus(); }, [cwdMissing]);

  const set = <K extends keyof ButtonInput>(key: K, value: ButtonInput[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setError('');
  };
  const ready = form.name.trim() !== '' && (form.kind === 'url' ? form.url.trim() !== '' : form.command.trim() !== '');

  function dismiss() {
    setClosing(true);
    window.setTimeout(onClose, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
  }

  const formRef = useRef<HTMLFormElement>(null);

  // Like a macOS sheet, wherever focus is, Esc and ⌘. cancel and Return triggers the default button.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' || (e.metaKey && e.key === '.')) { e.preventDefault(); dismiss(); return; }
      const inText = (e.target as HTMLElement).closest('textarea');
      if (e.key === 'Enter' && !inText && !e.isComposing && formRef.current && !formRef.current.contains(e.target as Node)) {
        e.preventDefault();
        formRef.current.requestSubmit();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      setError(message(err));
      setSaving(false);
    }
  }

  const iconRef = useRef<HTMLInputElement>(null);
  function pickEmoji() {
    iconRef.current?.focus();
    api.showCharacterPalette().catch(() => {});
  }

  const host = (() => { try { return new URL(form.url).host; } catch { return ''; } })();
  const summary = form.kind === 'url'
    ? [t.kindUrl, host].filter(Boolean).join(' · ')
    : [t.kindCommand, form.command.trim().split('\n')[0]].filter(Boolean).join(' · ');

  async function chooseFolder() {
    const picked = await open({ directory: true, multiple: false, defaultPath: form.cwd || undefined, title: t.chooseFolder });
    if (typeof picked === 'string') set('cwd', picked);
  }

  return (
    <div className={closing ? 'sheet-scrim closing' : 'sheet-scrim'}>
      <form ref={formRef} className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onSubmit={submit}>
        <header className="sheet-header">
          <button type="button" className="header-icon" aria-label={t.chooseEmoji} title={t.chooseEmoji} onClick={pickEmoji}>
            {form.name.trim() || form.icon
              ? <AppIcon icon={form.icon} name={form.name} color={form.color} size={52} />
              : <span className="app-icon blank" style={{ '--tint': form.color, '--size': '52px' } as React.CSSProperties}>
                  <span className="app-icon-face"><SquareGrid size={24} /></span>
                </span>}
          </button>
          <div className="sheet-heading">
            <h1 id="sheet-title">{initial ? t.infoTitle(form.name.trim() || initial.name) : t.newApp}</h1>
            {initial && <p title={summary}>{summary}</p>}
          </div>
        </header>

        <section className="group">
          <Row label={t.name} htmlFor="f-name">
            <input id="f-name" ref={nameRef} className="field" value={form.name} placeholder={t.required}
              onChange={e => set('name', e.target.value)} />
          </Row>
          <Row label={t.icon}>
            {/* Receives the emoji chosen in the Character Viewer. Invisible, but must be focusable. */}
            <input ref={iconRef} className="palette-sink" aria-hidden tabIndex={-1} value=""
              onChange={e => { const g = [...e.target.value]; if (g.length) set('icon', g[g.length - 1]); }} />
            <button type="button" className="popup-button" aria-haspopup="menu"
              onClick={e => popup(e.currentTarget, [
                { text: t.automatic, checked: !form.icon, action: () => set('icon', '') },
                'separator',
                { text: t.chooseEmojiEllipsis, action: pickEmoji },
              ])}>
              <span className={form.icon ? 'popup-value emoji-value' : 'popup-value'}>{form.icon || t.automatic}</span>
              <UpDownChevron />
            </button>
          </Row>
          <Row label={t.color}>
            <div className="swatches" role="radiogroup" aria-label={t.color}>
              {COLORS.map(c => (
                <button type="button" key={c} role="radio" aria-checked={form.color === c} aria-label={colorName(c)}
                  title={colorName(c)} className="swatch" style={{ background: c }} onClick={() => set('color', c)} />
              ))}
            </div>
          </Row>
        </section>

        <section className="group">
          <Row label={t.action}>
            <div className="segmented" role="radiogroup" aria-label={t.action}>
              {([['url', t.kindUrl], ['command', t.kindCommand]] as [Kind, string][]).map(([k, text]) => (
                <button type="button" key={k} role="radio" aria-checked={form.kind === k}
                  className={form.kind === k ? 'segment on' : 'segment'} onClick={() => set('kind', k)}>{text}</button>
              ))}
            </div>
          </Row>
          {form.kind === 'url' ? (
            <Row label={t.address} htmlFor="f-url">
              <input id="f-url" className="field" value={form.url} placeholder={t.required} spellCheck={false}
                autoCapitalize="off" autoCorrect="off" onChange={e => set('url', e.target.value)} />
            </Row>
          ) : (
            <>
              <Row label={t.command} htmlFor="f-cmd" top>
                <textarea id="f-cmd" className="field mono" rows={3} value={form.command} placeholder={t.required}
                  spellCheck={false} autoCapitalize="off" autoCorrect="off" onChange={e => set('command', e.target.value)} />
              </Row>
              <Row label={t.workingFolder}>
                <div className={missing ? 'path missing' : 'path'}>
                  <button type="button" ref={folderRef} className="popup-button folder" aria-haspopup="menu" title={form.cwd || undefined}
                    onClick={e => popup(e.currentTarget, [
                      { text: t.homeFolder, checked: !form.cwd, action: () => set('cwd', '') },
                      ...(form.cwd ? [{ text: folderName(form.cwd), checked: true, action: () => {} }] : []),
                      'separator',
                      { text: t.other, action: chooseFolder },
                    ])}>
                    {missing ? <WarningTriangle /> : <Folder />}
                    <span className="popup-value">{form.cwd ? folderName(form.cwd) : t.homeFolder}</span>
                    <UpDownChevron />
                  </button>
                </div>
              </Row>
              <Row label={t.openAfterRun} htmlFor="f-open">
                <input id="f-open" className="field" value={form.url} placeholder={t.optional} spellCheck={false}
                  autoCapitalize="off" autoCorrect="off" onChange={e => set('url', e.target.value)} />
              </Row>
            </>
          )}
        </section>
        {missing && (
          <p className="form-warning" role="status"><WarningTriangle />{t.folderMissing(folderName(form.cwd))}</p>
        )}
        {form.kind === 'command' && (
          <p className="footnote">{t.footnote}</p>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <footer className="sheet-footer">
          <button type="button" className="push" onClick={dismiss}>{t.cancel}</button>
          <button type="submit" className="push default" disabled={!ready || saving}>{initial ? t.done : t.add}</button>
        </footer>
      </form>
    </div>
  );
}

