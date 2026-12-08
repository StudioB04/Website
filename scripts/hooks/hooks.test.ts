// @vitest-environment node
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const hook = fileURLToPath(new URL("./pre-commit", import.meta.url));
const { scripts } = JSON.parse(readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8")) as { scripts: Record<string, string> };

const folders: string[] = [];

/** Runs the hook with a fake `npm` first in the PATH: it records its arguments, then exits with `status`. */
function runHook(status: number) {
  const folder = mkdtempSync(join(tmpdir(), "pre-commit-"));
  const npm = join(folder, "npm");
  folders.push(folder);
  writeFileSync(npm, `#!/bin/sh\necho "$@" > "${folder}/arguments"\nexit ${status}\n`);
  chmodSync(npm, 0o755);

  const result = spawnSync(hook, { env: { ...process.env, PATH: `${folder}:${process.env.PATH}` }, encoding: "utf8" });

  return { status: result.status, npmArguments: readFileSync(join(folder, "arguments"), "utf8").trim() };
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("pre-commit hook", () => {
  it("is executable, or git would ignore it", () => {
    expect(statSync(hook).mode & 0o111).not.toBe(0);
  });

  it("runs npm test and lets the commit go on when the tests pass", () => {
    expect(runHook(0)).toEqual({ status: 0, npmArguments: "test" });
  });

  it("stops the commit when the tests fail", () => {
    expect(runHook(1)).toEqual({ status: 1, npmArguments: "test" });
  });

  it("is plugged into git by npm install", () => {
    expect(scripts.prepare).toContain("git config core.hooksPath scripts/hooks");
  });
});
