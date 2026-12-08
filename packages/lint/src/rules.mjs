/**
 * Keel's lint rules. Each rule reads an app's `src` folder and returns its
 * violations as `{ rule, file, line, message }`, with `file` relative to `src`.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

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

const TEXT_ATTRIBUTES = new Set([
  "title",
  "description",
  "label",
  "aria-label",
  "placeholder",
  "alt",
]);
const LETTER = /\p{L}/u;
const ENTITY = /&#?[a-z0-9]+;/gi;

/**
 * The literal text an expression can evaluate to. It looks through brackets,
 * casts, both arms of a choice and string joining, but not into calls or
 * property lookups, which is where `copy` is read.
 * @param {ts.Expression} node
 * @returns {{ node: ts.Node, text: string }[]}
 */
function literalsOf(node) {
  if (ts.isStringLiteralLike(node)) {
    return [{ node, text: node.text }];
  }
  if (ts.isTemplateExpression(node)) {
    const text = [
      node.head.text,
      ...node.templateSpans.map((span) => span.literal.text),
    ].join(" ");
    return [
      { node, text },
      ...node.templateSpans.flatMap((span) => literalsOf(span.expression)),
    ];
  }
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return literalsOf(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return [...literalsOf(node.whenTrue), ...literalsOf(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken) {
      return literalsOf(node.right);
    }
    if (
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken ||
      operator === ts.SyntaxKind.PlusToken
    ) {
      return [...literalsOf(node.left), ...literalsOf(node.right)];
    }
  }
  return [];
}

/**
 * The words a person reads in the web client live in `src/copy.ts` (K-28). In
 * components, JSX text, literal children and literal text attributes are
 * refused, and so is a literal route title in `router.ts`. Text that reaches
 * the screen another way, such as a Redux message, is left to review.
 */
export async function copyInOneFile(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { relative, source } of await sources(src)) {
    const router = relative === "router.ts";
    if (TEST.test(relative) || !(router || relative.endsWith(".tsx"))) {
      continue;
    }
    const file = ts.createSourceFile(
      relative,
      source,
      ts.ScriptTarget.Latest,
      true,
      router ? ts.ScriptKind.TS : ts.ScriptKind.TSX,
    );
    /** @param {number} position @param {string} text */
    const report = (position, text) => {
      if (LETTER.test(text)) {
        violations.push({
          rule: "copy-in-one-file",
          file: relative,
          line: file.getLineAndCharacterOfPosition(position).line + 1,
          message: `Put the words ${JSON.stringify(text.trim().replace(/\s+/g, " "))} in src/copy.ts and read them as copy.<area>.<key>.`,
        });
      }
    };
    /** @param {ts.Expression | undefined} expression */
    const check = (expression) => {
      for (const literal of expression ? literalsOf(expression) : []) {
        report(literal.node.getStart(), literal.text);
      }
    };
    /** @param {ts.Node} node */
    const visit = (node) => {
      if (router) {
        if (
          ts.isPropertyAssignment(node) &&
          (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
          node.name.text === "title"
        ) {
          check(node.initializer);
        }
      } else if (ts.isJsxText(node)) {
        // The node starts at the line break before the words.
        report(
          node.pos + Math.max(0, node.text.search(/\S/)),
          node.text.replace(ENTITY, ""),
        );
      } else if (
        ts.isJsxExpression(node) &&
        (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
      ) {
        check(node.expression);
      } else if (
        ts.isJsxAttribute(node) &&
        TEXT_ATTRIBUTES.has(node.name.getText()) &&
        node.initializer
      ) {
        if (ts.isStringLiteral(node.initializer)) {
          check(node.initializer);
        } else if (ts.isJsxExpression(node.initializer)) {
          check(node.initializer.expression);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return violations;
}

/** @param {string} specifier @param {readonly string[]} roots */
function isPackage(specifier, roots) {
  return roots.some(
    (root) => specifier === root || specifier.startsWith(`${root}/`),
  );
}

/** @param {string} specifier @param {readonly string[]} prefixes */
function hasPrefix(specifier, prefixes) {
  return prefixes.some((prefix) => specifier.startsWith(prefix));
}

const REACT_AND_REDUX = [
  "react",
  "react-dom",
  "react-redux",
  "redux",
  "@reduxjs/toolkit",
];
const WORKER_ONLY_PACKAGES = ["hono", "drizzle-orm", "drizzle-kit", "wrangler"];
const WORKER_ONLY_PREFIXES = ["@hono/", "@cloudflare/", "cloudflare:"];
const STATE_MACHINE_PACKAGES = ["xstate"];

/**
 * Every import in `src` as `{ specifier, line, file, relative }`, resolved
 * once so rules can reason about where an import points.
 * @param {string} src
 */
async function importsIn(src) {
  const found = [];
  for (const { file, relative, source } of await sources(src)) {
    for (const match of source.matchAll(IMPORT)) {
      found.push({
        specifier: match[1] ?? match[2] ?? match[3] ?? "",
        line: lineOf(source, match.index ?? 0),
        file,
        relative,
      });
    }
  }
  return found;
}

/**
 * Does `specifier`, imported from `file`, reach the `apps/<name>` workspace?
 * It does when it is that workspace's package (`@scope/<name>`) or a relative
 * path that climbs out of `src` into a sibling folder called `<name>`.
 * @param {string} src @param {string} file @param {string} specifier @param {string} name
 */
function reachesWorkspace(src, file, specifier, name) {
  if (specifier.startsWith(".")) {
    const target = path
      .relative(src, path.resolve(path.dirname(file), specifier))
      .split(path.sep)
      .join("/");
    return (
      new RegExp(`^(\\.\\./)+${name}(/|$)`).test(target) ||
      target.includes(`apps/${name}/`)
    );
  }
  return new RegExp(`^@[^/]+/${name}(/|$)`).test(specifier);
}

/**
 * A contracts package holds public wire shapes that run in the browser and
 * the Worker, so it imports no framework, server or app code: not Hono,
 * Drizzle, Wrangler or Cloudflare types, React, Redux, XState, a Node
 * built-in, the web or Worker workspace, or any file outside its own `src`.
 */
export async function contractsImports(src) {
  /** @type {Violation[]} */
  const violations = [];
  for (const { specifier, line, file, relative } of await importsIn(src)) {
    /** @type {string | null} */
    let reason = null;
    if (
      isPackage(specifier, WORKER_ONLY_PACKAGES) ||
      hasPrefix(specifier, WORKER_ONLY_PREFIXES)
    ) {
      reason = `${specifier} is Worker-only, so a contract that imports it can't run in the browser.`;
    } else if (isPackage(specifier, REACT_AND_REDUX)) {
      reason = `${specifier} belongs to the web client; contracts describe wire shapes, not UI or client state.`;
    } else if (
      isPackage(specifier, STATE_MACHINE_PACKAGES) ||
      hasPrefix(specifier, ["@xstate/"])
    ) {
      reason = `${specifier}: state machines belong to the code that owns the state, not to contracts.`;
    } else if (specifier.startsWith("node:")) {
      reason = `${specifier} is not available in the browser.`;
    } else if (
      reachesWorkspace(src, file, specifier, "worker") ||
      reachesWorkspace(src, file, specifier, "web")
    ) {
      reason = `Contracts must not import the web or Worker workspace (${specifier}); both import the contracts, never the reverse.`;
    } else if (
      specifier.startsWith(".") &&
      path
        .relative(src, path.resolve(path.dirname(file), specifier))
        .startsWith("..")
    ) {
      reason = `${specifier} leaves the contracts package's src folder.`;
    }
    if (reason) {
      violations.push({
        rule: "contracts-imports",
        file: relative,
        line,
        message: reason,
      });
    }
  }
  return violations;
}

/**
 * The web client and the Worker are separate runtimes that share only the
 * contracts package. Web must not import the Worker or server-only
 * libraries, and the Worker must not import the web client or React and
 * Redux.
 * @param {string} src @param {"web" | "worker"} runtime
 */
export async function runtimeBoundary(src, runtime) {
  /** @type {Violation[]} */
  const violations = [];
  const other = runtime === "web" ? "worker" : "web";
  for (const { specifier, line, file, relative } of await importsIn(src)) {
    /** @type {string | null} */
    let reason = null;
    if (reachesWorkspace(src, file, specifier, other)) {
      reason = `The ${runtime} workspace must not import the ${other} workspace (${specifier}); share a shape through the contracts package instead.`;
    } else if (
      runtime === "web" &&
      (isPackage(specifier, WORKER_ONLY_PACKAGES) ||
        hasPrefix(specifier, WORKER_ONLY_PREFIXES))
    ) {
      reason = `${specifier} is Worker-only; keep it out of the web client.`;
    } else if (runtime === "worker" && isPackage(specifier, REACT_AND_REDUX)) {
      reason = `${specifier} belongs to the web client; keep it out of the Worker.`;
    }
    if (reason) {
      violations.push({
        rule: "runtime-boundary",
        file: relative,
        line,
        message: reason,
      });
    }
  }
  return violations;
}

/** The rules for the web client, which is `keel-lint`'s default runtime. */
export const rules = {
  "module-layout": moduleLayout,
  "modular-effects": modularEffects,
  "module-boundaries": moduleBoundaries,
  "no-inline-theme-style": noInlineThemeStyle,
  "no-internal-ui-labels": noInternalUiLabels,
  "no-location-navigation": noLocationNavigation,
  "copy-in-one-file": copyInOneFile,
  "runtime-boundary": (/** @type {string} */ src) =>
    runtimeBoundary(src, "web"),
};

/** The rules for each runtime workspace, by the name `--runtime` takes. */
export const runtimeRules = {
  web: rules,
  worker: {
    "module-boundaries": moduleBoundaries,
    "runtime-boundary": (/** @type {string} */ src) =>
      runtimeBoundary(src, "worker"),
  },
  contracts: { "contracts-imports": contractsImports },
};

/**
 * Runs every rule for `runtime` over `src`.
 * @param {string} src @param {keyof typeof runtimeRules} [runtime]
 */
export async function lint(src, runtime = "web") {
  const results = await Promise.all(
    Object.values(runtimeRules[runtime]).map((rule) => rule(src)),
  );
  return results.flat();
}
