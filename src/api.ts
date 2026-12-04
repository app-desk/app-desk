import { invoke } from '@tauri-apps/api/core';
import { s } from './i18n';

export type Kind = 'url' | 'command';

export interface Button {
  id: number;
  name: string;
  icon: string;
  color: string;
  kind: Kind;
  url: string;
  command: string;
  cwd: string;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export type ButtonInput = Pick<Button, 'name' | 'icon' | 'color' | 'kind' | 'url' | 'command' | 'cwd'>;

export const api = {
  list: () => invoke<Button[]>('list_buttons'),
  create: (input: ButtonInput) => invoke<Button>('create_button', { input }),
  update: (id: number, input: ButtonInput) => invoke<Button>('update_button', { id, input }),
  remove: (id: number) => invoke<void>('delete_button', { id }),
  run: (id: number) => invoke<string>('run_button', { id }),
  stop: (id: number) => invoke<void>('stop_button', { id }),
  running: () => invoke<number[]>('running_buttons'),
  openLog: (id: number) => invoke<void>('open_log', { id }),
  showCharacterPalette: () => invoke<void>('show_character_palette'),
  confirmDelete: (name: string, running: boolean, icon?: number[]) => invoke<boolean>('confirm_delete', { name, running, icon }),
  showAlert: (title: string, message: string, action?: string, icon?: number[]) =>
    invoke<boolean>('show_alert', { title, message, action, icon }),
  macosMajor: () => invoke<number>('macos_major'),
  folderExists: (path: string) => invoke<boolean>('folder_exists', { path }),
  reorder: (ids: number[]) => invoke<void>('reorder_buttons', { ids }),
  updateMenu: (selected: boolean, running: boolean, command: boolean, hasUrl: boolean) =>
    invoke<void>('update_menu', { selected, running, command, hasUrl }),
};

/** Errors from Rust commands arrive as strings. */
export const message = (e: unknown) => (typeof e === 'string' ? e : e instanceof Error ? e.message : s.unknownError);
