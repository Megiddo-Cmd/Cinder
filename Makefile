CC ?= cc
CXX ?= c++
CFLAGS ?= -std=c11 -O2 -Wall -Wextra -Werror -pedantic
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -Werror -pedantic
RUST_MANIFEST := compiler/Cargo.toml
BUILD_DIR := .build

.PHONY: all test compiler runtime-test smoke clean

all: compiler

compiler:
	cargo build --release --manifest-path $(RUST_MANIFEST)

runtime-test:
	mkdir -p $(BUILD_DIR)
	$(CC) $(CFLAGS) -Inative/runtime native/runtime/cinder_runtime.c native/runtime/runtime_test.c -lm -o $(BUILD_DIR)/runtime-test
	$(BUILD_DIR)/runtime-test

test: runtime-test compiler
	cargo test --manifest-path $(RUST_MANIFEST)
	node --test apps/desktop/*.test.cjs

smoke: compiler
	mkdir -p $(BUILD_DIR)
	compiler/target/release/cinder-preview tests/fixtures/basic-project.json $(BUILD_DIR)/frame.rgba
	test "$$(wc -c < $(BUILD_DIR)/frame.rgba)" -eq 691200
	compiler/target/release/cinder-compile pspdev tests/fixtures/basic-project.json $(BUILD_DIR)/project.c
	$(CC) $(CFLAGS) $(BUILD_DIR)/project.c -lm -o $(BUILD_DIR)/project-c
	$(BUILD_DIR)/project-c
	$(CXX) $(CXXFLAGS) -x c++ $(BUILD_DIR)/project.c -lm -o $(BUILD_DIR)/project-cpp
	$(BUILD_DIR)/project-cpp
	compiler/target/release/cinder-compile dotnet tests/fixtures/basic-project.json $(BUILD_DIR)/Program.cs
	dotnet new console --framework net11.0 --output $(BUILD_DIR)/dotnet --no-restore --force
	cp $(BUILD_DIR)/Program.cs $(BUILD_DIR)/dotnet/Program.cs
	dotnet run --project $(BUILD_DIR)/dotnet --no-launch-profile
	compiler/target/release/cinder-compile pspdev tests/fixtures/3d-project.json $(BUILD_DIR)/3d-project.c
	$(CC) $(CFLAGS) $(BUILD_DIR)/3d-project.c -lm -o $(BUILD_DIR)/3d-project-c
	cd $(BUILD_DIR) && ./3d-project-c
	test "$$(wc -c < $(BUILD_DIR)/cinder-stage.ppm)" -eq 518415
	$(CXX) $(CXXFLAGS) -x c++ $(BUILD_DIR)/3d-project.c -lm -o $(BUILD_DIR)/3d-project-cpp
	cd $(BUILD_DIR) && ./3d-project-cpp
	compiler/target/release/cinder-compile dotnet tests/fixtures/3d-project.json $(BUILD_DIR)/Program.cs
	cp $(BUILD_DIR)/Program.cs $(BUILD_DIR)/dotnet/Program.cs
	cd $(BUILD_DIR)/dotnet && dotnet run --no-launch-profile
	test "$$(wc -c < $(BUILD_DIR)/dotnet/cinder-stage.ppm)" -eq 518415

clean:
	rm -rf $(BUILD_DIR)
	cargo clean --manifest-path $(RUST_MANIFEST)
