use std::process::Command;

#[allow(dead_code)]
pub fn clean_host_command(cmd: &mut Command) {
    let Ok(appdir) = std::env::var("APPDIR") else {
        return;
    };
    clean_host_command_for_appdir(cmd, &appdir, |key| std::env::var(key).ok());
}

#[allow(dead_code)]
fn clean_host_command_for_appdir<F>(cmd: &mut Command, appdir_raw: &str, lookup: F)
where
    F: Fn(&str) -> Option<String>,
{
    let appdir = appdir_raw.trim_end_matches('/');
    if appdir.is_empty() {
        return;
    }

    let is_under_appdir = |entry: &str| -> bool {
        let trimmed = entry.trim();
        trimmed == appdir
            || trimmed
                .strip_prefix(appdir)
                .is_some_and(|rest| rest.starts_with('/'))
    };

    const PATH_LIST_VARS: &[&str] = &[
        "LD_LIBRARY_PATH",
        "PATH",
        "XDG_DATA_DIRS",
        "PYTHONPATH",
        "PERLLIB",
        "QT_PLUGIN_PATH",
        "GST_PLUGIN_SYSTEM_PATH",
        "GST_PLUGIN_SYSTEM_PATH_1_0",
        "GSETTINGS_SCHEMA_DIR",
        "GI_TYPELIB_PATH",
        "GTK_PATH",
    ];
    for var in PATH_LIST_VARS {
        if let Some(val) = lookup(var) {
            let kept: Vec<&str> = val
                .split(':')
                .filter(|part| !part.is_empty() && !is_under_appdir(part))
                .collect();
            if kept.is_empty() {
                cmd.env_remove(var);
            } else {
                cmd.env(var, kept.join(":"));
            }
        }
    }

    const SINGLE_PATH_VARS: &[&str] = &[
        "PYTHONHOME",
        "GTK_DATA_PREFIX",
        "GTK_EXE_PREFIX",
        "GTK_IM_MODULE_FILE",
        "GDK_PIXBUF_MODULE_FILE",
        "GIO_MODULE_DIR",
        "QT_QPA_PLATFORM_PLUGIN_PATH",
    ];
    let mut removed_pythonhome = false;
    for var in SINGLE_PATH_VARS {
        if let Some(val) = lookup(var) {
            if is_under_appdir(&val) {
                cmd.env_remove(var);
                if *var == "PYTHONHOME" {
                    removed_pythonhome = true;
                }
            }
        }
    }
    if removed_pythonhome {
        cmd.env_remove("PYTHONDONTWRITEBYTECODE");
    }

    for var in ["APPDIR", "APPIMAGE", "ARGV0", "OWD"] {
        cmd.env_remove(var);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn clean_host_command_strips_appdir_entries_and_preserves_host_paths() {
        let appdir = "/tmp/.mount_MoonCe123456";
        let mut cmd = Command::new("sh");
        cmd.arg("-c")
            .arg("printf '%s|%s|%s|%s' \"$LD_LIBRARY_PATH\" \"$PYTHONHOME\" \"$PATH\" \"$APPDIR\"");
        clean_host_command_for_appdir(&mut cmd, appdir, |key| match key {
            "LD_LIBRARY_PATH" => Some(format!(
                "{appdir}/usr/lib/:{appdir}/lib/x86_64-linux-gnu/:/opt/custom/lib"
            )),
            "PYTHONHOME" => Some(format!("{appdir}/usr/")),
            "PATH" => Some(format!("{appdir}/usr/bin/:/usr/local/bin:/usr/bin:/bin")),
            "GSETTINGS_SCHEMA_DIR" => Some(format!("{appdir}//usr/share/glib-2.0/schemas")),
            _ => None,
        });
        let out = cmd.output().unwrap();
        assert!(out.status.success());
        assert_eq!(
            String::from_utf8_lossy(&out.stdout),
            "/opt/custom/lib||/usr/local/bin:/usr/bin:/bin|"
        );
    }
}
