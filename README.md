# WordPress Rust IDE

A Rust IDE inside WordPress, made for fun. Open a Rust project under **Tools → Rust IDE**, edit its source, and build a native executable for Linux or Apple Silicon.

[Run Rust in WordPress Playground](https://playground.wordpress.net/?blueprint-url=https://raw.githubusercontent.com/andrea-sdl/wp-rust-ide/main/blueprint.json) · [Download the complete local kit](https://github.com/andrea-sdl/wp-rust-ide/releases/download/v0.4.0/rust-ide-kit.zip) · [Installable plugin ZIP](https://github.com/andrea-sdl/wp-rust-ide/releases/download/v0.4.0/wp-rust-ide.zip)

Open the Playground link in desktop Chrome or Edge and click **Run**. The first build downloads the compiler and the selected target library. The compiler runs inside your browser. **Test** runs unit tests and **Build executable** produces a native download.

## Start the complete local kit

Run `node server.mjs` from this directory and open the printed localhost address in desktop Chromium. The launcher boots WordPress 7.1.5 and opens **Tools → Rust IDE**. Use Node 24 or newer. The browser UI needs no npm install. Use the same hostname and port each time to recover browser-saved projects.

## Edit, run and build

- **Open local folder** or drop a project folder onto the IDE. Chromium asks for directory access. The IDE reads Rust source and Cargo manifests and skips hidden directories, target and node_modules. **Save to folder** writes changed source files after browser permission and checks for external edits first.
- **Open files** imports standalone Rust files into a browser project. Browsers without directory-handle support can import a directory as a copy. Use **Export project ZIP** to take the editable source with you.
- Use the **Project** selector to switch saved projects and **Add file** beside Files to create a module. For example, add src/math.rs and declare mod math in src/main.rs. CodeMirror provides Rust syntax highlighting, line numbers, code folding, undo and search. Compiler diagnostics link to the file, line and column.
- **Run** and **Test** compile for wasm32-wasip1 and display the output inside WordPress. Tests cover unit tests in the root package’s binary and library. **Stop** interrupts a running build or program.
- **Build executable** targets Linux x86-64 (musl) or experimental macOS on Apple Silicon. For macOS, choose **Download macOS ZIP**, extract the archive, and run the enclosed command-line program from Terminal. The ZIP preserves execute permission. **Copy run commands** copies Terminal commands for that build’s executable filename, for use from the download or extracted folder. **Download executable** saves the native binary. On the target system, use chmod +x on the downloaded file before running it.

## Server folders

Choose **Server folders** to open an existing project or save the current editor project to a named folder. Opened projects keep a browser draft. Use **Save to server folder** to write it back. A save stops if another editor changed the server copy. Reopening creates a fresh browser draft so you can keep both versions.

On hosted WordPress, create a private directory outside the web root, writable by the WordPress process. Set its absolute path in wp-config.php before WordPress loads, for example:

```php
define( 'WP_RUST_PROJECTS_DIR', '/srv/private/rust-projects' );
```

Each immediate subdirectory is a project. The administrator chooses folders inside this root; multisite requires a network administrator. This feature uses the direct WordPress filesystem transport. Keep the directory writable only by trusted project authors. The IDE reads Rust source and Cargo manifests and leaves other files alone.

In the bundled Playground, the WordPress server itself runs in the browser. Its project folders persist in IndexedDB for the same browser profile and localhost origin. Use **Open local folder** to work on files on your computer.

## Cargo project support

The IDE reads Cargo.toml and compiles the crate graph with rustc. It supports a single application package, src/main.rs, an optional src/lib.rs, an explicit single [[bin]] target, and local path dependencies inside the selected folder. It accepts editions 2015, 2018 and 2021. Standalone files default to 2021.

This is a subset of Cargo. Registry and git dependencies, workspaces, build scripts, procedural macros, feature resolution and integration tests under tests/ require desktop Cargo. The browser project contains Rust files and Cargo manifests. The web runner supplies no interactive stdin. The experimental macOS linker includes libSystem link definitions; applications requiring Apple frameworks or other native libraries need additional SDK support. macOS output is linked for ARM64 and is ad-hoc signed.

## CLI

Install dependencies once in this directory:

```sh
npm ci --omit=dev
npx playwright install chromium
```

Compile either a file or a folder:

```sh
node wp-rustc.mjs hello.rs -o hello
node wp-rustc.mjs ./my-app --target aarch64-apple-darwin -o hello-mac
```

The default target is x86_64-unknown-linux-musl. The CLI uses the IDE’s import, build and download flow in headless Chromium and sets execute permission on the output. WP_RUST_BROWSER can point to an existing Chromium executable.

## Implementation

WordPress, PHP, rustc and the linker run inside the browser. Node serves the bundled assets on loopback. The launcher supplies the cross-origin isolation headers required by the threaded compiler. On the public Playground, the plugin requests frame-level isolation using Document Isolation Policy. For a separate installation, host the plugin on a cross-origin isolated WordPress admin page with the worker scripts served from the same origin.

The plugin is in plugin/, editable application code is in src/, and the included JS bundles can be rebuilt with npm ci and npm run build on Node 24.18+ and npm 11.16+. See THIRD-PARTY.md for the toolchain sources.

## Source and license

The source checkout includes the editor and workers. For a full local development checkout, extract the runtime files from the release kit: copy its `assets/` and `plugin/runtime/` directories into the matching locations here. Run `npm ci` and `npm run build` to build the JavaScript bundles. The Playground ZIP contains the plugin UI and worker scripts.

Original project code is licensed under the [MIT License](LICENSE). Bundled dependencies retain their respective licenses. See [third-party notices](THIRD-PARTY.md).
