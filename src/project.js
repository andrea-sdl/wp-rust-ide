import { parse } from "smol-toml";

export const starter = {
  "Cargo.toml":
    '[package]\nname = "hello-rust"\nversion = "0.1.0"\nedition = "2021"\n',
  "src/main.rs":
    'mod greeting;\n\nfn main() {\n    let message = greeting::hello("WordPress");\n    println!("{message}");\n}\n',
  "src/greeting.rs":
    'pub fn hello(name: &str) -> String {\n    format!("Hello from {name}")\n}\n\n#[cfg(test)]\nmod tests {\n    use super::*;\n\n    #[test]\n    fn greets_by_name() {\n        assert_eq!(hello("Rust"), "Hello from Rust");\n    }\n}\n',
};
export function validPath(path) {
  return (
    typeof path === "string" &&
    path.length <= 240 &&
    path
      .split("/")
      .every((part) => /^[\w.-]+$/.test(part) && !part.startsWith("."))
  );
}
export function sourcePath(path) {
  return (
    validPath(path) &&
    (path.endsWith(".rs") || path.split("/").at(-1) === "Cargo.toml")
  );
}
function resolvePath(base, path) {
  if (typeof path !== "string" || path.startsWith("/"))
    throw Error("Expected a relative project path.");
  const result = base.split("/").filter(Boolean);
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!result.length) throw Error("Dependency is outside the open folder.");
      result.pop();
    } else result.push(part);
  }
  return result.join("/");
}
function crateName(name) {
  if (typeof name !== "string" || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name))
    throw Error("Invalid crate name: " + name);
  return name.replaceAll("-", "_");
}
export function compilationPlan(files, testing) {
  const jobs = [],
    libs = new Map(),
    visiting = new Set();
  function visit(base, library) {
    const manifestPath = resolvePath(base, "Cargo.toml");
    const manifest = files[manifestPath] ? parse(files[manifestPath]) : {};
    const pkg = manifest.package || {};
    const name = crateName(pkg.name || "main");
    const edition = pkg.edition || (files[manifestPath] ? "2015" : "2021");
    if (!["2015", "2018", "2021"].includes(edition))
      throw Error("Supported Rust editions: 2015, 2018 and 2021.");
    if (library && libs.has(base)) return libs.get(base);
    if (visiting.has(base))
      throw Error("Cyclic path dependency in " + manifestPath);
    if (!pkg.name && files[manifestPath])
      throw Error(
        "Open the folder containing an application [package] manifest."
      );
    if (
      manifest.workspace ||
      manifest.features ||
      manifest.target ||
      manifest["build-dependencies"] ||
      pkg.build ||
      files[resolvePath(base, "build.rs")]
    )
      throw Error(
        "Workspaces, feature resolution, target-specific dependencies and build scripts require desktop Cargo."
      );
    visiting.add(base);
    const dependencies = [];
    const deps = {
      ...manifest.dependencies,
      ...(testing && !library ? manifest["dev-dependencies"] : {}),
    };
    for (const [alias, spec] of Object.entries(deps)) {
      if (
        !spec?.path ||
        spec.features ||
        spec.optional ||
        spec["default-features"] === false
      )
        throw Error(
          "Dependency " +
            alias +
            " requires Cargo resolution. Use a local path without features."
        );
      const dir = resolvePath(base, spec.path);
      if (!files[resolvePath(dir, "Cargo.toml")])
        throw Error(
          "Missing local dependency manifest: " + dir + "/Cargo.toml"
        );
      dependencies.push([crateName(alias), visit(dir, true).output]);
    }
    visiting.delete(base);
    const libPath = resolvePath(base, manifest.lib?.path || "src/lib.rs");
    if (library || Object.hasOwn(files, libPath)) {
      if (!Object.hasOwn(files, libPath)) throw Error("Missing " + libPath);
      if (manifest.lib?.["proc-macro"])
        throw Error("Procedural macros require desktop Cargo.");
      const libName = crateName(manifest.lib?.name || name);
      const job = {
        name: libName,
        edition,
        path: libPath,
        dependencies: [...dependencies],
        library: true,
        output: "/tmp/lib" + libName + ".rlib",
      };
      if (jobs.some((j) => j.output === job.output))
        throw Error("Local crates must have unique library names.");
      jobs.push(job);
      libs.set(base, job);
      if (library) return job;
      if (testing)
        jobs.push({
          ...job,
          library: false,
          test: true,
          output: "/tmp/library-tests",
        });
      dependencies.push([libName, job.output]);
    }
    if (manifest.bin?.length > 1)
      throw Error("Choose a project with one binary target.");
    const candidates = Object.keys(files).filter((p) => p.endsWith(".rs"));
    const defaultEntry = Object.hasOwn(files, "src/main.rs")
      ? "src/main.rs"
      : !files[manifestPath] && candidates.length === 1
      ? candidates[0]
      : "main.rs";
    const path = resolvePath(base, manifest.bin?.[0]?.path || defaultEntry);
    if (testing && !Object.hasOwn(files, path) && Object.hasOwn(files, libPath))
      return;
    if (!Object.hasOwn(files, path))
      throw Error("Missing binary entry point: " + path);
    jobs.push({
      name: crateName(manifest.bin?.[0]?.name || name),
      edition,
      path,
      dependencies,
      test: testing,
      output: "/tmp/program",
    });
  }
  visit("", false);
  return jobs;
}
