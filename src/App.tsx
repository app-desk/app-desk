import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Menu, MenuItem, PredefinedMenuItem } from '@tauri-apps/api/menu';
import { api, message, type Button, type ButtonInput } from './api';
import ButtonSheet from './ButtonSheet';
import Tile from './Tile';
import { MagnifyingGlass, Plus, SquareGrid, XMarkCircleFill } from './symbols';
import { s } from './i18n';
import { alertIcon } from './alertIcon';

type Sheet = { mode: 'create' } | { mode: 'edit'; button: Button; cwdMissing?: boolean } | null;
interface Drag { id: number; pointerId: number; startX: number; startY: number; lastX: number; lastY: number; originX: number; originY: number; moved: boolean }

/** Same value as CWD_MISSING in Rust runner.rs. */
const CWD_MISSING = '[cwd] ';

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const [buttons, setButtons] = useState<Button[] | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [running, setRunning] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [arranging, setArranging] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  /** The info sheet shows the same warning for a missing working folder, however it was opened. */
  const openInfo = async (b: Button) => {
    const cwdMissing = b.kind === 'command' && !(await api.folderExists(b.cwd));
    setSheet({ mode: 'edit', button: b, cwdMissing });
  };
  const [launching, setLaunching] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const tiles = useRef(new Map<number, HTMLDivElement>());
  const lastPos = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<Drag | null>(null);

  const reload = useCallback(async () => {
    try {
      const list = await api.list();
      setButtons(list);
      setOrder(list.map(b => b.id));
    } catch (e) {
      setButtons([]);
      await api.showAlert(s.loadFailed, message(e));
    }
  }, []);
  const pollRunning = useCallback(() => api.running().then(setRunning).catch(() => {}), []);

  useEffect(() => { reload(); }, [reload]);
  // From macOS 26 the system controls are capsule shaped. Controls we draw follow the running OS too.
  useEffect(() => {
    api.macosMajor().then(v => document.documentElement.classList.toggle('modern', v >= 26)).catch(() => {});
  }, []);
  useEffect(() => { pollRunning(); const t = setInterval(pollRunning, 1500); return () => clearInterval(t); }, [pollRunning]);

  const byId = useMemo(() => new Map((buttons ?? []).map(b => [b.id, b])), [buttons]);
  const searching = query.trim() !== '';
  const visible = useMemo(() => {
    const list = order.map(id => byId.get(id)).filter((b): b is Button => !!b);
    if (!searching) return list;
    const q = query.trim().toLowerCase();
    return list.filter(b => b.name.toLowerCase().includes(q));
  }, [order, byId, query, searching]);
  const current = selected != null ? byId.get(selected) ?? null : null;

  // Enable or disable menu bar items to match the selection.
  useEffect(() => { if (arranging) { setSelected(null); setQuery(''); searchRef.current?.blur(); } }, [arranging]);

  useEffect(() => {
    api.updateMenu(!!current, !!current && running.includes(current.id), current?.kind === 'command', !!current?.url).catch(() => {});
  }, [current, running]);

  // When the window is not key, dim the title, selection, and default button as macOS does. The webview's focus/blur
  // can disagree with the NSWindow key state, so follow the window's focus-changed event.
  useEffect(() => {
    const win = getCurrentWindow();
    const set = (focused: boolean) => document.documentElement.classList.toggle('inactive', !focused);
    win.isFocused().then(set).catch(() => {});
    const un = win.onFocusChanged(({ payload }) => set(payload));
    return () => { un.then(f => f()); };
  }, []);

  // When the order changes, slide each icon from its old place to the new one (FLIP).
  useLayoutEffect(() => {
    const animate = !reduceMotion();
    for (const [id, el] of tiles.current) {
      const now = { x: el.offsetLeft, y: el.offsetTop };
      const before = lastPos.current.get(id);
      lastPos.current.set(id, now);
      const d = drag.current;
      if (d && d.moved && id === d.id) {
        // The dragged icon moved to a new place. Put it back under the pointer before painting.
        el.style.transition = 'none';
        el.style.translate = `${d.lastX - d.startX - (now.x - d.originX)}px ${d.lastY - d.startY - (now.y - d.originY)}px`;
        continue;
      }
      if (!animate || !before) continue;
      const dx = before.x - now.x, dy = before.y - now.y;
      if (!dx && !dy) continue;
      el.style.transition = 'none';
      el.style.translate = `${dx}px ${dy}px`;
      el.getBoundingClientRect();
      el.style.transition = 'translate 250ms cubic-bezier(0, 0, 0.2, 1)';
      el.style.translate = '0 0';
    }
  }, [visible]);

  async function run(b: Button) {
    if (!reduceMotion()) { setLaunching(b.id); window.setTimeout(() => setLaunching(null), 700); }
    try {
      await api.run(b.id);
    } catch (e) {
      const text = message(e);
      const cwdMissing = text.startsWith(CWD_MISSING);
      const open = await api.showAlert(s.runFailed(b.name), cwdMissing ? text.slice(CWD_MISSING.length) : text,
        cwdMissing ? s.getInfoEllipsis : undefined, await alertIcon(b));
      if (open) setSheet({ mode: 'edit', button: b, cwdMissing: true });
    }
    pollRunning();
  }

  async function remove(b: Button) {
    const isRunning = running.includes(b.id);
    const ok = await api.confirmDelete(b.name, isRunning, await alertIcon(b)).catch(() => false);
    if (!ok) return;
    try { await api.remove(b.id); } catch (e) { await api.showAlert(s.deleteFailed, message(e)); }
    if (selected === b.id) setSelected(null);
    await reload();
    pollRunning();
  }

  async function stop(b: Button) {
    try { await api.stop(b.id); } catch (e) { await api.showAlert(s.stopFailed, message(e)); }
    window.setTimeout(pollRunning, 400);
  }

  async function showLog(b: Button) {
    try { await api.openLog(b.id); } catch (e) { await api.showAlert(s.logFailed, message(e)); }
  }

  async function showHelp() {
    await api.showAlert(
      s.helpTitle,
      s.helpBody.join('\n\n'),
    );
  }

  async function save(input: ButtonInput) {
    const saved = sheet?.mode === 'edit' ? await api.update(sheet.button.id, input) : await api.create(input);
    setSheet(null);
    await reload();
    setSelected(saved.id);
  }

  async function tileMenu(b: Button) {
    setSelected(b.id);
    const isRunning = running.includes(b.id);
    const items = [
      // Like Finder, the context menu only holds what can be done now. A running command is not run again;
      // if it has an address, 'Open' opens just that address.
      ...(b.kind === 'url' ? [await MenuItem.new({ text: s.open, action: () => run(b) })]
        : !isRunning ? [await MenuItem.new({ text: s.run, action: () => run(b) })]
        : b.url ? [await MenuItem.new({ text: s.open, action: () => run(b) })] : []),
      ...(b.kind === 'command' ? [
        ...(isRunning ? [await MenuItem.new({ text: s.stop, action: () => stop(b) })] : []),
        await MenuItem.new({ text: s.showLog, action: () => showLog(b) }),
      ] : []),
      await PredefinedMenuItem.new({ item: 'Separator' }),
      await MenuItem.new({ text: s.getInfo, action: () => openInfo(b) }),
      await MenuItem.new({ text: s.editOrder, action: () => setArranging(true) }),
      await PredefinedMenuItem.new({ item: 'Separator' }),
      await MenuItem.new({ text: s.deleteEllipsis, action: () => remove(b) }),
    ];
    await (await Menu.new({ items })).popup();
  }

  async function backgroundMenu() {
    setSelected(null);
    const items = [
      await MenuItem.new({ text: s.newAppEllipsis, action: () => setSheet({ mode: 'create' }) }),
      await MenuItem.new({ text: s.editOrder, enabled: (buttons?.length ?? 0) > 1, action: () => setArranging(true) }),
    ];
    await (await Menu.new({ items })).popup();
  }

  // Menu bar items. Rebound every time so that they see the latest state.
  const onMenu = useRef<(id: string) => void>(() => {});
  onMenu.current = (id: string) => {
    if (id === 'help') { showHelp(); return; }
    if (sheet) return;
    if (id === 'new') setSheet({ mode: 'create' });
    else if (id === 'find') { searchRef.current?.focus(); searchRef.current?.select(); }
    else if (id === 'arrange') setArranging(a => !a);
    else if (current && id === 'info') openInfo(current);
    else if (current && id === 'run') run(current);
    else if (current && id === 'stop') stop(current);
    else if (current && id === 'log') showLog(current);
    else if (current && id === 'delete') remove(current);
  };
  useEffect(() => {
    const un = listen<string>('menu', e => onMenu.current(e.payload));
    return () => { un.then(f => f()); };
  }, []);

  // Keyboard: arrows select, Return runs, Esc deselects. Typing moves focus to the search field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (sheet) return;
      const inField = (e.target as HTMLElement).closest('input, textarea');
      if (e.key === 'Escape') {
        if (arranging) setArranging(false);
        else if (searching) { setQuery(''); searchRef.current?.blur(); }
        else setSelected(null);
        return;
      }
      if (inField) {
        if (e.key === 'Enter' && searching && visible[0]) { run(visible[0]); }
        if (e.key === 'ArrowDown' && visible[0]) { searchRef.current?.blur(); setSelected(visible[0].id); e.preventDefault(); }
        return;
      }
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== ' ') { if (!arranging) searchRef.current?.focus(); return; }
      if (!visible.length) return;
      const idx = visible.findIndex(b => b.id === selected);
      const els = visible.map(b => tiles.current.get(b.id)).filter(Boolean) as HTMLDivElement[];
      const cols = Math.max(1, els.filter(el => el.offsetTop === els[0].offsetTop).length);
      const move = (to: number) => { const b = visible[Math.min(visible.length - 1, Math.max(0, to))]; setSelected(b.id); tiles.current.get(b.id)?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); };
      if (e.key === 'ArrowRight') move(idx < 0 ? 0 : idx + 1);
      else if (e.key === 'ArrowLeft') move(idx < 0 ? 0 : idx - 1);
      else if (e.key === 'ArrowDown') move(idx < 0 ? 0 : idx + cols);
      else if (e.key === 'ArrowUp') { if (idx < cols) { searchRef.current?.focus(); e.preventDefault(); } else move(idx - cols); }
      else if (e.key === 'Enter' && current) run(current);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Drag to reorder. Moving more than 4px is a drag, otherwise it is a click.
  function onTilePointerDown(b: Button, e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const el = e.currentTarget;
    // When the order changes React moves this element in the DOM, which releases pointer capture.
    // So move and release are handled on the window, not on the element.
    drag.current = { id: b.id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY, originX: el.offsetLeft, originY: el.offsetTop, moved: false };

    const onMove = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.pointerId || searching) return;
      const dx = ev.clientX - d.startX, dy = ev.clientY - d.startY;
      d.lastX = ev.clientX; d.lastY = ev.clientY;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) { d.moved = true; setDragId(d.id); setSelected(d.id); }
      el.style.transition = 'none';
      el.style.translate = `${dx - (el.offsetLeft - d.originX)}px ${dy - (el.offsetTop - d.originY)}px`;
      const host = el.offsetParent as HTMLElement;
      const box = host.getBoundingClientRect();
      const px = ev.clientX - box.left + host.scrollLeft, py = ev.clientY - box.top + host.scrollTop;
      // So that neighbors move aside even over the gaps between tiles, pick the slot of the tile nearest the pointer (within half a column and half a row).
      let target: number | null = null, best = Infinity;
      for (const [id, other] of tiles.current) {
        if (id === d.id) continue;
        const cx = other.offsetLeft + other.offsetWidth / 2, cy = other.offsetTop + other.offsetHeight / 2;
        const ddx = Math.abs(px - cx), ddy = Math.abs(py - cy);
        if (ddx < other.offsetWidth * 0.6 && ddy < other.offsetHeight * 0.6 && ddx + ddy < best) { best = ddx + ddy; target = id; }
      }
      if (target !== null) {
        const id = target;
        setOrder(prev => {
          const next = prev.filter(x => x !== d.id);
          next.splice(next.indexOf(id) + (prev.indexOf(id) > prev.indexOf(d.id) ? 1 : 0), 0, d.id);
          return next;
        });
      }
    };
    const onUp = (ev: PointerEvent) => {
      if (drag.current && ev.pointerId !== drag.current.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      if (d.moved) {
        el.style.transition = reduceMotion() ? 'none' : 'translate 240ms cubic-bezier(0.25, 1, 0.5, 1)';
        el.style.translate = '0 0';
        setDragId(null);
        setOrder(o => { api.reorder(o).catch(() => reload()); return o; });
      } else if (!arranging) {
        // Like Launchpad and the Dock, clicking to run leaves no selection behind.
        setSelected(null);
        run(b);
      } else {
        setSelected(b.id);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  const empty = buttons !== null && buttons.length === 0;
  const count = buttons?.length ?? 0;

  return (
    <div className={['window', arranging && 'is-arranging', sheet && 'sheet-open'].filter(Boolean).join(' ')}>
      <header className={scrolled ? 'toolbar scrolled' : 'toolbar'} data-tauri-drag-region>
        <div className="title" data-tauri-drag-region>
          <h1 data-tauri-drag-region>{s.appName}</h1>
          {(arranging || count > 0) && <p data-tauri-drag-region>{arranging ? s.arranging : s.appCount(count)}</p>}
        </div>
        <div className="toolbar-items" data-tauri-drag-region>
          {arranging ? (
            <button className="push default large" onClick={() => setArranging(false)}>{s.done}</button>
          ) : (
            <button className="toolbar-button" aria-label={s.newApp} title={s.newApp} onClick={() => setSheet({ mode: 'create' })}>
              <Plus />
            </button>
          )}
          {!empty && (
            <label className={['search', searching && 'has-text', arranging && 'disabled'].filter(Boolean).join(' ')}>
              <MagnifyingGlass />
              <input ref={searchRef} type="text" placeholder={s.search} value={query} aria-label={s.search} disabled={arranging}
                spellCheck={false} autoCorrect="off" autoCapitalize="off"
                onChange={e => { setQuery(e.target.value); setSelected(null); }} />
              {searching && (
                <button className="clear" aria-label={s.clearSearch} onClick={() => { setQuery(''); searchRef.current?.focus(); }}>
                  <XMarkCircleFill />
                </button>
              )}
            </label>
          )}
        </div>
      </header>

      <main className="content" onScroll={e => setScrolled(e.currentTarget.scrollTop > 0)}
        onPointerDown={e => { if (e.target === e.currentTarget) setSelected(null); }}
        onContextMenu={e => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('grid')) { e.preventDefault(); backgroundMenu(); } }}>
        {buttons === null ? null : empty ? (
          <div className="unavailable">
            <span className="unavailable-symbol"><SquareGrid /></span>
            <h2>{s.emptyTitle}</h2>
            <p>{s.emptyBody}</p>
            <button className="push default large" onClick={() => setSheet({ mode: 'create' })}>{s.newAppEllipsis}</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="unavailable">
            <span className="unavailable-symbol"><MagnifyingGlass size={44} /></span>
            <h2>{s.noResults(query.trim())}</h2>
            <p>{s.noResultsBody}</p>
          </div>
        ) : (
          <div className="grid" role="grid" aria-label={s.apps}>
            {visible.map((b, i) => (
              <Tile key={b.id} index={i} button={b} running={running.includes(b.id)} selected={selected === b.id}
                arranging={arranging} dragging={dragId === b.id} launching={launching === b.id}
                register={el => { if (el) tiles.current.set(b.id, el); else { tiles.current.delete(b.id); lastPos.current.delete(b.id); } }}
                onPointerDown={e => onTilePointerDown(b, e)} onContextMenu={() => tileMenu(b)} onDelete={() => remove(b)} />
            ))}
          </div>
        )}
      </main>

      {sheet && (
        <ButtonSheet initial={sheet.mode === 'edit' ? sheet.button : undefined} cwdMissing={sheet.mode === 'edit' && sheet.cwdMissing}
          onSave={save} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}
