//! Running apps. The UI sends only an app id; what runs is decided by the values stored in the DB.

use crate::i18n::{korean as ko, t};
use std::collections::HashMap;
use std::fs::{self, File};
use std::net::{TcpStream, ToSocketAddrs};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use rusqlite::Connection;

use crate::db;

/// Prefix of the error for a missing working folder. The UI sees it and adds a 'Get Info…' button.
pub const CWD_MISSING: &str = "[cwd] ";

struct Proc {
    child: Child,
    run_id: i64,
}

pub struct AppState {
    pub db: Mutex<Connection>,
    procs: Mutex<HashMap<i64, Proc>>,
    logs: PathBuf,
}

impl AppState {
    pub fn new(db: Connection, logs: PathBuf) -> Arc<Self> {
        let state = Arc::new(Self { db: Mutex::new(db), procs: Mutex::new(HashMap::new()), logs });
        let reaper = Arc::clone(&state);
        thread::spawn(move || loop {
            reaper.reap();
            thread::sleep(Duration::from_millis(800));
        });
        state
    }

    /// Find finished commands and close their run records.
    fn reap(&self) {
        let mut procs = self.procs.lock().unwrap();
        let mut ended = Vec::new();
        for (id, p) in procs.iter_mut() {
            match p.child.try_wait() {
                Ok(Some(status)) => {
                    let signal = status.signal().map(|s| format!("signal {s}"));
                    ended.push((*id, p.run_id, status.code(), signal));
                }
                Ok(None) => {}
                Err(e) => ended.push((*id, p.run_id, None, Some(e.to_string()))),
            }
        }
        for (id, run_id, code, err) in ended {
            procs.remove(&id);
            let _ = db::end_run(&self.db.lock().unwrap(), run_id, code, err.as_deref());
        }
    }

    pub fn running(&self) -> Vec<i64> {
        self.procs.lock().unwrap().keys().copied().collect()
    }

    pub fn run(self: &Arc<Self>, id: i64) -> Result<String, String> {
        let b = db::get(&self.db.lock().unwrap(), id)?;
        if b.kind == "url" {
            let run_id = db::start_run(&self.db.lock().unwrap(), id, None)?;
            let result = open_url(&b.url);
            db::end_run(&self.db.lock().unwrap(), run_id, Some(if result.is_ok() { 0 } else { 1 }), result.as_ref().err().map(String::as_str))?;
            return result.map(|_| if ko() { format!("{} 열었습니다.", obj(&b.name)) } else { format!("Opened “{}”.", b.name) });
        }

        if self.procs.lock().unwrap().contains_key(&id) {
            if !b.url.is_empty() {
                open_url(&b.url)?;
            }
            return Ok(if ko() { format!("{} 이미 실행 중입니다.", topic(&b.name)) } else { format!("“{}” is already running.", b.name) });
        }
        if !b.url.is_empty() && reachable(&b.url) {
            open_url(&b.url)?;
            return Ok(if ko() { format!("{}의 주소가 이미 응답해서 열기만 했습니다.", b.name) } else { format!("The address of “{}” was already responding, so it was only opened.", b.name) });
        }

        fs::create_dir_all(&self.logs).map_err(|e| e.to_string())?;
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        let log_path = self.logs.join(format!("button-{id}-{stamp}.log"));
        let log = File::create(&log_path).map_err(|e| e.to_string())?;
        let cwd = if b.cwd.is_empty() { home() } else { PathBuf::from(&b.cwd) };
        if !cwd.is_dir() {
            let folder = cwd.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| cwd.display().to_string());
            return Err(if ko() {
                let particle = if has_final(&folder) { "을" } else { "를" };
                format!("{CWD_MISSING}실행 폴더 “{folder}”{particle} 찾을 수 없습니다. 폴더가 이동되었거나 삭제되었을 수 있습니다.")
            } else {
                format!("{CWD_MISSING}The working folder “{folder}” can’t be found. It may have been moved or deleted.")
            });
        }

        // Run in a login shell to get the same PATH as the terminal (pnpm, volta, and so on).
        // Start in a new process group so that child processes can be stopped too.
        let child = Command::new("/bin/zsh")
            .args(["-lc", &b.command])
            .current_dir(cwd)
            .stdin(Stdio::null())
            .stdout(log.try_clone().map_err(|e| e.to_string())?)
            .stderr(log)
            .process_group(0)
            .spawn()
            .map_err(|e| if ko() { format!("명령을 시작할 수 없습니다. ({e})") } else { format!("The command couldn’t be started. ({e})") })?;

        let run_id = db::start_run(&self.db.lock().unwrap(), id, log_path.to_str())?;
        self.procs.lock().unwrap().insert(id, Proc { child, run_id });

        if !b.url.is_empty() {
            let me = Arc::clone(self);
            let url = b.url.clone();
            thread::spawn(move || {
                let deadline = Instant::now() + Duration::from_secs(120);
                while Instant::now() < deadline && me.procs.lock().unwrap().contains_key(&id) {
                    if reachable(&url) {
                        let _ = open_url(&url);
                        return;
                    }
                    thread::sleep(Duration::from_millis(500));
                }
            });
            return Ok(if ko() { format!("{} 실행했습니다. 주소가 응답하면 엽니다.", obj(&b.name)) } else { format!("Ran “{}”. The address will open when it responds.", b.name) });
        }
        Ok(if ko() { format!("{} 실행했습니다.", obj(&b.name)) } else { format!("Ran “{}”.", b.name) })
    }

    pub fn stop(&self, id: i64) -> Result<(), String> {
        let pid = match self.procs.lock().unwrap().get(&id) {
            Some(p) => p.child.id(),
            None => return Ok(()),
        };
        kill_group(pid);
        Ok(())
    }

    pub fn stop_all(&self) {
        let pids: Vec<u32> = self.procs.lock().unwrap().values().map(|p| p.child.id()).collect();
        for pid in pids {
            kill_group(pid);
        }
    }

    pub fn open_last_log(&self, id: i64) -> Result<(), String> {
        let path = db::last_log(&self.db.lock().unwrap(), id)?.ok_or(t("아직 실행한 기록이 없습니다.", "This app hasn’t been run yet."))?;
        let status = Command::new("/usr/bin/open").arg(&path).status().map_err(|e| e.to_string())?;
        if status.success() { Ok(()) } else { Err(t("로그를 열지 못했습니다.", "The log couldn’t be opened.").into()) }
    }
}

fn kill_group(pid: u32) {
    let _ = Command::new("/bin/kill").args(["-TERM", &format!("-{pid}")]).status();
}

fn home() -> PathBuf {
    std::env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("/"))
}

fn open_url(url: &str) -> Result<(), String> {
    let status = Command::new("/usr/bin/open").arg(url).status().map_err(|e| e.to_string())?;
    if status.success() { Ok(()) } else { Err(if ko() { format!("{url} 주소를 열지 못했습니다.") } else { format!("“{url}” couldn’t be opened.") }) }
}

/// Whether the address responds is judged just by opening a TCP connection to its host and port.
fn reachable(url: &str) -> bool {
    let (default_port, rest) = if let Some(r) = url.strip_prefix("https://") {
        (443, r)
    } else if let Some(r) = url.strip_prefix("http://") {
        (80, r)
    } else {
        return false;
    };
    let host_port = rest.split(['/', '?', '#']).next().unwrap_or("");
    let target = if host_port.rsplit_once(':').is_some_and(|(_, p)| p.parse::<u16>().is_ok()) {
        host_port.to_string()
    } else {
        format!("{host_port}:{default_port}")
    };
    target
        .to_socket_addrs()
        .map(|mut addrs| addrs.any(|a| TcpStream::connect_timeout(&a, Duration::from_millis(300)).is_ok()))
        .unwrap_or(false)
}

/// Pick the Korean particle by whether the last character has a final consonant. Non-Hangul counts as none.
fn has_final(name: &str) -> bool {
    name.chars().last().is_some_and(|c| ('가'..='힣').contains(&c) && (c as u32 - 0xAC00) % 28 != 0)
}
fn obj(name: &str) -> String {
    format!("{name}{}", if has_final(name) { "을" } else { "를" })
}
fn topic(name: &str) -> String {
    format!("{name}{}", if has_final(name) { "은" } else { "는" })
}
