use serde_json::{Map, Value};
use std::collections::{BTreeMap, HashMap};
use std::fs::File;
use std::io::Read;
use std::path::Path;

mod preview;
pub use preview::{render_preview, PreviewFrame};

const MAX_PROJECT_JSON_BYTES: u64 = 64 * 1024 * 1024;

fn read_bounded<R: Read>(reader: R, source: &str) -> Result<String, String> {
    let mut bytes = Vec::new();
    reader
        .take(MAX_PROJECT_JSON_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("cannot read {source}: {error}"))?;
    if bytes.len() as u64 > MAX_PROJECT_JSON_BYTES {
        return Err(format!(
            "{source} exceeds the {} MiB project size limit",
            MAX_PROJECT_JSON_BYTES / (1024 * 1024)
        ));
    }
    String::from_utf8(bytes).map_err(|error| format!("{source} is not valid UTF-8: {error}"))
}

pub fn read_project_file(path: &Path) -> Result<String, String> {
    let file =
        File::open(path).map_err(|error| format!("cannot read {}: {error}", path.display()))?;
    let is_sb3 = path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("sb3"));
    if is_sb3 {
        let mut archive = zip::ZipArchive::new(file)
            .map_err(|error| format!("invalid .sb3 archive {}: {error}", path.display()))?;
        let project = archive.by_name("project.json").map_err(|error| {
            format!(
                ".sb3 archive {} is missing project.json: {error}",
                path.display()
            )
        })?;
        if project.size() > MAX_PROJECT_JSON_BYTES {
            return Err(format!(
                "project.json in {} exceeds the {} MiB project size limit",
                path.display(),
                MAX_PROJECT_JSON_BYTES / (1024 * 1024)
            ));
        }
        read_bounded(project, "project.json")
    } else {
        let size = file
            .metadata()
            .map_err(|error| format!("cannot inspect {}: {error}", path.display()))?
            .len();
        if size > MAX_PROJECT_JSON_BYTES {
            return Err(format!(
                "{} exceeds the {} MiB project size limit",
                path.display(),
                MAX_PROJECT_JSON_BYTES / (1024 * 1024)
            ));
        }
        read_bounded(file, &path.display().to_string())
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Target {
    PspDev,
    Dotnet,
}

#[derive(Debug, Eq, PartialEq)]
pub struct CompileOutput {
    pub source: String,
    pub diagnostics: Vec<String>,
}

fn field<'a>(block: &'a Value, name: &str) -> Option<&'a Value> {
    block.get("fields")?.get(name)
}

fn field_text(block: &Value, name: &str) -> Option<String> {
    field(block, name)?
        .as_array()?
        .first()?
        .as_str()
        .map(str::to_owned)
}

fn input_value<'a>(block: &'a Value, name: &str) -> Option<&'a Value> {
    block.get("inputs")?.get(name)
}

fn input_block_id<'a>(input: &'a Value, blocks: &'a Map<String, Value>) -> Option<&'a str> {
    let values = input.as_array()?;
    for candidate in values.iter().skip(1) {
        if let Some(id) = candidate.as_str() {
            if blocks.contains_key(id) {
                return Some(id);
            }
        }
    }
    None
}

fn input_literal(input: &Value) -> Option<String> {
    let values = input.as_array()?;
    for candidate in values.iter().skip(1) {
        if let Some(parts) = candidate.as_array() {
            if parts.len() >= 2 {
                return Some(
                    parts[1]
                        .as_str()
                        .map(str::to_owned)
                        .unwrap_or_else(|| parts[1].to_string()),
                );
            }
        }
    }
    None
}

fn escaped_string(value: &str) -> String {
    let mut result = String::from("\"");
    for character in value.chars() {
        match character {
            '\\' => result.push_str("\\\\"),
            '"' => result.push_str("\\\""),
            '\n' => result.push_str("\\n"),
            '\r' => result.push_str("\\r"),
            '\t' => result.push_str("\\t"),
            character if character.is_control() => result.push(' '),
            character => result.push(character),
        }
    }
    result.push('"');
    result
}

fn identifier(value: &str) -> String {
    let mut result = String::new();
    for (index, character) in value.chars().enumerate() {
        if character.is_ascii_alphanumeric() || character == '_' {
            if index == 0 && character.is_ascii_digit() {
                result.push('_');
            }
            result.push(character);
        } else {
            result.push('_');
        }
    }
    if result.is_empty() {
        "variable".to_owned()
    } else {
        result
    }
}

fn number(value: &str) -> String {
    value
        .parse::<f64>()
        .map(|number| {
            if number.is_finite() {
                number.to_string()
            } else {
                "0".to_owned()
            }
        })
        .unwrap_or_else(|_| "0".to_owned())
}

struct Generator<'a> {
    blocks: &'a Map<String, Value>,
    target: Target,
    diagnostics: Vec<String>,
    variables: BTreeMap<String, String>,
    indent: usize,
    visited: HashMap<String, usize>,
}

impl<'a> Generator<'a> {
    fn new(blocks: &'a Map<String, Value>, target: Target) -> Self {
        let mut variables = BTreeMap::new();
        for block in blocks.values() {
            if block.get("opcode").and_then(Value::as_str) == Some("data_setvariableto")
                || block.get("opcode").and_then(Value::as_str) == Some("data_changevariableby")
            {
                if let Some(name) = field_text(block, "VARIABLE") {
                    variables.insert(name.clone(), identifier(&name));
                }
            }
        }
        Self {
            blocks,
            target,
            diagnostics: Vec::new(),
            variables,
            indent: 2,
            visited: HashMap::new(),
        }
    }

    fn line(&self, output: &mut String, text: &str) {
        output.push_str(&" ".repeat(self.indent));
        output.push_str(text);
        output.push('\n');
    }

    fn expression(&mut self, block_id: &str, depth: usize) -> String {
        if depth > 64 {
            self.diagnostics
                .push(format!("Expression nesting exceeded at block {block_id}"));
            return "0".to_owned();
        }
        let Some(block) = self.blocks.get(block_id) else {
            return "0".to_owned();
        };
        let opcode = block.get("opcode").and_then(Value::as_str).unwrap_or("");
        match opcode {
            "operator_add" | "operator_subtract" | "operator_multiply" | "operator_divide" => {
                let operator = match opcode {
                    "operator_add" => "+",
                    "operator_subtract" => "-",
                    "operator_multiply" => "*",
                    _ => "/",
                };
                let left = self.input_expression(block, "NUM1", depth + 1);
                let right = self.input_expression(block, "NUM2", depth + 1);
                format!("({left} {operator} {right})")
            }
            "operator_gt" | "operator_lt" | "operator_equals" => {
                let operator = match opcode {
                    "operator_gt" => ">",
                    "operator_lt" => "<",
                    _ => "==",
                };
                let left = self.input_expression(block, "OPERAND1", depth + 1);
                let right = self.input_expression(block, "OPERAND2", depth + 1);
                format!("({left} {operator} {right})")
            }
            "data_variable" => field_text(block, "VARIABLE")
                .and_then(|name| self.variables.get(&name).cloned())
                .unwrap_or_else(|| "0".to_owned()),
            "math_number" | "text" => field_text(block, "NUM")
                .or_else(|| field_text(block, "TEXT"))
                .map(|value| number(&value))
                .unwrap_or_else(|| "0".to_owned()),
            _ => {
                self.diagnostics
                    .push(format!("Unsupported reporter block: {opcode}"));
                "0".to_owned()
            }
        }
    }

    fn input_expression(&mut self, block: &Value, name: &str, depth: usize) -> String {
        let Some(input) = input_value(block, name) else {
            return "0".to_owned();
        };
        if let Some(id) = input_block_id(input, self.blocks) {
            return self.expression(id, depth + 1);
        }
        input_literal(input)
            .map(|value| number(&value))
            .unwrap_or_else(|| "0".to_owned())
    }

    fn input_text_expression(&mut self, block: &Value, name: &str) -> String {
        let Some(input) = input_value(block, name) else {
            return escaped_string("");
        };
        if let Some(id) = input_block_id(input, self.blocks) {
            let Some(reporter) = self.blocks.get(id) else {
                return escaped_string("");
            };
            if reporter.get("opcode").and_then(Value::as_str) == Some("text") {
                return field_text(reporter, "TEXT")
                    .map(|value| escaped_string(&value))
                    .unwrap_or_else(|| escaped_string(""));
            }
            self.diagnostics.push(format!(
                "Unsupported text reporter: {}",
                reporter
                    .get("opcode")
                    .and_then(Value::as_str)
                    .unwrap_or("unknown")
            ));
            return escaped_string("");
        }
        input_literal(input)
            .map(|value| escaped_string(&value))
            .unwrap_or_else(|| escaped_string(""))
    }

    fn condition(&mut self, block: &Value, name: &str) -> String {
        let Some(input) = input_value(block, name) else {
            return "0".to_owned();
        };
        if let Some(id) = input_block_id(input, self.blocks) {
            self.expression(id, 0)
        } else {
            input_literal(input)
                .map(|value| {
                    if value == "true" || value == "1" {
                        "1"
                    } else {
                        "0"
                    }
                    .to_owned()
                })
                .unwrap_or_else(|| "0".to_owned())
        }
    }

    fn emit_chain(&mut self, start: &str, output: &mut String, depth: usize) {
        if depth > 128 {
            self.diagnostics
                .push(format!("Statement chain exceeded at block {start}"));
            return;
        }
        let mut current = Some(start.to_owned());
        while let Some(id) = current {
            let count = self.visited.entry(id.clone()).or_default();
            *count += 1;
            if *count > 1 {
                self.diagnostics
                    .push(format!("Cycle detected in block chain at {id}"));
                return;
            }
            let Some(block) = self.blocks.get(&id) else {
                return;
            };
            let opcode = block.get("opcode").and_then(Value::as_str).unwrap_or("");
            match opcode {
                "motion_movesteps" => {
                    let value = self.input_expression(block, "STEPS", 0);
                    self.line(output, &format!("cinder_move_steps({value});"));
                }
                "motion_changexby" | "motion_changeyby" | "motion_setx" | "motion_sety" => {
                    let input = match opcode {
                        "motion_changexby" => "DX",
                        "motion_setx" => "X",
                        "motion_changeyby" => "DY",
                        _ => "Y",
                    };
                    let value = self.input_expression(block, input, 0);
                    let axis = if opcode.ends_with('x') || opcode.contains("xby") {
                        "x"
                    } else {
                        "y"
                    };
                    let operator = if opcode.starts_with("motion_change") {
                        "+="
                    } else {
                        "="
                    };
                    self.line(output, &format!("cinder_{axis} {operator} {value};"));
                }
                "motion_gotoxy" => {
                    let x = self.input_expression(block, "X", 0);
                    let y = self.input_expression(block, "Y", 0);
                    self.line(output, &format!("cinder_x = {x}; cinder_y = {y};"));
                }
                "motion_turnright" | "motion_turnleft" => {
                    let value = self.input_expression(block, "DEGREES", 0);
                    let sign = if opcode == "motion_turnright" {
                        "+"
                    } else {
                        "-"
                    };
                    self.line(
                        output,
                        &format!(
                            "cinder_direction = fmod(cinder_direction {sign} {value}, 360.0);"
                        ),
                    );
                }
                "looks_say" | "looks_think" => {
                    let value = self.input_text_expression(block, "MESSAGE");
                    self.line(output, &format!("cinder_say_text({value});"));
                }
                "dotnet_print" if self.target == Target::Dotnet => {
                    let value = self.input_text_expression(block, "TEXT");
                    self.line(output, &format!("Console.WriteLine({value});"));
                }
                "pspdev_vblank_wait" if self.target == Target::PspDev => {
                    self.line(output, "cinder_vblank_wait();");
                }
                "cinder3d_create_cube" => {
                    let created = if self.target == Target::Dotnet {
                        "true"
                    } else {
                        "1"
                    };
                    self.line(output, &format!("cinder3d_created = {created};"));
                }
                "cinder3d_set_position" => {
                    let x = self.input_expression(block, "X", 0);
                    let y = self.input_expression(block, "Y", 0);
                    let z = self.input_expression(block, "Z", 0);
                    self.line(
                        output,
                        &format!("cinder3d_x = {x}; cinder3d_y = {y}; cinder3d_z = {z};"),
                    );
                }
                "cinder3d_rotate" => {
                    let x = self.input_expression(block, "X", 0);
                    let y = self.input_expression(block, "Y", 0);
                    let z = self.input_expression(block, "Z", 0);
                    self.line(
                        output,
                        &format!("cinder3d_rx += {x}; cinder3d_ry += {y}; cinder3d_rz += {z};"),
                    );
                }
                "data_setvariableto" | "data_changevariableby" => {
                    if let Some(name) = field_text(block, "VARIABLE") {
                        let variable = self
                            .variables
                            .get(&name)
                            .cloned()
                            .unwrap_or_else(|| identifier(&name));
                        let value = self.input_expression(block, "VALUE", 0);
                        let operator = if opcode == "data_changevariableby" {
                            "+="
                        } else {
                            "="
                        };
                        self.line(output, &format!("{variable} {operator} {value};"));
                    }
                }
                "control_repeat" => {
                    let times = self.input_expression(block, "TIMES", 0);
                    self.line(
                        output,
                        &format!(
                            "for (int cinder_i = 0; cinder_i < (int)({times}); ++cinder_i) {{"
                        ),
                    );
                    self.indent += 2;
                    if let Some(substack) = input_value(block, "SUBSTACK")
                        .and_then(|input| input_block_id(input, self.blocks))
                        .map(str::to_owned)
                    {
                        self.emit_chain(&substack, output, depth + 1);
                    }
                    self.indent -= 2;
                    self.line(output, "}");
                }
                "control_repeat_until" => {
                    let condition = self.condition(block, "CONDITION");
                    self.line(output, &format!("while (!({condition})) {{"));
                    self.indent += 2;
                    if let Some(substack) = input_value(block, "SUBSTACK")
                        .and_then(|input| input_block_id(input, self.blocks))
                        .map(str::to_owned)
                    {
                        self.emit_chain(&substack, output, depth + 1);
                    }
                    self.indent -= 2;
                    self.line(output, "}");
                }
                "control_forever" => {
                    self.line(output, "for (;;) {");
                    self.indent += 2;
                    if let Some(substack) = input_value(block, "SUBSTACK")
                        .and_then(|input| input_block_id(input, self.blocks))
                        .map(str::to_owned)
                    {
                        self.emit_chain(&substack, output, depth + 1);
                    }
                    self.indent -= 2;
                    self.line(output, "}");
                }
                "control_if" | "control_if_else" => {
                    let test = self.condition(block, "CONDITION");
                    self.line(output, &format!("if ({test}) {{"));
                    self.indent += 2;
                    if let Some(substack) = input_value(block, "SUBSTACK")
                        .and_then(|input| input_block_id(input, self.blocks))
                        .map(str::to_owned)
                    {
                        self.emit_chain(&substack, output, depth + 1);
                    }
                    self.indent -= 2;
                    if opcode == "control_if_else" {
                        self.line(output, "} else {");
                        self.indent += 2;
                        if let Some(substack) = input_value(block, "SUBSTACK2")
                            .and_then(|input| input_block_id(input, self.blocks))
                            .map(str::to_owned)
                        {
                            self.emit_chain(&substack, output, depth + 1);
                        }
                        self.indent -= 2;
                    }
                    self.line(output, "}");
                }
                "event_whenflagclicked" | "event_whenkeypressed" => {}
                "control_wait" => {
                    let seconds = self.input_expression(block, "DURATION", 0);
                    self.line(output, &format!("cinder_wait_seconds({seconds});"));
                }
                "dotnet_print" | "pspdev_vblank_wait" => self.diagnostics.push(format!(
                    "Extension block {opcode} is not available for target {:?}",
                    self.target
                )),
                _ => self
                    .diagnostics
                    .push(format!("Unsupported statement block: {opcode}")),
            }
            current = block.get("next").and_then(Value::as_str).map(str::to_owned);
        }
    }
}

fn c_header(target: Target) -> &'static str {
    match target {
        Target::PspDev => {
            "#define _POSIX_C_SOURCE 199309L\n#include <math.h>\n#include <stdio.h>\n#include <time.h>\n#ifdef _WIN32\n#include <windows.h>\n#endif\n#ifdef __PSP__\n#include <pspkernel.h>\n#include <pspdebug.h>\n#include <pspdisplay.h>\n#define printf pspDebugScreenPrintf\nPSP_MODULE_INFO(\"Cinder Project\", 0, 1, 0);\nPSP_MAIN_THREAD_ATTR(THREAD_ATTR_USER | THREAD_ATTR_VFPU);\n#endif\n"
        }
        Target::Dotnet => "",
    }
}

const C_3D_RENDERER: &str = r#"
static unsigned char cinder_internal_3d_pixels[480 * 360 * 3];

static void cinder_internal_3d_pixel(int x, int y)
{
    size_t offset;
    if (x < 0 || x >= 480 || y < 0 || y >= 360) return;
    offset = ((size_t)y * 480 + (size_t)x) * 3;
    cinder_internal_3d_pixels[offset] = 255;
    cinder_internal_3d_pixels[offset + 1] = 124;
    cinder_internal_3d_pixels[offset + 2] = 34;
}

static void cinder_internal_3d_line(int x0, int y0, int x1, int y1)
{
    int dx = x1 >= x0 ? x1 - x0 : x0 - x1;
    int sx = x0 < x1 ? 1 : -1;
    int dy = -(y1 >= y0 ? y1 - y0 : y0 - y1);
    int sy = y0 < y1 ? 1 : -1;
    int error = dx + dy;
    for (;;) {
        int twice_error;
        cinder_internal_3d_pixel(x0, y0);
        if (x0 == x1 && y0 == y1) break;
        twice_error = 2 * error;
        if (twice_error >= dy) { error += dy; x0 += sx; }
        if (twice_error <= dx) { error += dx; y0 += sy; }
    }
}

static int cinder_internal_3d_project(
    double vx, double vy, double vz,
    double tx, double ty, double tz,
    double rotation_x, double rotation_y, double rotation_z,
    int *screen_x, int *screen_y)
{
    const double pi = 3.14159265358979323846;
    double rx = rotation_x * pi / 180.0;
    double ry = rotation_y * pi / 180.0;
    double rz = rotation_z * pi / 180.0;
    double y1 = vy * cos(rx) - vz * sin(rx);
    double z1 = vy * sin(rx) + vz * cos(rx);
    double x2 = vx * cos(ry) + z1 * sin(ry);
    double z2 = -vx * sin(ry) + z1 * cos(ry);
    double x3 = x2 * cos(rz) - y1 * sin(rz) + tx;
    double y3 = x2 * sin(rz) + y1 * cos(rz) + ty;
    double depth = 260.0 + z2 + tz;
    double scale;
    if (!isfinite(x3) || !isfinite(y3) || !isfinite(depth) || depth < 16.0) return 0;
    scale = 180.0 / depth;
    x3 = 240.0 + x3 * scale;
    y3 = 180.0 - y3 * scale;
    if (!isfinite(x3) || !isfinite(y3)) return 0;
    if (x3 < -2048.0) x3 = -2048.0;
    if (x3 > 2048.0) x3 = 2048.0;
    if (y3 < -2048.0) y3 = -2048.0;
    if (y3 > 2048.0) y3 = 2048.0;
    *screen_x = (int)lround(x3);
    *screen_y = (int)lround(y3);
    return 1;
}

static int cinder_internal_3d_render_ppm(
    double x, double y, double z, double rotation_x, double rotation_y, double rotation_z)
{
    static const double vertices[8][3] = {
        {-18, -18, -18}, {18, -18, -18}, {-18, 18, -18}, {18, 18, -18},
        {-18, -18, 18}, {18, -18, 18}, {-18, 18, 18}, {18, 18, 18}
    };
    static const int edges[12][2] = {
        {0, 1}, {1, 3}, {3, 2}, {2, 0}, {4, 5}, {5, 7},
        {7, 6}, {6, 4}, {0, 4}, {1, 5}, {2, 6}, {3, 7}
    };
    int projected[8][2];
    int valid[8];
    int edge_index;
    int vertex_index;
    size_t pixel_index;
    FILE *image;
    static const char header[] = "P6\n480 360\n255\n";

    for (pixel_index = 0; pixel_index < sizeof(cinder_internal_3d_pixels); ++pixel_index) {
        cinder_internal_3d_pixels[pixel_index] = 255;
    }
    for (vertex_index = 0; vertex_index < 8; ++vertex_index) {
        valid[vertex_index] = cinder_internal_3d_project(
            vertices[vertex_index][0], vertices[vertex_index][1], vertices[vertex_index][2],
            x, y, z, rotation_x, rotation_y, rotation_z,
            &projected[vertex_index][0], &projected[vertex_index][1]);
    }
    for (edge_index = 0; edge_index < 12; ++edge_index) {
        int first = edges[edge_index][0];
        int second = edges[edge_index][1];
        if (valid[first] && valid[second]) {
            cinder_internal_3d_line(
                projected[first][0], projected[first][1],
                projected[second][0], projected[second][1]);
        }
    }
    image = fopen("cinder-stage.ppm", "wb");
    if (image == NULL) return 0;
    if (fwrite(header, 1, sizeof(header) - 1, image) != sizeof(header) - 1 ||
        fwrite(cinder_internal_3d_pixels, 1, sizeof(cinder_internal_3d_pixels), image) !=
            sizeof(cinder_internal_3d_pixels)) {
        fclose(image);
        return 0;
    }
    return fclose(image) == 0;
}
"#;

const CSHARP_3D_RENDERER: &str = r#"
  static void Cinder3dPixel(byte[] pixels, int x, int y) {
    if (x < 0 || x >= 480 || y < 0 || y >= 360) return;
    int offset = (y * 480 + x) * 3;
    pixels[offset] = 255;
    pixels[offset + 1] = 124;
    pixels[offset + 2] = 34;
  }
  static void Cinder3dLine(byte[] pixels, int x0, int y0, int x1, int y1) {
    int dx = Math.Abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    int dy = -Math.Abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    int error = dx + dy;
    while (true) {
      Cinder3dPixel(pixels, x0, y0);
      if (x0 == x1 && y0 == y1) break;
      int twiceError = 2 * error;
      if (twiceError >= dy) { error += dy; x0 += sx; }
      if (twiceError <= dx) { error += dx; y0 += sy; }
    }
  }
  static bool Cinder3dProject(double vx, double vy, double vz, double x, double y, double z,
      double rotationX, double rotationY, double rotationZ, out int screenX, out int screenY) {
    double rx = rotationX * Math.PI / 180.0, ry = rotationY * Math.PI / 180.0;
    double rz = rotationZ * Math.PI / 180.0;
    double y1 = vy * Math.Cos(rx) - vz * Math.Sin(rx);
    double z1 = vy * Math.Sin(rx) + vz * Math.Cos(rx);
    double x2 = vx * Math.Cos(ry) + z1 * Math.Sin(ry);
    double z2 = -vx * Math.Sin(ry) + z1 * Math.Cos(ry);
    double x3 = x2 * Math.Cos(rz) - y1 * Math.Sin(rz) + x;
    double y3 = x2 * Math.Sin(rz) + y1 * Math.Cos(rz) + y;
    double depth = 260.0 + z2 + z;
    screenX = screenY = 0;
    if (!double.IsFinite(x3) || !double.IsFinite(y3) || !double.IsFinite(depth) || depth < 16.0) return false;
    double scale = 180.0 / depth;
    x3 = Math.Clamp(240.0 + x3 * scale, -2048.0, 2048.0);
    y3 = Math.Clamp(180.0 - y3 * scale, -2048.0, 2048.0);
    screenX = (int)Math.Round(x3);
    screenY = (int)Math.Round(y3);
    return true;
  }
  static void RenderCubePpm(double x, double y, double z, double rotationX, double rotationY, double rotationZ) {
    double[][] vertices = {
      new double[] {-18, -18, -18}, new double[] {18, -18, -18},
      new double[] {-18, 18, -18}, new double[] {18, 18, -18},
      new double[] {-18, -18, 18}, new double[] {18, -18, 18},
      new double[] {-18, 18, 18}, new double[] {18, 18, 18}
    };
    int[][] edges = {
      new int[] {0, 1}, new int[] {1, 3}, new int[] {3, 2}, new int[] {2, 0},
      new int[] {4, 5}, new int[] {5, 7}, new int[] {7, 6}, new int[] {6, 4},
      new int[] {0, 4}, new int[] {1, 5}, new int[] {2, 6}, new int[] {3, 7}
    };
    int[][] projected = new int[8][];
    bool[] valid = new bool[8];
    byte[] pixels = new byte[480 * 360 * 3];
    Array.Fill(pixels, (byte)255);
    for (int i = 0; i < vertices.Length; ++i) {
      projected[i] = new int[2];
      valid[i] = Cinder3dProject(vertices[i][0], vertices[i][1], vertices[i][2], x, y, z,
        rotationX, rotationY, rotationZ, out projected[i][0], out projected[i][1]);
    }
    foreach (int[] edge in edges) {
      if (valid[edge[0]] && valid[edge[1]])
        Cinder3dLine(pixels, projected[edge[0]][0], projected[edge[0]][1],
          projected[edge[1]][0], projected[edge[1]][1]);
    }
    byte[] header = Encoding.ASCII.GetBytes("P6\n480 360\n255\n");
    byte[] image = new byte[header.Length + pixels.Length];
    Buffer.BlockCopy(header, 0, image, 0, header.Length);
    Buffer.BlockCopy(pixels, 0, image, header.Length, pixels.Length);
    File.WriteAllBytes("cinder-stage.ppm", image);
  }
"#;

pub fn compile_project(project: &Value, target: Target) -> CompileOutput {
    let mut diagnostics = Vec::new();
    let mut body = String::new();
    let targets = match project.get("targets").and_then(Value::as_array) {
        Some(targets) => targets,
        None => {
            return CompileOutput {
                source: String::new(),
                diagnostics: vec!["Project is missing a targets array".to_owned()],
            }
        }
    };

    for sprite in targets {
        let blocks = match sprite.get("blocks").and_then(Value::as_object) {
            Some(blocks) => blocks,
            None => continue,
        };
        let mut generator = Generator::new(blocks, target);
        for (id, block) in blocks {
            if block.get("topLevel").and_then(Value::as_bool) != Some(true)
                || block.get("opcode").and_then(Value::as_str) != Some("event_whenflagclicked")
            {
                continue;
            }
            generator.emit_chain(id, &mut body, 0);
        }
        diagnostics.append(&mut generator.diagnostics);
    }

    let variable_declarations = targets
        .iter()
        .filter_map(|sprite| sprite.get("variables").and_then(Value::as_object))
        .flat_map(|variables| variables.values())
        .filter_map(|variable| {
            let values = variable.as_array()?;
            let name = values.first()?.as_str()?;
            Some((
                identifier(name),
                values.get(1).and_then(Value::as_f64).unwrap_or(0.0),
            ))
        })
        .collect::<BTreeMap<_, _>>();

    let source = match target {
        Target::PspDev => {
            let declarations = variable_declarations
                .iter()
                .map(|(name, value)| format!("  double {name} = {value};\n"))
                .collect::<String>();
            format!(
                "{}\n{}\n\
                static double cinder_x = 0, cinder_y = 0, cinder_direction = 90;\n\
                static int cinder3d_created = 0;\n\
                static double cinder3d_x = 0, cinder3d_y = 0, cinder3d_z = 0, cinder3d_rx = 0, cinder3d_ry = 0, cinder3d_rz = 0;\n\
                void cinder_vblank_wait(void) {{\n#ifdef __PSP__\n  sceDisplayWaitVblankStart();\n#endif\n}}\n\
                void cinder_wait_seconds(double seconds) {{\n  if (seconds <= 0) return;\n#ifdef __PSP__\n  sceKernelDelayThread((unsigned int)(seconds * 1000000.0));\n#elif defined(_WIN32)\n  Sleep((DWORD)(seconds * 1000.0));\n#else\n  struct timespec delay; delay.tv_sec = (time_t)seconds; delay.tv_nsec = (long)((seconds - delay.tv_sec) * 1000000000.0); nanosleep(&delay, NULL);\n#endif\n}}\n\
                void cinder_move_steps(double steps) {{ double r = cinder_direction * 0.017453292519943295; cinder_x += sin(r) * steps; cinder_y += cos(r) * steps; }}\n\
                void cinder_say_text(const char *value) {{ printf(\"say: %s\\n\", value); }}\n\
                int main(void) {{\n#ifdef __PSP__\n  pspDebugScreenInit();\n#endif\n{}  printf(\"Cinder stage: x=%g y=%g direction=%g\\n\", cinder_x, cinder_y, cinder_direction);\n  if (cinder3d_created) {{\n    printf(\"Cinder 3D cube: position=(%g,%g,%g) rotation=(%g,%g,%g)\\n\", cinder3d_x, cinder3d_y, cinder3d_z, cinder3d_rx, cinder3d_ry, cinder3d_rz);\n    if (!cinder_internal_3d_render_ppm(cinder3d_x, cinder3d_y, cinder3d_z, cinder3d_rx, cinder3d_ry, cinder3d_rz)) {{ fprintf(stderr, \"Could not write cinder-stage.ppm\\n\"); return 1; }}\n  }}\n#ifdef __PSP__\n  sceKernelSleepThread();\n#endif\n  return 0;\n}}\n",
                c_header(target),
                C_3D_RENDERER,
                format!("{declarations}{body}")
            )
        }
        Target::Dotnet => {
            let declarations = variable_declarations
                .iter()
                .map(|(name, value)| format!("    static double {name} = {value};\n"))
                .collect::<String>();
            let transformed_body = body
                .replace("cinder_move_steps(", "MoveSteps(")
                .replace("cinder_x", "x")
                .replace("cinder_y", "y")
                .replace("cinder_direction", "direction")
                .replace("cinder_say_text(", "SayText(")
                .replace("cinder_wait_seconds(", "WaitSeconds(")
                .replace("cinder3d_created", "cubeCreated")
                .replace("cinder3d_x", "cubeX")
                .replace("cinder3d_y", "cubeY")
                .replace("cinder3d_z", "cubeZ")
                .replace("cinder3d_rx", "cubeRX")
                .replace("cinder3d_ry", "cubeRY")
                .replace("cinder3d_rz", "cubeRZ")
                .replace("fmod(", "Math.IEEERemainder(");
            format!(
                "using System;\nusing System.IO;\nusing System.Text;\npublic static class Program {{\n  static double x = 0, y = 0, direction = 90;\n  static bool cubeCreated = false;\n  static double cubeX = 0, cubeY = 0, cubeZ = 0, cubeRX = 0, cubeRY = 0, cubeRZ = 0;\n{declarations}  static void MoveSteps(double steps) {{ var r = direction * Math.PI / 180.0; x += Math.Sin(r) * steps; y += Math.Cos(r) * steps; }}\n  static void SayText(string value) {{ Console.WriteLine($\"say: {{value}}\"); }}\n  static void WaitSeconds(double seconds) {{ if (seconds > 0) System.Threading.Thread.Sleep(TimeSpan.FromSeconds(seconds)); }}\n{CSHARP_3D_RENDERER}  public static void Main() {{\n{transformed_body}    Console.WriteLine($\"Cinder stage: x={{x}} y={{y}} direction={{direction}}\");\n    if (cubeCreated) {{\n      Console.WriteLine($\"Cinder 3D cube: position=({{cubeX}},{{cubeY}},{{cubeZ}}) rotation=({{cubeRX}},{{cubeRY}},{{cubeRZ}})\");\n      RenderCubePpm(cubeX, cubeY, cubeZ, cubeRX, cubeRY, cubeRZ);\n    }}\n  }}\n}}\n"
            )
        }
    };

    CompileOutput {
        source,
        diagnostics,
    }
}

pub fn parse_target(value: &str) -> Option<Target> {
    match value {
        "pspdev" | "c" | "c++" => Some(Target::PspDev),
        "dotnet" | "csharp" | "c#" => Some(Target::Dotnet),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn emits_native_move_and_reports_unsupported_blocks() {
        let project = json!({
            "targets": [{
                "name": "Sprite1",
                "variables": {},
                "blocks": {
                    "hat": {"opcode":"event_whenflagclicked","next":"move","topLevel":true},
                    "move": {"opcode":"motion_movesteps","next":"change-x","inputs":{"STEPS":[1,[4,"10"]]}},
                    "change-x": {"opcode":"motion_changexby","next":"unknown","inputs":{"DX":[1,[4,"5"]]}},
                    "unknown": {"opcode":"looks_changeeffectby","next":null}
                }
            }]
        });
        let output = compile_project(&project, Target::PspDev);
        assert!(output.source.contains("cinder_move_steps(10)"));
        assert!(output.source.contains("cinder_x += 5"));
        assert!(output
            .diagnostics
            .iter()
            .any(|message| message.contains("looks_changeeffectby")));
    }

    #[test]
    fn emits_csharp_for_dotnet_target() {
        let project = json!({
            "targets": [{
                "blocks": {
                    "hat": {"opcode":"event_whenflagclicked","next":"move","topLevel":true},
                    "move": {"opcode":"motion_movesteps","inputs":{"STEPS":[1,[4,"5"]]}}
                }
            }]
        });
        let output = compile_project(&project, Target::Dotnet);
        assert!(output.source.contains("public static class Program"));
        assert!(output.source.contains("MoveSteps(5)"));
    }

    #[test]
    fn emits_variable_updates_and_repeat_blocks() {
        let project = json!({
            "targets": [{
                "variables": {"id-score": ["score", 0]},
                "blocks": {
                    "hat": {"opcode":"event_whenflagclicked","next":"set","topLevel":true},
                    "set": {"opcode":"data_setvariableto","next":"repeat","fields":{"VARIABLE":["score","id-score"]},"inputs":{"VALUE":[1,[4,"1"]]}},
                    "repeat": {"opcode":"control_repeat","next":null,"inputs":{"TIMES":[1,[4,"3"]],"SUBSTACK":[2,"change"]}},
                    "change": {"opcode":"data_changevariableby","fields":{"VARIABLE":["score","id-score"]},"inputs":{"VALUE":[1,[4,"2"]]}}
                }
            }]
        });
        let output = compile_project(&project, Target::PspDev);
        assert!(output.source.contains("double score = 0"));
        assert!(output.source.contains("score = 1"));
        assert!(output
            .source
            .contains("for (int cinder_i = 0; cinder_i < (int)(3);"));
        assert!(output.source.contains("score += 2"));
        assert!(output.diagnostics.is_empty());
    }

    #[test]
    fn compiles_3d_and_target_specific_extension_blocks() {
        let project = json!({
            "targets": [{
                "blocks": {
                    "hat": {"opcode":"event_whenflagclicked","next":"create","topLevel":true},
                    "create": {"opcode":"cinder3d_create_cube","next":"position"},
                    "position": {"opcode":"cinder3d_set_position","next":"rotate","inputs":{
                        "X":[1,[4,"1"]],"Y":[1,[4,"2"]],"Z":[1,[4,"3"]]
                    }},
                    "rotate": {"opcode":"cinder3d_rotate","next":"print","inputs":{
                        "X":[1,[4,"0"]],"Y":[1,[4,"45"]],"Z":[1,[4,"0"]]
                    }},
                    "print": {"opcode":"dotnet_print","next":null,"inputs":{
                        "TEXT":[1,[10,"ready"]]
                    }}
                }
            }]
        });

        let dotnet = compile_project(&project, Target::Dotnet);
        assert!(dotnet.source.contains("cubeCreated = true"));
        assert!(dotnet.source.contains("cubeX = 1"));
        assert!(dotnet.source.contains("cubeRY += 45"));
        assert!(dotnet.source.contains("Console.WriteLine(\"ready\")"));
        assert!(dotnet.source.contains("RenderCubePpm(cubeX"));
        assert!(dotnet.source.contains("File.WriteAllBytes(\"cinder-stage.ppm\""));
        assert!(dotnet.diagnostics.is_empty());

        let pspdev = compile_project(&project, Target::PspDev);
        assert!(pspdev.source.contains("cinder3d_x = 1"));
        assert!(pspdev.source.contains("cinder_internal_3d_render_ppm"));
        assert!(pspdev
            .diagnostics
            .iter()
            .any(|message| message.contains("dotnet_print")));
    }
}
