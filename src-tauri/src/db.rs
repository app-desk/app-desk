//! SQLite storage. Only this module reads and writes the DB.

use crate::i18n::t;
use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};

/// Applied once each, in order. The number applied is kept in `PRAGMA user_version`.
/// Never change an entry that has shipped; append a new one after it.
const MIGRATIONS: &[&str] = &[r#"
CREATE TABLE buttons (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  icon       TEXT    NOT NULL DEFAULT '',
  color      TEXT    NOT NULL DEFAULT '',
  kind       TEXT    NOT NULL CHECK (kind IN ('url', 'command')),
  url        TEXT    NOT NULL DEFAULT '',
  command    TEXT    NOT NULL DEFAULT '',
  cwd        TEXT    NOT NULL DEFAULT '',
  position   INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE runs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  button_id  INTEGER NOT NULL REFERENCES buttons(id) ON DELETE CASCADE,
  started_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ended_at   TEXT,
  exit_code  INTEGER,
  error      TEXT,
  log_path   TEXT
);
CREATE INDEX runs_button ON runs(button_id, id);
"#];

pub fn open(path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")
        .map_err(|e| e.to_string())?;
    migrate(&conn)?;
    Ok(conn)
}

fn migrate(conn: &Connection) -> Result<(), String> {
    let done: usize = conn
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(done) {
        let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute_batch(sql).map_err(|e| e.to_string())?;
        tx.execute_batch(&format!("PRAGMA user_version = {}", i + 1))
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// One app. If `kind` is `url`, open `url`; if `command`, run the command and then,
/// if there is a `url`, open that address when it responds.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Button {
    pub id: i64,
    pub name: String,
    pub icon: String,
    pub color: String,
    pub kind: String,
    pub url: String,
    pub command: String,
    pub cwd: String,
    pub position: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ButtonInput {
    pub name: String,
    pub icon: String,
    pub color: String,
    pub kind: String,
    pub url: String,
    pub command: String,
    pub cwd: String,
}

const COLUMNS: &str = "id, name, icon, color, kind, url, command, cwd, position, created_at, updated_at";

fn row(r: &Row) -> rusqlite::Result<Button> {
    Ok(Button {
        id: r.get(0)?,
        name: r.get(1)?,
        icon: r.get(2)?,
        color: r.get(3)?,
        kind: r.get(4)?,
        url: r.get(5)?,
        command: r.get(6)?,
        cwd: r.get(7)?,
        position: r.get(8)?,
        created_at: r.get(9)?,
        updated_at: r.get(10)?,
    })
}

fn is_web(url: &str) -> bool {
    url.starts_with("http://") || url.starts_with("https://")
}

/// Trim and validate before saving. Error messages are shown on screen as they are.
fn clean(mut b: ButtonInput) -> Result<ButtonInput, String> {
    for s in [&mut b.name, &mut b.icon, &mut b.color, &mut b.kind, &mut b.url, &mut b.command, &mut b.cwd] {
        *s = s.trim().to_string();
    }
    if b.name.is_empty() {
        return Err(t("이름을 적어 주세요.", "Enter a name.").into());
    }
    if b.icon.chars().count() > 4 {
        return Err(t("아이콘은 이모지나 글자 한두 개로 적어 주세요.", "Use an emoji or one or two characters for the icon.").into());
    }
    match b.kind.as_str() {
        "url" => {
            if !is_web(&b.url) {
                return Err(t("주소는 http:// 또는 https://로 시작해야 합니다.", "The address must start with http:// or https://.").into());
            }
            b.command.clear();
            b.cwd.clear();
        }
        "command" => {
            if b.command.is_empty() {
                return Err(t("실행할 명령을 적어 주세요.", "Enter a command to run.").into());
            }
            if !b.url.is_empty() && !is_web(&b.url) {
                return Err(t("실행 후 열 주소는 http:// 또는 https://로 시작해야 합니다.", "The address to open after running must start with http:// or https://.").into());
            }
            if !b.cwd.is_empty() && !Path::new(&b.cwd).is_dir() {
                return Err(t("실행 폴더가 없습니다.", "The working folder doesn’t exist.").into());
            }
        }
        _ => return Err(t("종류를 골라 주세요.", "Choose an action.").into()),
    }
    Ok(b)
}

pub fn list(conn: &Connection) -> Result<Vec<Button>, String> {
    let mut stmt = conn
        .prepare(&format!("SELECT {COLUMNS} FROM buttons ORDER BY position, id"))
        .map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], row).map_err(|e| e.to_string())?;
    rows.collect::<Result<_, _>>().map_err(|e| e.to_string())
}

pub fn get(conn: &Connection, id: i64) -> Result<Button, String> {
    conn.query_row(&format!("SELECT {COLUMNS} FROM buttons WHERE id = ?1"), [id], row)
        .optional()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| t("앱이 없습니다.", "The app doesn’t exist.").into())
}

pub fn create(conn: &Connection, input: ButtonInput) -> Result<Button, String> {
    let b = clean(input)?;
    conn.execute(
        "INSERT INTO buttons (name, icon, color, kind, url, command, cwd, position)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, (SELECT COALESCE(MAX(position), 0) + 1 FROM buttons))",
        params![b.name, b.icon, b.color, b.kind, b.url, b.command, b.cwd],
    )
    .map_err(|e| e.to_string())?;
    get(conn, conn.last_insert_rowid())
}

pub fn update(conn: &Connection, id: i64, input: ButtonInput) -> Result<Button, String> {
    let b = clean(input)?;
    let n = conn
        .execute(
            "UPDATE buttons SET name = ?2, icon = ?3, color = ?4, kind = ?5, url = ?6, command = ?7, cwd = ?8,
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?1",
            params![id, b.name, b.icon, b.color, b.kind, b.url, b.command, b.cwd],
        )
        .map_err(|e| e.to_string())?;
    if n == 0 {
        return Err(t("앱이 없습니다.", "The app doesn’t exist.").into());
    }
    get(conn, id)
}

pub fn delete(conn: &Connection, id: i64) -> Result<(), String> {
    conn.execute("DELETE FROM buttons WHERE id = ?1", [id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Renumber `position` in the order dropped on screen.
pub fn reorder(conn: &Connection, ids: &[i64]) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    for (i, id) in ids.iter().enumerate() {
        tx.execute("UPDATE buttons SET position = ?2 WHERE id = ?1", params![id, i as i64 + 1])
            .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())
}

pub fn start_run(conn: &Connection, button_id: i64, log_path: Option<&str>) -> Result<i64, String> {
    conn.execute(
        "INSERT INTO runs (button_id, log_path) VALUES (?1, ?2)",
        params![button_id, log_path],
    )
    .map_err(|e| e.to_string())?;
    Ok(conn.last_insert_rowid())
}

pub fn end_run(conn: &Connection, run_id: i64, exit_code: Option<i32>, error: Option<&str>) -> Result<(), String> {
    conn.execute(
        "UPDATE runs SET ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), exit_code = ?2, error = ?3 WHERE id = ?1",
        params![run_id, exit_code, error],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn last_log(conn: &Connection, button_id: i64) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT log_path FROM runs WHERE button_id = ?1 AND log_path IS NOT NULL ORDER BY id DESC LIMIT 1",
        [button_id],
        |r| r.get(0),
    )
    .optional()
    .map_err(|e| e.to_string())
}
