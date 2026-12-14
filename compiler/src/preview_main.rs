use cinder_compiler::{read_project_file, render_preview};
use serde_json::Value;
use std::env;
use std::fs;
use std::io::{self, Write};
use std::path::Path;
use std::process::ExitCode;

fn run() -> Result<(), String> {
    let mut args = env::args().skip(1);
    let input = args.next().ok_or_else(|| {
        "usage: cinder-preview <project.sb3|project.json> <frame.rgba>".to_owned()
    })?;
    let output = args
        .next()
        .ok_or_else(|| "missing output RGBA path".to_owned())?;
    if args.next().is_some() {
        return Err("too many arguments".to_owned());
    }

    let project_text = read_project_file(Path::new(&input))?;
    let project: Value = serde_json::from_str(&project_text)
        .map_err(|error| format!("invalid project JSON: {error}"))?;
    let frame = render_preview(&project)?;
    for diagnostic in frame.diagnostics {
        eprintln!("warning: {diagnostic}");
    }
    if output == "-" {
        io::stdout()
            .write_all(&frame.pixels)
            .map_err(|error| format!("cannot write RGBA frame to stdout: {error}"))?;
    } else {
        fs::write(&output, frame.pixels)
            .map_err(|error| format!("cannot write {}: {error}", output))?;
    }
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("cinder-preview: {error}");
            ExitCode::FAILURE
        }
    }
}
