use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

const MCP_SERVER_KEY: &str = "pixelmap-studio";
const MCP_SERVER_FILENAME: &str = "pixelmap-mcp-server.mjs";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExternalAiAppStatus {
    pub id: String,
    pub name: String,
    pub installed: bool,
    pub connected: bool,
    pub config_path: String,
    pub config_exists: bool,
    pub backup_path: Option<String>,
    pub detail: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExternalAiDetectionReport {
    pub server_path: Option<String>,
    pub node_available: bool,
    pub apps: Vec<ExternalAiAppStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExternalAppActionResult {
    pub app_id: String,
    pub connected: bool,
    pub config_path: String,
    pub backup_path: Option<String>,
    pub server_path: String,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
enum TargetOs {
    Windows,
    MacOs,
    Linux,
}

impl TargetOs {
    fn current() -> Self {
        #[cfg(target_os = "windows")]
        {
            Self::Windows
        }
        #[cfg(target_os = "macos")]
        {
            Self::MacOs
        }
        #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
        {
            Self::Linux
        }
    }
}

#[derive(Debug, Clone)]
struct EnvPaths {
    os: TargetOs,
    home_dir: PathBuf,
    app_data: Option<PathBuf>,
    local_app_data: Option<PathBuf>,
    xdg_config_home: Option<PathBuf>,
    applications_dir: PathBuf,
}

impl EnvPaths {
    fn from_app(app: &tauri::AppHandle) -> Result<Self, String> {
        let home_dir = app
            .path()
            .home_dir()
            .ok()
            .or_else(|| {
                #[cfg(target_os = "windows")]
                {
                    std::env::var_os("USERPROFILE")
                        .map(PathBuf::from)
                        .or_else(|| std::env::var_os("HOME").map(PathBuf::from))
                }
                #[cfg(not(target_os = "windows"))]
                {
                    std::env::var_os("HOME").map(PathBuf::from)
                }
            })
            .ok_or_else(|| "Unable to determine user home directory.".to_string())?;

        let app_data = std::env::var_os("APPDATA")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from);
        let local_app_data = std::env::var_os("LOCALAPPDATA")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from);
        let xdg_config_home = std::env::var_os("XDG_CONFIG_HOME")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from);

        Ok(Self {
            os: TargetOs::current(),
            home_dir,
            app_data,
            local_app_data,
            xdg_config_home,
            applications_dir: PathBuf::from("/Applications"),
        })
    }

    fn roaming_config_dir(&self) -> PathBuf {
        match self.os {
            TargetOs::Windows => self
                .app_data
                .clone()
                .unwrap_or_else(|| self.home_dir.join("AppData").join("Roaming")),
            TargetOs::MacOs => self
                .home_dir
                .join("Library")
                .join("Application Support"),
            TargetOs::Linux => self
                .xdg_config_home
                .clone()
                .unwrap_or_else(|| self.home_dir.join(".config")),
        }
    }

    fn local_programs_dir(&self) -> Option<PathBuf> {
        match self.os {
            TargetOs::Windows => Some(
                self.local_app_data
                    .clone()
                    .unwrap_or_else(|| self.home_dir.join("AppData").join("Local")),
            ),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ExternalAppId {
    Antigravity,
    Claude,
    Cursor,
}

impl ExternalAppId {
    fn from_str(id: &str) -> Result<Self, String> {
        match id.trim().to_ascii_lowercase().as_str() {
            "antigravity" => Ok(Self::Antigravity),
            "claude" => Ok(Self::Claude),
            "cursor" => Ok(Self::Cursor),
            other => Err(format!(
                "Unsupported external AI app '{}'. Expected one of: antigravity, claude, cursor.",
                other
            )),
        }
    }

    fn id_str(self) -> &'static str {
        match self {
            Self::Antigravity => "antigravity",
            Self::Claude => "claude",
            Self::Cursor => "cursor",
        }
    }

    fn display_name(self) -> &'static str {
        match self {
            Self::Antigravity => "Antigravity",
            Self::Claude => "Claude",
            Self::Cursor => "Cursor",
        }
    }

    fn all() -> [Self; 3] {
        [Self::Antigravity, Self::Claude, Self::Cursor]
    }
}

struct ResolvedAppTarget {
    config_path: PathBuf,
    installed: bool,
}

fn resolve_app_target(app_id: ExternalAppId, env: &EnvPaths) -> ResolvedAppTarget {
    match app_id {
        ExternalAppId::Antigravity => {
            let dot_dir = env.home_dir.join(".gemini").join("antigravity");
            let config_path = dot_dir.join("mcp_config.json");
            let mut installed = config_path.is_file() || dot_dir.exists();
            match env.os {
                TargetOs::Windows => {
                    if let Some(local) = env.local_programs_dir() {
                        if local.join("Programs").join("Antigravity").exists() {
                            installed = true;
                        }
                    }
                }
                TargetOs::MacOs => {
                    if env.applications_dir.join("Antigravity.app").exists() {
                        installed = true;
                    }
                }
                TargetOs::Linux => {
                    if env
                        .home_dir
                        .join(".local")
                        .join("share")
                        .join("antigravity")
                        .exists()
                    {
                        installed = true;
                    }
                }
            }
            ResolvedAppTarget {
                config_path,
                installed,
            }
        }
        ExternalAppId::Claude => {
            let desktop_dir = env.roaming_config_dir().join("Claude");
            let desktop_config = desktop_dir.join("claude_desktop_config.json");
            let mut desktop_app_present = false;
            match env.os {
                TargetOs::Windows => {
                    if let Some(local) = env.local_programs_dir() {
                        if local.join("AnthropicClaude").exists() {
                            desktop_app_present = true;
                        }
                    }
                }
                TargetOs::MacOs => {
                    if env.applications_dir.join("Claude.app").exists() {
                        desktop_app_present = true;
                    }
                }
                TargetOs::Linux => {}
            }

            if desktop_config.is_file() || desktop_dir.exists() || desktop_app_present {
                return ResolvedAppTarget {
                    config_path: desktop_config,
                    installed: true,
                };
            }

            let cli_config = env.home_dir.join(".claude.json");
            let cli_dir = env.home_dir.join(".claude");
            if cli_config.is_file() || cli_dir.exists() {
                return ResolvedAppTarget {
                    config_path: cli_config,
                    installed: true,
                };
            }

            ResolvedAppTarget {
                config_path: desktop_config,
                installed: false,
            }
        }
        ExternalAppId::Cursor => {
            let dot_dir = env.home_dir.join(".cursor");
            let config_path = dot_dir.join("mcp.json");
            let mut installed = config_path.is_file() || dot_dir.exists();
            match env.os {
                TargetOs::Windows => {
                    if env.roaming_config_dir().join("Cursor").exists() {
                        installed = true;
                    }
                    if let Some(local) = env.local_programs_dir() {
                        if local.join("Programs").join("cursor").exists()
                            || local.join("Programs").join("Cursor").exists()
                        {
                            installed = true;
                        }
                    }
                }
                TargetOs::MacOs => {
                    if env.applications_dir.join("Cursor.app").exists()
                        || env.roaming_config_dir().join("Cursor").exists()
                    {
                        installed = true;
                    }
                }
                TargetOs::Linux => {
                    if env.roaming_config_dir().join("Cursor").exists() {
                        installed = true;
                    }
                }
            }
            ResolvedAppTarget {
                config_path,
                installed,
            }
        }
    }
}

fn normalize_display_path(path: &Path) -> String {
    let resolved = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let text = resolved.to_string_lossy().into_owned();
    #[cfg(target_os = "windows")]
    {
        if let Some(unc) = text.strip_prefix(r"\\?\UNC\") {
            return format!(r"\\{}", unc);
        }
        if let Some(stripped) = text.strip_prefix(r"\\?\") {
            return stripped.to_string();
        }
    }
    text
}

fn resolve_server_path(app: &tauri::AppHandle) -> Option<String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(resource_dir.join("mcp-server").join(MCP_SERVER_FILENAME));
        candidates.push(
            resource_dir
                .join("_up_")
                .join("mcp-server")
                .join(MCP_SERVER_FILENAME),
        );
    }
    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("mcp-server")
            .join(MCP_SERVER_FILENAME),
    );
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("mcp-server").join(MCP_SERVER_FILENAME));
    }

    candidates
        .into_iter()
        .find(|candidate| candidate.is_file())
        .map(|candidate| normalize_display_path(&candidate))
}

fn check_node_available() -> bool {
    let mut cmd = Command::new("node");
    cmd.arg("--version");
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.output()
        .map(|output| output.status.success())
        .unwrap_or(false)
}

fn primary_backup_path(config_path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.pixelmap-backup.json", config_path.display()))
}

fn last_backup_path(config_path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.pixelmap-last.bak", config_path.display()))
}

fn existing_backup_path(config_path: &Path) -> Option<String> {
    let primary = primary_backup_path(config_path);
    if primary.is_file() {
        return Some(primary.to_string_lossy().into_owned());
    }
    let last = last_backup_path(config_path);
    if last.is_file() {
        return Some(last.to_string_lossy().into_owned());
    }
    None
}

fn parse_config_root(raw: &str, config_path: &Path) -> Result<Map<String, Value>, String> {
    let normalized = raw.trim_start_matches('\u{FEFF}');
    let value: Value = serde_json::from_str(normalized).map_err(|err| {
        format!(
            "Refusing to modify '{}': invalid JSON ({}). Fix or back up the file manually first.",
            config_path.display(),
            err
        )
    })?;

    let root = value.as_object().cloned().ok_or_else(|| {
        format!(
            "Refusing to modify '{}': top-level JSON value must be an object.",
            config_path.display()
        )
    })?;

    if let Some(mcp_servers) = root.get("mcpServers") {
        if !mcp_servers.is_object() && !mcp_servers.is_null() {
            return Err(format!(
                "Refusing to modify '{}': 'mcpServers' must be a JSON object.",
                config_path.display()
            ));
        }
    }

    Ok(root)
}

fn atomic_write_string(target_path: &Path, content: &str) -> Result<(), String> {
    let parent = target_path.parent().ok_or_else(|| {
        format!(
            "Cannot determine parent directory for '{}'.",
            target_path.display()
        )
    })?;
    fs::create_dir_all(parent).map_err(|err| {
        format!(
            "Failed to create directory '{}': {}",
            parent.display(),
            err
        )
    })?;

    let file_name = target_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("mcp-config.json");
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_path = parent.join(format!(
        ".{}.pixelmap-tmp-{}-{}",
        file_name,
        std::process::id(),
        nonce
    ));

    fs::write(&tmp_path, content.as_bytes()).map_err(|err| {
        format!(
            "Failed to write temporary config '{}': {}",
            tmp_path.display(),
            err
        )
    })?;

    if let Err(rename_err) = fs::rename(&tmp_path, target_path) {
        let fallback = fs::write(target_path, content.as_bytes());
        let _ = fs::remove_file(&tmp_path);
        fallback.map_err(|write_err| {
            format!(
                "Failed to save '{}': rename error ({}); fallback write error ({})",
                target_path.display(),
                rename_err,
                write_err
            )
        })?;
    }

    Ok(())
}

fn build_server_entry(server_path: &str, project_path: Option<&str>) -> Value {
    let mut args = vec![Value::String(server_path.to_string())];
    if let Some(proj) = project_path.map(str::trim).filter(|s| !s.is_empty()) {
        args.push(Value::String("--project".to_string()));
        args.push(Value::String(proj.to_string()));
    }

    let mut entry = Map::new();
    entry.insert("command".to_string(), Value::String("node".to_string()));
    entry.insert("args".to_string(), Value::Array(args));
    Value::Object(entry)
}

fn write_backup_before_mutation(config_path: &Path, raw: &str) -> Result<PathBuf, String> {
    let primary = primary_backup_path(config_path);
    let target = if !primary.exists() {
        primary
    } else {
        last_backup_path(config_path)
    };
    atomic_write_string(&target, raw)?;
    Ok(target)
}

fn detect_apps_with_env(env: &EnvPaths, server_path: Option<String>, node_available: bool) -> ExternalAiDetectionReport {
    let apps = ExternalAppId::all()
        .into_iter()
        .map(|app_id| {
            let target = resolve_app_target(app_id, env);
            let config_exists = target.config_path.is_file();
            let backup_path = existing_backup_path(&target.config_path);
            let mut connected = false;
            let mut error: Option<String> = None;

            if config_exists {
                match fs::read_to_string(&target.config_path) {
                    Ok(raw) => match parse_config_root(&raw, &target.config_path) {
                        Ok(root) => {
                            connected = root
                                .get("mcpServers")
                                .and_then(|v| v.as_object())
                                .map(|servers| servers.contains_key(MCP_SERVER_KEY))
                                .unwrap_or(false);
                        }
                        Err(err) => {
                            error = Some(err);
                        }
                    },
                    Err(err) => {
                        error = Some(format!(
                            "Unable to read '{}': {}",
                            target.config_path.display(),
                            err
                        ));
                    }
                }
            }

            let detail = if let Some(ref err) = error {
                err.clone()
            } else if connected {
                format!(
                    "PixelMap Studio MCP configured in {}",
                    target.config_path.display()
                )
            } else if target.installed {
                format!("Detected; ready to write {}", target.config_path.display())
            } else {
                format!("Not detected ({})", target.config_path.display())
            };

            ExternalAiAppStatus {
                id: app_id.id_str().to_string(),
                name: app_id.display_name().to_string(),
                installed: target.installed,
                connected,
                config_path: target.config_path.to_string_lossy().into_owned(),
                config_exists,
                backup_path,
                detail,
                error,
            }
        })
        .collect();

    ExternalAiDetectionReport {
        server_path,
        node_available,
        apps,
    }
}

fn connect_app_with_env(
    env: &EnvPaths,
    app_id_raw: &str,
    server_path: Option<String>,
    project_path: Option<&str>,
) -> Result<ExternalAppActionResult, String> {
    let app_id = ExternalAppId::from_str(app_id_raw)?;
    let server_path = server_path.ok_or_else(|| {
        "Built-in PixelMap MCP server (mcp-server/pixelmap-mcp-server.mjs) was not found."
            .to_string()
    })?;
    let target = resolve_app_target(app_id, env);
    let desired_entry = build_server_entry(&server_path, project_path);

    let (mut root, backup_path, changed) = if target.config_path.exists() {
        let raw = fs::read_to_string(&target.config_path).map_err(|err| {
            format!(
                "Failed to read '{}': {}",
                target.config_path.display(),
                err
            )
        })?;
        let parsed = parse_config_root(&raw, &target.config_path)?;
        let currently_matches = parsed
            .get("mcpServers")
            .and_then(|v| v.as_object())
            .and_then(|servers| servers.get(MCP_SERVER_KEY))
            .map(|entry| entry == &desired_entry)
            .unwrap_or(false);

        if currently_matches {
            (parsed, existing_backup_path(&target.config_path), false)
        } else {
            let backup = write_backup_before_mutation(&target.config_path, &raw)?;
            (parsed, Some(backup.to_string_lossy().into_owned()), true)
        }
    } else {
        (Map::new(), None, true)
    };

    if changed {
        let servers = match root.get_mut("mcpServers") {
            Some(Value::Object(map)) => map,
            Some(Value::Null) | None => {
                root.insert("mcpServers".to_string(), Value::Object(Map::new()));
                root.get_mut("mcpServers")
                    .and_then(|v| v.as_object_mut())
                    .ok_or_else(|| "Failed to initialize mcpServers object.".to_string())?
            }
            Some(_) => {
                return Err(format!(
                    "Refusing to modify '{}': 'mcpServers' must be a JSON object.",
                    target.config_path.display()
                ));
            }
        };

        servers.insert(MCP_SERVER_KEY.to_string(), desired_entry);
        let formatted = serde_json::to_string_pretty(&Value::Object(root))
            .map_err(|err| format!("Failed to serialize MCP config JSON: {}", err))?;
        atomic_write_string(&target.config_path, &format!("{}\n", formatted))?;
    }

    let message = if changed {
        format!(
            "Connected {} via {}",
            app_id.display_name(),
            target.config_path.display()
        )
    } else {
        format!(
            "{} is already connected in {}",
            app_id.display_name(),
            target.config_path.display()
        )
    };

    Ok(ExternalAppActionResult {
        app_id: app_id.id_str().to_string(),
        connected: true,
        config_path: target.config_path.to_string_lossy().into_owned(),
        backup_path,
        server_path,
        message,
    })
}

fn disconnect_app_with_env(
    env: &EnvPaths,
    app_id_raw: &str,
    server_path: Option<String>,
) -> Result<ExternalAppActionResult, String> {
    let app_id = ExternalAppId::from_str(app_id_raw)?;
    let target = resolve_app_target(app_id, env);
    let resolved_server_path = server_path.unwrap_or_default();

    if !target.config_path.exists() {
        return Ok(ExternalAppActionResult {
            app_id: app_id.id_str().to_string(),
            connected: false,
            config_path: target.config_path.to_string_lossy().into_owned(),
            backup_path: None,
            server_path: resolved_server_path,
            message: format!(
                "{} has no MCP config at {}; nothing to disconnect.",
                app_id.display_name(),
                target.config_path.display()
            ),
        });
    }

    let raw = fs::read_to_string(&target.config_path).map_err(|err| {
        format!(
            "Failed to read '{}': {}",
            target.config_path.display(),
            err
        )
    })?;
    let mut root = parse_config_root(&raw, &target.config_path)?;
    let has_entry = root
        .get("mcpServers")
        .and_then(|v| v.as_object())
        .map(|servers| servers.contains_key(MCP_SERVER_KEY))
        .unwrap_or(false);

    if !has_entry {
        return Ok(ExternalAppActionResult {
            app_id: app_id.id_str().to_string(),
            connected: false,
            config_path: target.config_path.to_string_lossy().into_owned(),
            backup_path: existing_backup_path(&target.config_path),
            server_path: resolved_server_path,
            message: format!(
                "{} does not have a PixelMap Studio entry in {}.",
                app_id.display_name(),
                target.config_path.display()
            ),
        });
    }

    let backup = write_backup_before_mutation(&target.config_path, &raw)?;
    if let Some(servers) = root.get_mut("mcpServers").and_then(|v| v.as_object_mut()) {
        servers.remove(MCP_SERVER_KEY);
    }

    let formatted = serde_json::to_string_pretty(&Value::Object(root))
        .map_err(|err| format!("Failed to serialize MCP config JSON: {}", err))?;
    atomic_write_string(&target.config_path, &format!("{}\n", formatted))?;

    Ok(ExternalAppActionResult {
        app_id: app_id.id_str().to_string(),
        connected: false,
        config_path: target.config_path.to_string_lossy().into_owned(),
        backup_path: Some(backup.to_string_lossy().into_owned()),
        server_path: resolved_server_path,
        message: format!(
            "Disconnected {} from {}",
            app_id.display_name(),
            target.config_path.display()
        ),
    })
}

#[tauri::command]
pub fn detect_external_ai_apps(app: tauri::AppHandle) -> Result<ExternalAiDetectionReport, String> {
    let env = EnvPaths::from_app(&app)?;
    let server_path = resolve_server_path(&app);
    let node_available = check_node_available();
    Ok(detect_apps_with_env(&env, server_path, node_available))
}

#[tauri::command]
pub fn connect_external_ai_app(
    app: tauri::AppHandle,
    app_id: String,
    project_path: Option<String>,
) -> Result<ExternalAppActionResult, String> {
    let env = EnvPaths::from_app(&app)?;
    let server_path = resolve_server_path(&app);
    connect_app_with_env(&env, &app_id, server_path, project_path.as_deref())
}

#[tauri::command]
pub fn disconnect_external_ai_app(
    app: tauri::AppHandle,
    app_id: String,
) -> Result<ExternalAppActionResult, String> {
    let env = EnvPaths::from_app(&app)?;
    let server_path = resolve_server_path(&app);
    disconnect_app_with_env(&env, &app_id, server_path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEST_COUNTER: AtomicU64 = AtomicU64::new(0);

    struct TempEnv {
        root: PathBuf,
        env: EnvPaths,
    }

    impl TempEnv {
        fn new(os: TargetOs) -> Self {
            let id = TEST_COUNTER.fetch_add(1, Ordering::Relaxed);
            let nonce = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let root = std::env::temp_dir().join(format!(
                "pixelmap-mcp-installer-test-{}-{}-{}",
                std::process::id(),
                nonce,
                id
            ));
            let home_dir = root.join("home");
            let app_data = root.join("appdata");
            let local_app_data = root.join("localappdata");
            let xdg_config_home = root.join("xdg");
            let applications_dir = root.join("Applications");

            fs::create_dir_all(&home_dir).expect("create temp home");
            fs::create_dir_all(&app_data).expect("create temp appdata");
            fs::create_dir_all(&local_app_data).expect("create temp localappdata");
            fs::create_dir_all(&xdg_config_home).expect("create temp xdg");
            fs::create_dir_all(&applications_dir).expect("create temp Applications");

            Self {
                root,
                env: EnvPaths {
                    os,
                    home_dir,
                    app_data: Some(app_data),
                    local_app_data: Some(local_app_data),
                    xdg_config_home: Some(xdg_config_home),
                    applications_dir,
                },
            }
        }
    }

    impl Drop for TempEnv {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.root);
        }
    }

    #[test]
    fn connect_creates_new_config_without_fake_backup() {
        let tmp = TempEnv::new(TargetOs::Windows);
        let server_path = "C:/pixelmap/mcp-server/pixelmap-mcp-server.mjs".to_string();

        let res = connect_app_with_env(
            &tmp.env,
            "antigravity",
            Some(server_path.clone()),
            Some("C:/projects/show.pixl.json"),
        )
        .expect("connect should succeed");

        assert!(res.connected);
        assert_eq!(res.app_id, "antigravity");
        assert_eq!(res.backup_path, None);
        assert_eq!(res.server_path, server_path);

        let config_path = PathBuf::from(&res.config_path);
        assert!(config_path.is_file());
        assert!(!primary_backup_path(&config_path).exists());

        let written: Value =
            serde_json::from_str(&fs::read_to_string(&config_path).unwrap()).unwrap();
        let entry = &written["mcpServers"]["pixelmap-studio"];
        assert_eq!(entry["command"], "node");
        assert_eq!(
            entry["args"],
            serde_json::json!([
                "C:/pixelmap/mcp-server/pixelmap-mcp-server.mjs",
                "--project",
                "C:/projects/show.pixl.json"
            ])
        );
    }

    #[test]
    fn connect_preserves_other_servers_and_creates_backup_then_last_bak() {
        let tmp = TempEnv::new(TargetOs::Windows);
        let config_path = tmp
            .env
            .home_dir
            .join(".cursor")
            .join("mcp.json");
        fs::create_dir_all(config_path.parent().unwrap()).unwrap();
        let original_raw = r#"{
  "theme": "dark",
  "mcpServers": {
    "other-server": {
      "command": "npx",
      "args": ["-y", "other-mcp"]
    }
  }
}"#;
        fs::write(&config_path, original_raw).unwrap();

        let res1 = connect_app_with_env(
            &tmp.env,
            "cursor",
            Some("/app/mcp-server/pixelmap-mcp-server.mjs".to_string()),
            None,
        )
        .expect("first connect should succeed");

        let primary_backup = primary_backup_path(&config_path);
        assert_eq!(
            res1.backup_path.as_deref(),
            Some(primary_backup.to_string_lossy().as_ref())
        );
        assert_eq!(fs::read_to_string(&primary_backup).unwrap(), original_raw);

        let updated: Value =
            serde_json::from_str(&fs::read_to_string(&config_path).unwrap()).unwrap();
        assert_eq!(updated["theme"], "dark");
        assert_eq!(updated["mcpServers"]["other-server"]["command"], "npx");
        assert_eq!(
            updated["mcpServers"]["pixelmap-studio"]["args"],
            serde_json::json!(["/app/mcp-server/pixelmap-mcp-server.mjs"])
        );

        let res2 = connect_app_with_env(
            &tmp.env,
            "cursor",
            Some("/app/mcp-server/pixelmap-mcp-server.mjs".to_string()),
            Some("/shows/stage.pixl.json"),
        )
        .expect("second connect with project path should succeed");

        let last_backup = last_backup_path(&config_path);
        assert_eq!(
            res2.backup_path.as_deref(),
            Some(last_backup.to_string_lossy().as_ref())
        );
        assert_eq!(fs::read_to_string(&primary_backup).unwrap(), original_raw);
        assert!(last_backup.is_file());
    }

    #[test]
    fn connect_and_disconnect_fail_closed_on_malformed_json_or_non_object() {
        let tmp = TempEnv::new(TargetOs::Linux);
        let config_path = tmp.env.home_dir.join(".cursor").join("mcp.json");
        fs::create_dir_all(config_path.parent().unwrap()).unwrap();
        let malformed = "{ not valid json";
        fs::write(&config_path, malformed).unwrap();

        let err = connect_app_with_env(
            &tmp.env,
            "cursor",
            Some("/app/pixelmap-mcp-server.mjs".to_string()),
            None,
        )
        .expect_err("malformed json must fail closed on connect");
        assert!(err.contains("invalid JSON"));
        assert_eq!(fs::read_to_string(&config_path).unwrap(), malformed);
        assert!(!primary_backup_path(&config_path).exists());

        let disc_err = disconnect_app_with_env(&tmp.env, "cursor", None)
            .expect_err("malformed json must fail closed on disconnect");
        assert!(disc_err.contains("invalid JSON"));
        assert_eq!(fs::read_to_string(&config_path).unwrap(), malformed);

        fs::write(&config_path, r#"{"mcpServers": "not-an-object"}"#).unwrap();
        let shape_err = connect_app_with_env(
            &tmp.env,
            "cursor",
            Some("/app/pixelmap-mcp-server.mjs".to_string()),
            None,
        )
        .expect_err("non-object mcpServers must fail closed");
        assert!(shape_err.contains("mcpServers"));
    }

    #[test]
    fn disconnect_removes_only_pixelmap_and_preserves_other_servers() {
        let tmp = TempEnv::new(TargetOs::MacOs);
        let claude_dir = tmp.env.roaming_config_dir().join("Claude");
        fs::create_dir_all(&claude_dir).unwrap();
        let config_path = claude_dir.join("claude_desktop_config.json");
        fs::write(
            &config_path,
            r#"{
  "globalShortcut": "Cmd+Shift+C",
  "mcpServers": {
    "filesystem": { "command": "npx", "args": ["@modelcontextprotocol/server-filesystem"] },
    "pixelmap-studio": { "command": "node", "args": ["/old/pixelmap-mcp-server.mjs"] }
  }
}"#,
        )
        .unwrap();

        let res = disconnect_app_with_env(&tmp.env, "claude", None)
            .expect("disconnect should succeed");
        assert!(!res.connected);
        assert_eq!(res.app_id, "claude");
        assert!(res.backup_path.is_some());
        assert!(primary_backup_path(&config_path).is_file());

        let parsed: Value =
            serde_json::from_str(&fs::read_to_string(&config_path).unwrap()).unwrap();
        assert_eq!(parsed["globalShortcut"], "Cmd+Shift+C");
        assert!(parsed["mcpServers"]["filesystem"].is_object());
        assert!(parsed["mcpServers"].get("pixelmap-studio").is_none());
    }

    #[test]
    fn detection_handles_claude_desktop_vs_cli_fallback_and_rejects_unknown_app() {
        let tmp = TempEnv::new(TargetOs::Linux);
        let cli_config = tmp.env.home_dir.join(".claude.json");
        fs::write(
            &cli_config,
            r#"{"mcpServers": {"pixelmap-studio": {"command": "node", "args": []}}}"#,
        )
        .unwrap();

        let report = detect_apps_with_env(&tmp.env, Some("/srv/pixelmap.mjs".into()), true);
        assert_eq!(report.apps.len(), 3);

        let claude = report.apps.iter().find(|a| a.id == "claude").unwrap();
        assert!(claude.installed);
        assert!(claude.connected);
        assert_eq!(claude.config_path, cli_config.to_string_lossy());

        let desktop_dir = tmp.env.roaming_config_dir().join("Claude");
        fs::create_dir_all(&desktop_dir).unwrap();
        let report_desktop =
            detect_apps_with_env(&tmp.env, Some("/srv/pixelmap.mjs".into()), true);
        let claude_desktop = report_desktop.apps.iter().find(|a| a.id == "claude").unwrap();
        assert!(claude_desktop.installed);
        assert!(!claude_desktop.connected);
        assert_eq!(
            claude_desktop.config_path,
            desktop_dir
                .join("claude_desktop_config.json")
                .to_string_lossy()
        );

        let unknown_err = connect_app_with_env(
            &tmp.env,
            "unknown-app",
            Some("/srv/pixelmap.mjs".into()),
            None,
        )
        .expect_err("unknown app should fail");
        assert!(unknown_err.contains("Unsupported external AI app"));
    }

    #[test]
    fn connect_parses_utf8_bom_config_and_preserves_existing_keys() {
        let tmp = TempEnv::new(TargetOs::Windows);
        let config_path = tmp.env.home_dir.join(".cursor").join("mcp.json");
        fs::create_dir_all(config_path.parent().unwrap()).unwrap();
        let bom_raw = "\u{FEFF}{\n  \"existingKey\": true,\n  \"mcpServers\": {\n    \"other\": { \"command\": \"npx\", \"args\": [\"-y\", \"other\"] }\n  }\n}\n";
        fs::write(&config_path, bom_raw).unwrap();

        let res = connect_app_with_env(
            &tmp.env,
            "cursor",
            Some("C:/pixelmap/mcp-server/pixelmap-mcp-server.mjs".to_string()),
            None,
        )
        .expect("UTF-8 BOM config should parse and connect cleanly");

        assert!(res.connected);
        assert!(res.backup_path.is_some());

        let parsed: Value =
            serde_json::from_str(&fs::read_to_string(&config_path).unwrap()).unwrap();
        assert_eq!(parsed["existingKey"], true);
        assert_eq!(parsed["mcpServers"]["other"]["command"], "npx");
        assert_eq!(parsed["mcpServers"]["pixelmap-studio"]["command"], "node");
    }
}
