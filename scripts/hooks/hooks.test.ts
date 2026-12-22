// @vitest-environment node
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const hook = fileURLToPath(new URL("./pre-commit", import.meta.url));
const { scripts } = JSON.parse(readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8")) as { scripts: Record<string, string> };

const folders: string[] = [];

const CLEAN_LOCKFILE = JSON.stringify({ lockfileVersion: 3, packages: { "node_modules/react": { resolved: "https://registry.npmjs.org/react/-/react-19.0.0.tgz" } } }, null, 2);
const PRIVATE_LOCKFILE = JSON.stringify(
  { lockfileVersion: 3, packages: { "node_modules/@faker-js/faker": { resolved: "https://adeo.jfrog.io/artifactory/api/npm/npm-remote-npmjs/@faker-js/faker/-/faker-10.6.0.tgz" } } },
  null,
  2,
);

/** The environment of the tests without the `GIT_*` variables git sets for a hook: they would point the commands of the throwaway repository at the real one. */
function environment(extra: Record<string, string> = {}) {
  return { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))), ...extra };
}

/** Runs the hook in a throwaway repository whose staged lockfile is `lockfile` (none when `null`), with a fake `npm` first in the PATH: it records its arguments, then exits with `status`. */
function runHook(status: number, lockfile: string | null = CLEAN_LOCKFILE) {
  const folder = mkdtempSync(join(tmpdir(), "pre-commit-"));
  const repository = join(folder, "repository");
  const npm = join(folder, "npm");
  const recorded = join(folder, "arguments");
  folders.push(folder);
  mkdirSync(repository);
  spawnSync("git", ["init", "--quiet"], { cwd: repository, env: environment() });
  if (lockfile !== null) {
    writeFileSync(join(repository, "package-lock.json"), lockfile);
    spawnSync("git", ["add", "package-lock.json"], { cwd: repository, env: environment() });
  }
  writeFileSync(npm, `#!/bin/sh\necho "$@" > "${recorded}"\nexit ${status}\n`);
  chmodSync(npm, 0o755);

  const result = spawnSync(hook, { cwd: repository, env: environment({ PATH: `${folder}:${process.env.PATH}` }), encoding: "utf8" });

  return { status: result.status, npmArguments: existsSync(recorded) ? readFileSync(recorded, "utf8").trim() : null, stderr: result.stderr };
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("pre-commit hook", () => {
  it("is executable, or git would ignore it", () => {
    expect(statSync(hook).mode & 0o111).not.toBe(0);
  });

  it("runs npm test and lets the commit go on when the tests pass", () => {
    expect(runHook(0)).toMatchObject({ status: 0, npmArguments: "test" });
  });

  it("stops the commit when the tests fail", () => {
    expect(runHook(1)).toMatchObject({ status: 1, npmArguments: "test" });
  });

  it("runs npm test when there is no lockfile", () => {
    expect(runHook(0, null)).toMatchObject({ status: 0, npmArguments: "test" });
  });

  it("stops the commit without running the tests when the lockfile points to a registry other than registry.npmjs.org", () => {
    const { status, npmArguments, stderr } = runHook(0, PRIVATE_LOCKFILE);

    expect(status).toBe(1);
    expect(npmArguments).toBeNull();
    expect(stderr).toContain("package-lock.json");
  });

  it("is plugged into git by npm install", () => {
    expect(scripts.prepare).toContain("git config core.hooksPath scripts/hooks");
  });
});
