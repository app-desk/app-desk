import { invoke } from '@tauri-apps/api/core';

/**
 * UI strings. The language is the value Rust (i18n.rs) picks from the bundle localizations and the user's language settings.
 * The menu bar and alerts follow the same value, so languages never mix on one screen.
 * To add a string, put it in ko and add the same key to en (the types reject a missing key).
 */

/** Korean particle matching the final consonant. Text not ending in Hangul counts as having none (same rule as runner.rs). */
const hasFinal = (word: string) => {
  const c = word.codePointAt(word.length - 1) ?? 0;
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
};

const ko = {
  appName: '앱데스크',
  appCount: (n: number) => `앱 ${n}개`,
  arranging: '순서 편집 중',
  done: '완료',
  newApp: '새 앱',
  newAppEllipsis: '새 앱…',
  search: '검색',
  clearSearch: '검색어 지우기',
  apps: '앱',
  emptyTitle: '앱 없음',
  emptyBody: '자주 여는 웹 페이지나 명령을 앱으로 추가하면 클릭 한 번으로 실행할 수 있습니다.',
  noResults: (q: string) => `“${q}”에 대한 결과 없음`,
  noResultsBody: '철자를 확인하거나 새로운 검색을 시도하십시오.',

  open: '열기',
  run: '실행',
  stop: '중지',
  showLog: '마지막 로그 보기',
  getInfo: '정보 가져오기',
  getInfoEllipsis: '정보 가져오기…',
  editOrder: '순서 편집',
  deleteEllipsis: '앱 삭제…',

  loadFailed: '앱 목록을 불러올 수 없습니다.',
  runFailed: (name: string) => `“${name}” 앱을 실행할 수 없습니다.`,
  deleteFailed: '앱을 삭제할 수 없습니다.',
  stopFailed: '명령을 중지할 수 없습니다.',
  logFailed: '로그를 열 수 없습니다.',
  unknownError: '알 수 없는 오류가 발생했습니다.',

  helpTitle: '앱데스크 도움말',
  helpBody: [
    '앱을 클릭하면 실행합니다. 웹 페이지 앱은 기본 브라우저에서 열고, 명령 앱은 명령을 실행합니다.',
    '실행 중인 명령은 아이콘 아래에 점이 표시됩니다. 앱을 Control-클릭하면 중지하거나 마지막 로그를 볼 수 있습니다.',
    '아이콘을 끌어서 순서를 바꿀 수 있습니다. 화살표 키로 고르고 Return 키로 실행합니다. 글자를 입력하면 바로 검색합니다.',
  ],

  kindUrl: '웹 페이지 열기',
  kindCommand: '명령 실행',
  running: '실행 중',
  deleteApp: (name: string) => `${name} 삭제`,

  infoTitle: (name: string) => `${name} 정보`,
  chooseEmoji: '이모지 선택',
  chooseEmojiEllipsis: '이모지 선택…',
  name: '이름',
  icon: '아이콘',
  automatic: '자동',
  color: '색상',
  action: '동작',
  address: '주소',
  command: '명령',
  workingFolder: '실행 폴더',
  homeFolder: '홈 폴더',
  other: '기타…',
  chooseFolder: '실행 폴더 선택',
  openAfterRun: '실행 후 열기',
  required: '필수',
  optional: '선택 사항',
  folderMissing: (folder: string) => `실행 폴더 “${folder}”${hasFinal(folder) ? '을' : '를'} 찾을 수 없습니다. 다른 폴더를 선택하십시오.`,
  footnote: '명령은 로그인 셸(zsh)에서 실행됩니다. 주소를 입력하면 명령을 시작한 후 그 주소가 응답할 때 기본 브라우저에서 엽니다.',
  cancel: '취소',
  add: '추가',

  colorNames: {
    '#0a84ff': '파란색', '#bf5af2': '보라색', '#ff375f': '분홍색', '#ff453a': '빨간색',
    '#ff9f0a': '주황색', '#ffd60a': '노란색', '#30d158': '초록색', '#8e8e93': '그래파이트',
  } as Record<string, string>,
};

type Strings = typeof ko;

const en: Strings = {
  appName: 'App desk',
  appCount: (n: number) => (n === 1 ? '1 app' : `${n} apps`),
  arranging: 'Editing Order',
  done: 'Done',
  newApp: 'New App',
  newAppEllipsis: 'New App…',
  search: 'Search',
  clearSearch: 'Clear Search',
  apps: 'Apps',
  emptyTitle: 'No Apps',
  emptyBody: 'Add web pages and commands you open often as apps, then run them with a single click.',
  noResults: (q: string) => `No Results for “${q}”`,
  noResultsBody: 'Check the spelling or try a new search.',

  open: 'Open',
  run: 'Run',
  stop: 'Stop',
  showLog: 'Show Last Log',
  getInfo: 'Get Info',
  getInfoEllipsis: 'Get Info…',
  editOrder: 'Edit Order',
  deleteEllipsis: 'Delete App…',

  loadFailed: 'The app list couldn’t be loaded.',
  runFailed: (name: string) => `“${name}” couldn’t be run.`,
  deleteFailed: 'The app couldn’t be deleted.',
  stopFailed: 'The command couldn’t be stopped.',
  logFailed: 'The log couldn’t be opened.',
  unknownError: 'An unknown error occurred.',

  helpTitle: 'App desk Help',
  helpBody: [
    'Click an app to run it. Web page apps open in your default browser, and command apps run their command.',
    'A dot appears below the icon of a running command. Control-click an app to stop it or show its last log.',
    'Drag icons to change their order. Use the arrow keys to select an app and press Return to run it. Start typing to search.',
  ],

  kindUrl: 'Open Web Page',
  kindCommand: 'Run Command',
  running: 'running',
  deleteApp: (name: string) => `Delete ${name}`,

  infoTitle: (name: string) => `${name} Info`,
  chooseEmoji: 'Choose Emoji',
  chooseEmojiEllipsis: 'Choose Emoji…',
  name: 'Name',
  icon: 'Icon',
  automatic: 'Automatic',
  color: 'Color',
  action: 'Action',
  address: 'Address',
  command: 'Command',
  workingFolder: 'Working Folder',
  homeFolder: 'Home Folder',
  other: 'Other…',
  chooseFolder: 'Choose Working Folder',
  openAfterRun: 'Open When Ready',
  required: 'Required',
  optional: 'Optional',
  folderMissing: (folder: string) => `The working folder “${folder}” can’t be found. Choose another folder.`,
  footnote: 'Commands run in your login shell (zsh). If you enter an address, it opens in your default browser once it responds after the command starts.',
  cancel: 'Cancel',
  add: 'Add',

  colorNames: {
    '#0a84ff': 'Blue', '#bf5af2': 'Purple', '#ff375f': 'Pink', '#ff453a': 'Red',
    '#ff9f0a': 'Orange', '#ffd60a': 'Yellow', '#30d158': 'Green', '#8e8e93': 'Graphite',
  },
};

/** Strings for the current UI. Rendering happens after initLanguage finishes. */
export let s: Strings = ko;

export async function initLanguage() {
  const code = await invoke<string>('ui_language').catch(() => (navigator.language.startsWith('ko') ? 'ko' : 'en'));
  s = code === 'ko' ? ko : en;
  document.documentElement.lang = code;
}
