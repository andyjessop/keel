/**
 * Keel's lint rules. Each rule reads an app's `src` folder and returns its
 * violations as `{ rule, file, line, message }`, with `file` relative to `src`.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/** @typedef {{ rule: string, file: string, line?: number, message: string }} Violation */

const SOURCE = /\.(ts|tsx)$/;
const TEST = /\.(store\.)?test\.(ts|tsx)$/;

/** @param {string} directory @returns {Promise<string[]>} */
async function walk(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

/** @param {string} source @param {number} index */
function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

/** @param {string} src */
async function sources(src) {
  const files = (await walk(src)).filter((file) => SOURCE.test(file));
  return Promise.all(
    files.map(async (file) => ({
      file,
      relative: path.relative(src, file),
      source: await readFile(file, "utf8"),
    })),
  );
}

/** @param {string} src @returns {Promise<string[]>} */
async function moduleNames(src) {
  try {
    const entries = await readdir(path.join(src, "modules"), {
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

/** Module files are kebab-case, never name their layer, and use either `redux.ts` or `redux/`. */
export async function moduleLayout(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const name of await moduleNames(src)) {
    const root = path.join(src, "modules", name);
    const files = await walk(root);
    const relative = files.map((file) => path.relative(root, file));
    for (const file of relative) {
      const base = path.basename(file);
      if (/-(redux|react)\.(ts|tsx)$/.test(base)) {
        violations.push({
          rule: "module-layout",
          file: path.join("modules", name, file),
          message: "Don't put the layer in a file name; use redux/ or react/.",
        });
      }
      if (!/^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+)*$/.test(base)) {
        violations.push({
          rule: "module-layout",
          file: path.join("modules", name, file),
          message: "Use a kebab-case file name.",
        });
      }
    }
    const rootRedux = relative.includes("redux.ts");
    const reduxDir = relative.some((file) =>
      file.startsWith(`redux${path.sep}`),
    );
    if (rootRedux && reduxDir) {
      violations.push({
        rule: "module-layout",
        file: path.join("modules", name),
        message:
          "Use either redux.ts (one slice) or redux/ (several slices), not both.",
      });
    }
    for (const file of relative) {
      if (
        !file.includes(path.sep) &&
        file.endsWith(".tsx") &&
        file !== "react.tsx" &&
        !TEST.test(file)
      ) {
        violations.push({
          rule: "module-layout",
          file: path.join("modules", name, file),
          message:
            "Only react.tsx may be a .tsx file at the module root; move it under react/.",
        });
      }
    }
  }
  return violations;
}

const EFFECTS =
  /\b(createAsyncThunk|createListenerMiddleware|startListening)\b/;

/** Thunks and listeners live in modules; root files only compose. */
export async function modularEffects(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { relative, source } of await sources(src)) {
    if (relative.startsWith(`modules${path.sep}`) || TEST.test(relative)) {
      continue;
    }
    const match = EFFECTS.exec(source);
    if (match) {
      violations.push({
        rule: "modular-effects",
        file: relative,
        line: lineOf(source, match.index),
        message: `${match[1]} belongs in the module that owns the state.`,
      });
    }
  }
  return violations;
}

const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

/** @param {string} relativeFile e.g. modules/a/redux.ts @returns {{ module: string | null, rest: string }} */
function ownerOf(relativeFile) {
  const parts = relativeFile.split(path.sep);
  return parts[0] === "modules" && parts.length > 2
    ? { module: parts[1] ?? null, rest: parts.slice(2).join("/") }
    : { module: null, rest: relativeFile };
}

/** @param {Map<string, Set<string>>} edges */
function cycles(edges) {
  /** @type {string[][]} */
  const found = [];
  const seen = new Set();
  /** @param {string} node @param {string[]} stack */
  const visit = (node, stack) => {
    const at = stack.indexOf(node);
    if (at !== -1) {
      const cycle = stack.slice(at);
      const key = [...cycle].sort().join(",");
      if (!seen.has(key)) {
        seen.add(key);
        found.push([...cycle, node]);
      }
      return;
    }
    for (const next of edges.get(node) ?? []) {
      visit(next, [...stack, node]);
    }
  };
  for (const node of edges.keys()) {
    visit(node, []);
  }
  return found;
}

/**
 * Other modules import a module only through its `public.ts`, imports
 * between modules never form a cycle, and shared presentation never imports
 * a module. Root files may import module files, because composing is their job.
 */
export async function moduleBoundaries(src) {
  /** @type {Violation[]} */
  const violations = [];
  /** @type {Map<string, Set<string>>} */
  const edges = new Map();
  for (const { file, relative, source } of await sources(src)) {
    const from = ownerOf(relative);
    const shared = relative.startsWith(`shared${path.sep}`);
    if (from.module === null && !shared) {
      continue;
    }
    for (const match of source.matchAll(IMPORT)) {
      const specifier = match[1] ?? match[2] ?? match[3] ?? "";
      if (!specifier.startsWith(".")) {
        continue;
      }
      const target = ownerOf(
        path.relative(src, path.resolve(path.dirname(file), specifier)),
      );
      if (target.module === null || target.module === from.module) {
        continue;
      }
      const line = lineOf(source, match.index ?? 0);
      if (shared) {
        violations.push({
          rule: "module-boundaries",
          file: relative,
          line,
          message: `Shared presentation must not import the ${target.module} module.`,
        });
        continue;
      }
      if (target.rest !== "public.ts") {
        violations.push({
          rule: "module-boundaries",
          file: relative,
          line,
          message: `Import the ${target.module} module through modules/${target.module}/public.ts, not ${target.rest}.`,
        });
      }
      const set = edges.get(from.module ?? "") ?? new Set();
      set.add(target.module);
      edges.set(from.module ?? "", set);
    }
  }
  for (const cycle of cycles(edges)) {
    violations.push({
      rule: "module-boundaries",
      file: path.join("modules", cycle[0] ?? ""),
      message: `Modules import each other in a cycle: ${cycle.join(" → ")}.`,
    });
  }
  return violations;
}

const INLINE_CUSTOM_PROPERTY =
  /style=\{\{[\s\S]*?["']?--[A-Za-z0-9_-]+["']?\s*:/g;

/** Design values are never set through React's `style`. */
export async function noInlineThemeStyle(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { relative, source } of await sources(src)) {
    for (const match of source.matchAll(INLINE_CUSTOM_PROPERTY)) {
      violations.push({
        rule: "no-inline-theme-style",
        file: relative,
        line: lineOf(source, match.index ?? 0),
        message:
          "Set custom properties on a class in @layer app, not through style.",
      });
    }
  }
  return violations;
}

const INTERNAL_LABEL =
  /(?:LIVE_[A-Z0-9_]+|REQUEST_FAILED|(?<![a-z])unauthenticated(?![a-z]))/;
const STRING = /(["'`])(?:\\.|(?!\1)[\s\S])*\1/g;

/** UI strings never contain internal error labels. */
export async function noInternalUiLabels(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { relative, source } of await sources(src)) {
    if (!relative.endsWith(".tsx") || TEST.test(relative)) {
      continue;
    }
    for (const match of source.matchAll(STRING)) {
      if (INTERNAL_LABEL.test(match[0])) {
        violations.push({
          rule: "no-internal-ui-labels",
          file: relative,
          line: lineOf(source, match.index ?? 0),
          message:
            "Internal label in UI copy; map the error through appFailure or userFacingDetail.",
        });
      }
    }
  }
  return violations;
}

const LOCATION_NAVIGATION =
  /\blocation\.(?:assign|replace)\s*\(|\blocation(?:\.href)?\s*=(?!=)/g;

/** Navigation goes through the router, never `window.location`: in-app routes with navigate or replace, and full document loads with leave. */
export async function noLocationNavigation(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { relative, source } of await sources(src)) {
    if (TEST.test(relative)) {
      continue;
    }
    for (const match of source.matchAll(LOCATION_NAVIGATION)) {
      violations.push({
        rule: "no-location-navigation",
        file: relative,
        line: lineOf(source, match.index ?? 0),
        message:
          "Navigate with router.navigate or router.replace, and leave the app with router.leave, not window.location.",
      });
    }
  }
  return violations;
}

export const rules = {
  "module-layout": moduleLayout,
  "modular-effects": modularEffects,
  "module-boundaries": moduleBoundaries,
  "no-inline-theme-style": noInlineThemeStyle,
  "no-internal-ui-labels": noInternalUiLabels,
  "no-location-navigation": noLocationNavigation,
};

/** Runs every rule over `src`. */
export async function lint(src) {
  const results = await Promise.all(
    Object.values(rules).map((rule) => rule(src)),
  );
  return results.flat();
}
