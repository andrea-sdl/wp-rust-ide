import playgroundAssets from "./playground-assets.json";
import { compilationPlan, sourcePath } from "./project.js";
import {
  Directory,
  PreopenDirectory,
  File,
  ConsoleStdout,
  Fd,
  WASI,
} from "@bjorn3/browser_wasi_shim";
import { WASIFarm } from "@oligami/browser_wasi_shim-threads";

const linux = "x86_64-unknown-linux-musl";
const mac = "aarch64-apple-darwin";
async function asset(name) {
  const publicBuild = new URL(location.href).searchParams.has("playground-assets");
  if (publicBuild && Object.hasOwn(playgroundAssets, name)) {
    const base = "https://raw.githubusercontent.com/andrea-sdl/wp-rust-ide/main/playground/toolchain/v0.2.0/";
    const response = await fetch(base + name + ".gz", {
      credentials: "omit",
      cache: "force-cache",
      integrity: playgroundAssets[name],
    });
    if (!response.ok) throw Error("Could not download " + name + " (" + response.status + ")");
    return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }
  const response = await fetch(new URL(name, location.href));
  if (!response.ok)
    throw new Error("Could not load " + name + " (" + response.status + ")");
  return response.arrayBuffer();
}
function libraries(buffer) {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();
  const libs = new Directory([]);
  const text = (start, length) =>
    decoder.decode(bytes.subarray(start, start + length)).split("\0")[0];
  for (let offset = 0; offset + 512 <= bytes.length && bytes[offset]; ) {
    const name = text(offset, 100);
    const size = parseInt(text(offset + 124, 12), 8);
    const parts = name.split("/").filter(Boolean);
    let dir = libs;
    for (const part of parts.slice(0, -1)) {
      if (!dir.contents.has(part)) dir.contents.set(part, new Directory([]));
      dir = dir.contents.get(part);
    }
    const leaf = parts.at(-1);
    if (bytes[offset + 156] === 53) dir.contents.set(leaf, new Directory([]));
    else
      dir.contents.set(
        leaf,
        new File(bytes.subarray(offset + 512, offset + 512 + size))
      );
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return libs;
}
async function runRustc(farm, compiler, args, env) {
  const runner = new Worker(new URL("rustc.js", location.href));
  try {
    return await new Promise((resolve, reject) => {
      runner.onerror = (event) => reject(new Error(event.message));
      runner.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data.code);
      runner.postMessage({ farm: farm.get_ref(), compiler, args, env });
    });
  } finally {
    runner.terminate();
  }
}
const wasiTarget = "wasm32-wasip1";
function projectTree(files) {
  const root = new Directory([]);
  for (const [path, content] of Object.entries(files)) {
    if (!sourcePath(path)) throw Error("Invalid project path: " + path);
    const parts = path.split("/");
    let folder = root;
    for (const part of parts.slice(0, -1)) {
      if (!folder.contents.has(part))
        folder.contents.set(part, new Directory([]));
      folder = folder.contents.get(part);
    }
    folder.contents.set(
      parts.at(-1),
      new File(new TextEncoder().encode(content))
    );
  }
  return root;
}
async function linkMac(command, root, output) {
  // rustc's WASI host cannot spawn a Darwin linker. Replay its quoted argv
  // in LLVM's WASI host, with the same virtual files and retained object files.
  const quoted = command
    .slice(command.indexOf('"ld64.lld"'))
    .match(/"(?:[^"\\]|\\.)*"/g);
  const args = quoted.map((arg) => JSON.parse(arg));
  if (args[1] !== "-flavor" || args[2] !== "darwin")
    throw Error("Unexpected Mach-O linker command.");
  const runtime = new WASI(
    ["llvm", "ld64.lld", ...args.slice(3)],
    [],
    [new Fd(), output, output, root]
  );
  const module = await WebAssembly.instantiate(await asset("llvm_opt.wasm"), {
    wasi_snapshot_preview1: runtime.wasiImport,
  });
  return runtime.start(module.instance);
}
function nativeFormat(bytes, target) {
  if (!bytes || bytes.byteLength < 64) return false;
  const header = new DataView(bytes.buffer, bytes.byteOffset);
  if (target === mac)
    return (
      header.getUint32(0, true) === 0xfeedfacf &&
      header.getUint32(4, true) === 0x0100000c &&
      header.getUint32(12, true) === 2
    );
  return (
    header.getUint32(0) === 0x7f454c46 &&
    bytes[4] === 2 &&
    bytes[5] === 1 &&
    header.getUint16(18, true) === 62
  );
}
function rustcArgs(job, target) {
  const args = [
    "rustc",
    "/project/" + job.path,
    "--crate-name",
    job.name,
    "--edition=" + job.edition,
    "--sysroot",
    "/sysroot",
    "--target",
    target,
    "-Ccodegen-units=1",
    "-Ldependency=/tmp",
    "-o",
    job.output,
  ];
  for (const [name, path] of job.dependencies)
    args.push("--extern", name + "=" + path);
  if (job.library) return [...args, "--crate-type=rlib"];
  if (job.test) args.push("--test");
  if (target === mac)
    return [
      ...args,
      "-Csave-temps",
      "--print=link-args",
      "-Clinker=ld64.lld",
      "-Clinker-flavor=ld64.lld",
      "-Clink-arg=-L/sdk/usr/lib",
    ];
  if (target === linux) return [...args, "-Clinker=lld"];
  return [...args, "-Clinker=wasm-ld", "-Clinker-flavor=wasm-ld"];
}
async function runProgram(bytes, testing) {
  const decoder = new TextDecoder();
  let text = "";
  const output = new ConsoleStdout((chunk) => {
    if (text.length < 1048576) text += decoder.decode(chunk, { stream: true });
  });
  const runtime = new WASI(
    testing ? ["program", "--test-threads=1"] : ["program"],
    [],
    [new Fd(), output, output]
  );
  const module = await WebAssembly.instantiate(bytes, {
    wasi_snapshot_preview1: runtime.wasiImport,
  });
  const code = runtime.start(module.instance);
  text += decoder.decode();
  if (text.length >= 1048576)
    text = text.slice(0, 1048576) + "\n[Output truncated]";
  if (code) throw Error(text + "\nExit code " + code);
  return text;
}
async function build({ files, target, mode }) {
  if (![linux, mac, wasiTarget].includes(target))
    throw Error("Unsupported target.");
  const jobs = compilationPlan(files, mode === "test");
  const [compiler, archive] = await Promise.all([
    asset("rustc_opt.wasm").then(WebAssembly.compile),
    asset(target + ".tar"),
  ]);
  const tmp = new Directory([]);
  const dir = (name, entry) => new Directory([[name, entry]]);
  const sysroot = dir(
    "lib",
    dir("rustlib", dir(target, dir("lib", libraries(archive))))
  );
  const root = new PreopenDirectory(
    "/",
    new Map([
      ["sysroot", sysroot],
      ["tmp", tmp],
      ["project", projectTree(files)],
    ])
  );
  if (target === mac) {
    const stub = new File(new Uint8Array(await asset("libSystem.tbd")));
    const lib = new Directory([
      ["libSystem.tbd", stub],
      ["libc.tbd", stub],
      ["libm.tbd", stub],
    ]);
    root.dir.contents.set("sdk", dir("usr", dir("lib", lib)));
  }
  const warnings = [];
  for (const job of jobs) {
    const logs = [];
    const output = ConsoleStdout.lineBuffered((line) => logs.push(line));
    const farm = new WASIFarm(new Fd(), output, output, [root], {
      allocator_size: 128 * 1024 * 1024,
    });
    postMessage({ status: "Compiling " + job.name + "…" });
    const args = rustcArgs(job, target);
    let code, runtimeError;
    try {
      code = await runRustc(
        farm,
        compiler,
        args,
        target === mac ? ["SDKROOT=/sdk", "MACOSX_DEPLOYMENT_TARGET=11.0"] : []
      );
    } catch (error) {
      runtimeError = error;
    }
    if (
      target === mac &&
      logs.some((line) => line.includes("could not exec the linker `ld64.lld`"))
    ) {
      const command = logs.find((line) =>
        line.includes('"ld64.lld" "-flavor"')
      );
      if (command) {
        const firstError = logs.findIndex((line) =>
          line.startsWith("error: could not exec")
        );
        logs.splice(firstError);
        code = await linkMac(command, root, output);
        runtimeError = null;
      }
    }
    const message = logs
      .filter(
        (line) =>
          !line.includes('"ld64.lld" "-flavor"') &&
          !line.startsWith("Linking using ")
      )
      .join("\n");
    if (code !== 0 || runtimeError)
      throw Error(message || runtimeError?.message || "rustc failed");
    if (job.library && !tmp.contents.has(job.output.slice(5)))
      throw Error("Missing compiled library " + job.name);
    if (message) warnings.push(message);
  }
  const bytes = tmp.contents.get("program")?.data;
  if (target === wasiTarget) {
    const runs = [];
    for (const job of jobs.filter((job) => !job.library))
      runs.push(
        await runProgram(tmp.contents.get(job.output.slice(5)).data, job.test)
      );
    return { stdout: runs.join("\n"), warnings: warnings.join("\n") };
  }
  if (!nativeFormat(bytes, target))
    throw Error("Compiler did not produce an executable for " + target);
  return { bytes, warnings: warnings.join("\n") };
}
self.onmessage = async ({ data }) => {
  try {
    const result = await build(data);
    postMessage(result, result.bytes ? [result.bytes.buffer] : []);
  } catch (error) {
    postMessage({ error: error.message });
  }
};
