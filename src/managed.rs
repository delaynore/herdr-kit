//! One private installer home per installation. A receipt names only a UUID here,
//! never a path from the terminal, the catalog cache or the window.
use anyhow::{Context, Result, ensure};
use std::{fs, path::{Path, PathBuf}, process::Command};
use uuid::Uuid;
use crate::acp::known;

// Clearing Kit state must never uninstall programs.
fn root() -> PathBuf {
    let home = if cfg!(test) { crate::state_dir() } else { crate::home() };
    home.join(".local/share/herdr-kit/agents")
}

fn receipt(root: &Path, bin: &str) -> Option<String> {
    let token = fs::read_to_string(root.join(bin)).ok()?;
    (Uuid::parse_str(&token).ok()?.to_string() == token).then_some(token)
}

fn executable(dir: &Path, bin: &str) -> Option<PathBuf> {
    let dirs = known::ROWS.iter().find(|r| r.bin == bin).map_or(&["~/.local/bin"][..], |r| r.dirs);
    let places = dirs.iter().filter_map(|s| s.strip_prefix("~/")).chain(["bin", "", ".bun/bin"]);
    for place in places {
        for suffix in if cfg!(windows) { &[".exe", ".cmd"][..] } else { &[""][..] } {
            let path = dir.join(place).join(format!("{bin}{suffix}"));
            #[cfg(unix)]
            if !known::runs(&path) { continue }
            if path.is_file() && path.canonicalize().ok()?.starts_with(dir.canonicalize().ok()?) {
                return Some(path)
            }
        }
    }
    None
}

pub fn installed(bin: &str) -> Option<(String, PathBuf)> {
    let root = root();
    let token = receipt(&root, bin)?;
    let dir = root.join(&token);
    if dir.symlink_metadata().ok()?.file_type().is_symlink() { return None }
    Some((token, executable(&dir, bin)?))
}

fn remove(root: &Path, bin: &str, confirmed: &str) -> Result<()> {
    ensure!(receipt(root, bin).as_deref() == Some(confirmed), "{}", tr!("This installation has changed"));
    let dir = root.join(confirmed);
    ensure!(dir.symlink_metadata()?.is_dir(), "{}", tr!("This installation has changed"));
    fs::remove_dir_all(dir)?;
    fs::remove_file(root.join(bin))?;
    Ok(())
}

pub fn cli(args: Vec<String>) -> Result<()> {
    let id = args.get(1).context(tr!("Missing agent"))?;
    let (_, about) = crate::server::about().into_iter().find(|(key, _)| key == id).context(tr!("Unknown agent"))?;
    let bin = known::row(id).map_or(id.as_str(), |r| r.bin);
    let root = root();
    fs::create_dir_all(&root)?;
    let lock = fs::File::create(root.join(format!("{bin}.lock")))?;
    lock.try_lock().context(tr!("An installation is already in progress"))?;
    if args[0] == "agent-remove" {
        return remove(&root, bin, args.get(2).context(tr!("Missing confirmation"))?)
    }
    let agent = about();
    ensure!(agent["installed"] == false, "{}", tr!("This agent is already installed"));
    let command = agent["install"].as_str().context(tr!("Missing installer"))?;
    ensure!(agent["manual"] != true, "{}", tr!("Install this agent manually on Windows"));
    let token = Uuid::new_v4().to_string();
    let dir = root.join(&token);
    fs::create_dir(&dir)?;
    let result = install(command, &dir, bin).and_then(|_| crate::cache::write_down(&root.join(bin), token));
    if result.is_err() { let _ = fs::remove_dir_all(dir); }
    result
}

fn install(command: &str, dir: &Path, bin: &str) -> Result<()> {
    #[cfg(windows)]
    let mut shell = {
        let command = command.replace("npm install -g ", "npm.cmd install -g ");
        let mut ps = Command::new("powershell.exe");
        ps.args(["-NoProfile", "-Command", &format!("$ErrorActionPreference='Stop'; {command}; if (!$?) {{ exit 1 }}")]);
        ps
    };
    #[cfg(unix)]
    let mut shell = {
        let mut sh = Command::new("sh");
        sh.args(["-c", command]);
        sh
    };
    let status = shell.current_dir(dir).env("HOME", dir).env("USERPROFILE", dir)
        .env("LOCALAPPDATA", dir.join("AppData/Local")).env("APPDATA", dir.join("AppData/Roaming"))
        .env("XDG_DATA_HOME", dir.join(".local/share")).env("XDG_CONFIG_HOME", dir.join(".config"))
        .env("NPM_CONFIG_PREFIX", dir).env("BUN_INSTALL", dir.join(".bun"))
        .status()?;
    ensure!(status.success() && executable(dir, bin).is_some(), "{}", tr!("The installer did not provide a private executable for Kit"));
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_the_confirmed_installation_can_be_removed() {
        let home = tempfile::tempdir().unwrap();
        let root = home.path();
        let external = root.join("shop");
        fs::write(&external, "mine").unwrap();
        assert!(remove(root, "shop", "").is_err());
        let token = Uuid::new_v4().to_string();
        let dir = root.join(&token);
        fs::create_dir(&dir).unwrap();
        fs::write(root.join("site"), &token).unwrap();
        assert!(remove(root, "site", &Uuid::new_v4().to_string()).is_err());
        assert!(dir.exists());
        remove(root, "site", &token).unwrap();
        assert!(!dir.exists());
        assert!(external.exists());
    }
}
