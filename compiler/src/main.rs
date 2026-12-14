use cinder_compiler::{compile_project, parse_target, read_project_file};
use serde_json::Value;
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::ExitCode;

fn run() -> Result<(), String> {
    let mut args = env::args().skip(1);
    let target_name = args.next().ok_or_else(|| {
        "usage: cinder-compile <pspdev|dotnet> <project.json> [output-file]".to_owned()
    })?;
    let target =
        parse_target(&target_name).ok_or_else(|| format!("unsupported target: {target_name}"))?;
    let input = args
        .next()
        .ok_or_else(|| "missing project JSON path".to_owned())?;
    let output_path = args.next().map(PathBuf::from);
    if args.next().is_some() {
        return Err("too many arguments".to_owned());
    }

    let source_text = read_project_file(&PathBuf::from(&input))?;
    let project: Value = serde_json::from_str(&source_text)
        .map_err(|error| format!("invalid project JSON: {error}"))?;
    let output = compile_project(&project, target);
    for diagnostic in &output.diagnostics {
        eprintln!("warning: {diagnostic}");
    }
    if let Some(path) = output_path {
        fs::write(&path, output.source)
            .map_err(|error| format!("cannot write {}: {error}", path.display()))?;
    } else {
        print!("{}", output.source);
    }
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("cinder-compile: {error}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use cinder_compiler::read_project_file;
    use std::fs::File;
    use std::io::Write;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    #[test]
    fn reads_project_json_from_sb3_archive() {
        let archive = make_archive("project.json", br#"{"targets":[]}"#);
        let project = read_project_file(&archive).expect("read project");
        std::fs::remove_file(archive).expect("remove fixture archive");
        assert_eq!(project, r#"{"targets":[]}"#);
    }

    #[test]
    fn rejects_sb3_without_project_json() {
        let archive = make_archive("asset.svg", b"<svg/>");
        let error = read_project_file(&archive).unwrap_err();
        std::fs::remove_file(archive).expect("remove fixture archive");
        assert!(error.contains("missing project.json"));
    }

    fn make_archive(entry_name: &str, contents: &[u8]) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let path =
            std::env::temp_dir().join(format!("cinder-test-{}-{nonce}.sb3", std::process::id()));
        let file = File::create(&path).expect("create fixture archive");
        let mut archive = ZipWriter::new(file);
        archive
            .start_file(entry_name, SimpleFileOptions::default())
            .expect("start archive entry");
        archive.write_all(contents).expect("write archive entry");
        archive.finish().expect("finish archive");
        path
    }
}
