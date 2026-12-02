#!/usr/bin/env node
import { parseArgs } from "node:util";
import { stat, chmod, mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, basename, join, resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "./server.mjs";

const target = "x86_64-unknown-linux-musl";
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: "string", short: "o" },
      target: { type: "string", default: target },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(
      "wp-rustc <file.rs|folder> [--target " +
        target +
        "|aarch64-apple-darwin] [-o executable]"
    );
    return;
  }
  if (positionals.length !== 1)
    throw new Error("Provide one source file or project folder. See --help.");
  if (![target, "aarch64-apple-darwin"].includes(values.target))
    throw new Error("Supported targets: " + target + ", aarch64-apple-darwin");
  const input = resolve(positionals[0]);
  const output = resolve(values.output || basename(input, ".rs"));
  if (input === output)
    throw new Error("Choose an output path different from the source file.");
  const directory = (await stat(input)).isDirectory();
  const { server, url } = await serve();
  let browser;
  let temporary;
  try {
    browser = await chromium.launch({
      executablePath: process.env.WP_RUST_BROWSER,
    });
    const page = await browser.newPage();
    await page.goto(url);
    const plugin = page.frameLocator("iframe");
    const editor = plugin.locator(".cm-content");
    await editor.waitFor({ timeout: 90000 });
    if (directory) {
      await plugin.locator("#rust-import").setInputFiles(input);
      await plugin
        .getByText("Imported a browser copy.", { exact: false })
        .waitFor();
    } else {
      await plugin.locator("#rust-files").setInputFiles(input);
      await plugin
        .getByText("Imported source files.", { exact: true })
        .waitFor();
    }
    await plugin.locator("#rust-target").selectOption(values.target);
    await plugin.getByRole("button", { name: "Build executable" }).click();
    await plugin
      .locator("#rust-status")
      .filter({ hasText: /Build (complete|failed)/ })
      .waitFor({ timeout: 330000 });
    const diagnostics = await plugin.locator("#rust-diagnostics").innerText();
    const download = plugin.locator("#rust-download");
    if (!(await download.isVisible()))
      throw new Error(diagnostics || "Compilation failed.");
    if (diagnostics) console.error(diagnostics);
    const pending = page.waitForEvent("download");
    await download.click();
    temporary = await mkdtemp(join(dirname(output), ".wp-rustc-"));
    const staged = join(temporary, "executable");
    await (await pending).saveAs(staged);
    await chmod(staged, 0o755);
    await rename(staged, output);
    console.log(output);
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
    await browser?.close();
    server.close();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
