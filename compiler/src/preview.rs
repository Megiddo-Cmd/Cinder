use crate::{field_text, input_block_id, input_literal, input_value};
use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};
use std::ffi::c_void;

const MAX_EXECUTED_BLOCKS: usize = 100_000;

unsafe extern "C" {
    fn cinder_runtime_create() -> *mut c_void;
    fn cinder_runtime_destroy(runtime: *mut c_void);
    fn cinder_runtime_add_sprite(
        runtime: *mut c_void,
        x: f64,
        y: f64,
        red: u8,
        green: u8,
        blue: u8,
    ) -> i32;
    fn cinder_runtime_add_cube(
        runtime: *mut c_void,
        x: f64,
        y: f64,
        z: f64,
        red: u8,
        green: u8,
        blue: u8,
    ) -> i32;
    fn cinder_runtime_move_sprite(runtime: *mut c_void, sprite_index: i32, steps: f64);
    fn cinder_runtime_set_sprite_position(runtime: *mut c_void, sprite_index: i32, x: f64, y: f64);
    fn cinder_runtime_turn_sprite(runtime: *mut c_void, sprite_index: i32, degrees: f64);
    fn cinder_runtime_set_cube_position(
        runtime: *mut c_void,
        cube_index: i32,
        x: f64,
        y: f64,
        z: f64,
    );
    fn cinder_runtime_rotate_cube(runtime: *mut c_void, cube_index: i32, x: f64, y: f64, z: f64);
    fn cinder_runtime_render(runtime: *mut c_void);
    fn cinder_runtime_pixels(runtime: *const c_void, length: *mut usize) -> *const u8;
}

pub struct PreviewFrame {
    pub pixels: Vec<u8>,
    pub diagnostics: Vec<String>,
}

struct Runtime(*mut c_void);

impl Runtime {
    fn new() -> Result<Self, String> {
        let runtime = unsafe { cinder_runtime_create() };
        if runtime.is_null() {
            Err("native stage runtime could not allocate its framebuffer".to_owned())
        } else {
            Ok(Self(runtime))
        }
    }

    fn add_sprite(&self, x: f64, y: f64, color: (u8, u8, u8)) -> Result<i32, String> {
        let index = unsafe { cinder_runtime_add_sprite(self.0, x, y, color.0, color.1, color.2) };
        if index < 0 {
            Err("native stage runtime has reached its sprite limit".to_owned())
        } else {
            Ok(index)
        }
    }

    fn add_cube(&self, color: (u8, u8, u8)) -> Result<i32, String> {
        let index =
            unsafe { cinder_runtime_add_cube(self.0, 0.0, 0.0, 0.0, color.0, color.1, color.2) };
        if index < 0 {
            Err("native stage runtime has reached its cube limit".to_owned())
        } else {
            Ok(index)
        }
    }

    fn render(&self) -> Result<Vec<u8>, String> {
        unsafe {
            cinder_runtime_render(self.0);
            let mut length = 0;
            let pixels = cinder_runtime_pixels(self.0, &mut length);
            if pixels.is_null() || length == 0 {
                return Err("native stage runtime returned an empty frame".to_owned());
            }
            Ok(std::slice::from_raw_parts(pixels, length).to_vec())
        }
    }
}

impl Drop for Runtime {
    fn drop(&mut self) {
        unsafe {
            cinder_runtime_destroy(self.0);
        }
    }
}

struct SpriteState {
    index: i32,
    x: f64,
    y: f64,
    direction: f64,
}

#[derive(Default)]
struct CubeState {
    index: Option<i32>,
}

fn numeric_literal(value: &Value) -> f64 {
    value
        .as_f64()
        .or_else(|| value.as_str().and_then(|text| text.parse::<f64>().ok()))
        .filter(|number| number.is_finite())
        .unwrap_or(0.0)
}

fn input_number(
    block: &Value,
    input_name: &str,
    blocks: &Map<String, Value>,
    variables: &HashMap<String, f64>,
    depth: usize,
) -> f64 {
    if depth > 64 {
        return 0.0;
    }
    let Some(input) = input_value(block, input_name) else {
        return 0.0;
    };
    if let Some(id) = input_block_id(input, blocks) {
        return reporter_value(id, blocks, variables, depth + 1);
    }
    input_literal(input)
        .map(|value| value.parse::<f64>().unwrap_or(0.0))
        .filter(|value| value.is_finite())
        .unwrap_or(0.0)
}

fn reporter_value(
    id: &str,
    blocks: &Map<String, Value>,
    variables: &HashMap<String, f64>,
    depth: usize,
) -> f64 {
    if depth > 64 {
        return 0.0;
    }
    let Some(block) = blocks.get(id) else {
        return 0.0;
    };
    let opcode = block.get("opcode").and_then(Value::as_str).unwrap_or("");
    match opcode {
        "operator_add" | "operator_subtract" | "operator_multiply" | "operator_divide" => {
            let left = input_number(block, "NUM1", blocks, variables, depth + 1);
            let right = input_number(block, "NUM2", blocks, variables, depth + 1);
            match opcode {
                "operator_add" => left + right,
                "operator_subtract" => left - right,
                "operator_multiply" => left * right,
                _ if right != 0.0 => left / right,
                _ => 0.0,
            }
        }
        "operator_gt" | "operator_lt" | "operator_equals" => {
            let left = input_number(block, "OPERAND1", blocks, variables, depth + 1);
            let right = input_number(block, "OPERAND2", blocks, variables, depth + 1);
            match opcode {
                "operator_gt" => (left > right) as u8 as f64,
                "operator_lt" => (left < right) as u8 as f64,
                _ => (left == right) as u8 as f64,
            }
        }
        "operator_and" | "operator_or" => {
            let left = input_number(block, "OPERAND1", blocks, variables, depth + 1) != 0.0;
            let right = input_number(block, "OPERAND2", blocks, variables, depth + 1) != 0.0;
            (if opcode == "operator_and" {
                left && right
            } else {
                left || right
            }) as u8 as f64
        }
        "operator_not" => {
            (input_number(block, "OPERAND", blocks, variables, depth + 1) == 0.0) as u8 as f64
        }
        "data_variable" => field_text(block, "VARIABLE")
            .and_then(|name| variables.get(&name).copied())
            .unwrap_or(0.0),
        "math_number" => field_text(block, "NUM")
            .map(|value| value.parse::<f64>().unwrap_or(0.0))
            .unwrap_or(0.0),
        "text" => field_text(block, "TEXT")
            .map(|value| value.parse::<f64>().unwrap_or(0.0))
            .unwrap_or(0.0),
        _ => 0.0,
    }
}

fn substack_id(block: &Value, input_name: &str, blocks: &Map<String, Value>) -> Option<String> {
    input_value(block, input_name)
        .and_then(|input| input_block_id(input, blocks))
        .map(str::to_owned)
}

#[allow(clippy::too_many_arguments)]
fn run_chain(
    start: &str,
    blocks: &Map<String, Value>,
    runtime: &Runtime,
    sprite: &mut SpriteState,
    cube: &mut CubeState,
    variables: &mut HashMap<String, f64>,
    diagnostics: &mut Vec<String>,
    budget: &mut usize,
    depth: usize,
) {
    if depth > 64 {
        diagnostics.push(format!("Preview control nesting exceeded at block {start}"));
        return;
    }
    let mut current = Some(start.to_owned());
    let mut visited = HashSet::new();
    while let Some(id) = current {
        *budget += 1;
        if *budget > MAX_EXECUTED_BLOCKS {
            diagnostics
                .push("Preview execution stopped at its 100000-block safety limit".to_owned());
            return;
        }
        if !visited.insert(id.clone()) {
            diagnostics.push(format!("Preview detected a cycle at block {id}"));
            return;
        }
        let Some(block) = blocks.get(&id) else {
            return;
        };
        let opcode = block.get("opcode").and_then(Value::as_str).unwrap_or("");
        match opcode {
            "event_whenflagclicked" | "event_whenkeypressed" => {}
            "motion_movesteps" => {
                let steps = input_number(block, "STEPS", blocks, variables, 0);
                unsafe { cinder_runtime_move_sprite(runtime.0, sprite.index, steps) };
                let radians = sprite.direction.to_radians();
                sprite.x += radians.sin() * steps;
                sprite.y += radians.cos() * steps;
            }
            "motion_changexby" | "motion_changeyby" | "motion_setx" | "motion_sety" => {
                let value = input_number(
                    block,
                    match opcode {
                        "motion_changexby" => "DX",
                        "motion_setx" => "X",
                        "motion_changeyby" => "DY",
                        _ => "Y",
                    },
                    blocks,
                    variables,
                    0,
                );
                match opcode {
                    "motion_changexby" => sprite.x += value,
                    "motion_changeyby" => sprite.y += value,
                    "motion_setx" => sprite.x = value,
                    _ => sprite.y = value,
                }
                unsafe {
                    cinder_runtime_set_sprite_position(runtime.0, sprite.index, sprite.x, sprite.y)
                };
            }
            "motion_gotoxy" => {
                sprite.x = input_number(block, "X", blocks, variables, 0);
                sprite.y = input_number(block, "Y", blocks, variables, 0);
                unsafe {
                    cinder_runtime_set_sprite_position(runtime.0, sprite.index, sprite.x, sprite.y)
                };
            }
            "motion_turnright" | "motion_turnleft" => {
                let mut degrees = input_number(block, "DEGREES", blocks, variables, 0);
                if opcode == "motion_turnleft" {
                    degrees = -degrees;
                }
                sprite.direction = (sprite.direction + degrees).rem_euclid(360.0);
                unsafe { cinder_runtime_turn_sprite(runtime.0, sprite.index, degrees) };
            }
            "data_setvariableto" | "data_changevariableby" => {
                if let Some(name) = field_text(block, "VARIABLE") {
                    let value = input_number(block, "VALUE", blocks, variables, 0);
                    let variable = variables.entry(name).or_default();
                    if opcode == "data_changevariableby" {
                        *variable += value;
                    } else {
                        *variable = value;
                    }
                }
            }
            "control_repeat" => {
                let times = input_number(block, "TIMES", blocks, variables, 0)
                    .floor()
                    .clamp(0.0, 10_000.0) as usize;
                if let Some(substack) = substack_id(block, "SUBSTACK", blocks) {
                    for _ in 0..times {
                        run_chain(
                            &substack,
                            blocks,
                            runtime,
                            sprite,
                            cube,
                            variables,
                            diagnostics,
                            budget,
                            depth + 1,
                        );
                        if *budget > MAX_EXECUTED_BLOCKS {
                            return;
                        }
                    }
                }
            }
            "control_repeat_until" => {
                if let Some(substack) = substack_id(block, "SUBSTACK", blocks) {
                    while input_number(block, "CONDITION", blocks, variables, 0) == 0.0 {
                        *budget += 1;
                        if *budget > MAX_EXECUTED_BLOCKS {
                            diagnostics.push(
                                "Preview execution stopped at its 100000-block safety limit"
                                    .to_owned(),
                            );
                            return;
                        }
                        run_chain(
                            &substack,
                            blocks,
                            runtime,
                            sprite,
                            cube,
                            variables,
                            diagnostics,
                            budget,
                            depth + 1,
                        );
                    }
                }
            }
            "control_forever" => {
                if let Some(substack) = substack_id(block, "SUBSTACK", blocks) {
                    loop {
                        *budget += 1;
                        if *budget > MAX_EXECUTED_BLOCKS {
                            diagnostics.push(
                                "Preview execution stopped at its 100000-block safety limit"
                                    .to_owned(),
                            );
                            return;
                        }
                        run_chain(
                            &substack,
                            blocks,
                            runtime,
                            sprite,
                            cube,
                            variables,
                            diagnostics,
                            budget,
                            depth + 1,
                        );
                    }
                }
            }
            "control_if" | "control_if_else" => {
                let condition = input_number(block, "CONDITION", blocks, variables, 0) != 0.0;
                let input_name = if condition { "SUBSTACK" } else { "SUBSTACK2" };
                if condition || opcode == "control_if_else" {
                    if let Some(substack) = substack_id(block, input_name, blocks) {
                        run_chain(
                            &substack,
                            blocks,
                            runtime,
                            sprite,
                            cube,
                            variables,
                            diagnostics,
                            budget,
                            depth + 1,
                        );
                    }
                }
            }
            "looks_say" | "looks_think" | "dotnet_print" | "pspdev_vblank_wait" => {}
            "cinder3d_create_cube" => match runtime.add_cube((40, 100, 245)) {
                Ok(index) => cube.index = Some(index),
                Err(error) => diagnostics.push(error),
            },
            "cinder3d_set_position" => {
                if let Some(index) = cube.index {
                    let x = input_number(block, "X", blocks, variables, 0);
                    let y = input_number(block, "Y", blocks, variables, 0);
                    let z = input_number(block, "Z", blocks, variables, 0);
                    unsafe { cinder_runtime_set_cube_position(runtime.0, index, x, y, z) };
                } else {
                    diagnostics.push("3D position block requires create cube first".to_owned());
                }
            }
            "cinder3d_rotate" => {
                if let Some(index) = cube.index {
                    let x = input_number(block, "X", blocks, variables, 0);
                    let y = input_number(block, "Y", blocks, variables, 0);
                    let z = input_number(block, "Z", blocks, variables, 0);
                    unsafe { cinder_runtime_rotate_cube(runtime.0, index, x, y, z) };
                } else {
                    diagnostics.push("3D rotate block requires create cube first".to_owned());
                }
            }
            "control_wait" => diagnostics.push("Native preview renders without waiting".to_owned()),
            _ => diagnostics.push(format!("Native preview skipped unsupported block {opcode}")),
        }
        current = block.get("next").and_then(Value::as_str).map(str::to_owned);
    }
}

pub fn render_preview(project: &Value) -> Result<PreviewFrame, String> {
    let targets = project
        .get("targets")
        .and_then(Value::as_array)
        .ok_or_else(|| "Project is missing a targets array".to_owned())?;
    let runtime = Runtime::new()?;
    let palette = [
        (255, 75, 75),
        (50, 130, 255),
        (80, 190, 100),
        (240, 160, 40),
    ];
    let mut diagnostics = Vec::new();
    let mut sprites = Vec::new();
    let mut budgets = Vec::new();

    for (target_index, target) in targets.iter().enumerate() {
        if target.get("isStage").and_then(Value::as_bool) == Some(true) {
            continue;
        }
        let x = target.get("x").map(numeric_literal).unwrap_or(0.0);
        let y = target.get("y").map(numeric_literal).unwrap_or(0.0);
        let sprite_index = runtime.add_sprite(x, y, palette[sprites.len() % palette.len()])?;
        let direction = target.get("direction").map(numeric_literal).unwrap_or(90.0);
        let turn = direction - 90.0;
        if turn != 0.0 {
            unsafe { cinder_runtime_turn_sprite(runtime.0, sprite_index, turn) };
        }
        let mut variables = HashMap::new();
        if let Some(project_variables) = target.get("variables").and_then(Value::as_object) {
            for variable in project_variables.values() {
                if let Some(values) = variable.as_array() {
                    if let Some(name) = values.first().and_then(Value::as_str) {
                        variables.insert(
                            name.to_owned(),
                            values.get(1).map(numeric_literal).unwrap_or(0.0),
                        );
                    }
                }
            }
        }
        sprites.push((
            target_index,
            SpriteState {
                index: sprite_index,
                x,
                y,
                direction,
            },
            variables,
            CubeState::default(),
        ));
        budgets.push(0usize);
    }

    for (sprite_index, (target_index, sprite, variables, cube)) in sprites.iter_mut().enumerate() {
        let Some(blocks) = targets[*target_index]
            .get("blocks")
            .and_then(Value::as_object)
        else {
            continue;
        };
        let mut script_ids = blocks
            .iter()
            .filter_map(|(id, block)| {
                (block.get("topLevel").and_then(Value::as_bool) == Some(true)
                    && block.get("opcode").and_then(Value::as_str) == Some("event_whenflagclicked"))
                .then_some(id.clone())
            })
            .collect::<Vec<_>>();
        script_ids.sort();
        for id in script_ids {
            run_chain(
                &id,
                blocks,
                &runtime,
                sprite,
                cube,
                variables,
                &mut diagnostics,
                &mut budgets[sprite_index],
                0,
            );
        }
    }

    Ok(PreviewFrame {
        pixels: runtime.render()?,
        diagnostics,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn executes_supported_motion_in_native_stage_renderer() {
        let project: Value =
            serde_json::from_str(include_str!("../../tests/fixtures/basic-project.json"))
                .expect("valid fixture");
        let frame = render_preview(&project).expect("native preview");
        assert_eq!(frame.pixels.len(), 480 * 360 * 4);
        assert!(frame
            .pixels
            .chunks_exact(4)
            .any(|pixel| pixel[0] == 255 && pixel[1] == 75 && pixel[2] == 75));
    }

    #[test]
    fn reports_unsupported_native_preview_blocks() {
        let project: Value = serde_json::from_str(
            r#"{"targets":[{"isStage":true,"blocks":{}},{"blocks":{
                "hat":{"opcode":"event_whenflagclicked","next":"unsupported","topLevel":true},
                "unsupported":{"opcode":"looks_changeeffectby","next":null}
            }}]}"#,
        )
        .expect("valid fixture");
        let frame = render_preview(&project).expect("native preview");
        assert!(frame
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.contains("looks_changeeffectby")));
    }

    #[test]
    fn renders_3d_extension_cube_in_native_preview() {
        let project: Value = serde_json::from_str(
            r#"{"targets":[{"isStage":true,"blocks":{}},{"blocks":{
                "hat":{"opcode":"event_whenflagclicked","next":"create","topLevel":true},
                "create":{"opcode":"cinder3d_create_cube","next":"position"},
                "position":{"opcode":"cinder3d_set_position","next":"rotate","inputs":{
                    "X":[1,[4,"0"]],"Y":[1,[4,"0"]],"Z":[1,[4,"0"]]
                }},
                "rotate":{"opcode":"cinder3d_rotate","next":null,"inputs":{
                    "X":[1,[4,"20"]],"Y":[1,[4,"35"]],"Z":[1,[4,"10"]]
                }}
            }}]}"#,
        )
        .expect("valid project");
        let frame = render_preview(&project).expect("native preview");
        assert!(frame
            .pixels
            .chunks_exact(4)
            .any(|pixel| pixel[0] == 40 && pixel[1] == 100 && pixel[2] == 245));
        assert!(frame.diagnostics.is_empty());
    }

    #[test]
    fn preview_reads_scratch_dx_input_for_change_x_block() {
        let project: Value = serde_json::from_str(
            r#"{"targets":[{"isStage":true,"blocks":{}},{"blocks":{
                "hat":{"opcode":"event_whenflagclicked","next":"move","topLevel":true},
                "move":{"opcode":"motion_changexby","next":null,"inputs":{"DX":[1,[4,"80"]]}}
            }}]}"#,
        )
        .expect("valid project");
        let frame = render_preview(&project).expect("native preview");
        let pixel = ((180 * 480 + 320) * 4) as usize;
        assert_eq!(&frame.pixels[pixel..pixel + 3], &[255, 75, 75]);
    }
}
