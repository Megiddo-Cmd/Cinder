fn main() {
    let runtime_dir = "../native/runtime";
    cc::Build::new()
        .file(format!("{runtime_dir}/cinder_runtime.c"))
        .include(runtime_dir)
        .flag_if_supported("-std=c11")
        .warnings(true)
        .compile("cinder_runtime");
    println!("cargo:rerun-if-changed={runtime_dir}/cinder_runtime.c");
    println!("cargo:rerun-if-changed={runtime_dir}/cinder_runtime.h");
    if cfg!(target_family = "unix") {
        println!("cargo:rustc-link-lib=m");
    }
}
