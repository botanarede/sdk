/**
 * No literal text in rendered output. Every user-visible string under `src/react` and `src/behaviors` comes from a
 * prop or from the default text catalogue (`src/text`).
 *
 * A string or template literal with a letter fails in a rendered position: JSX text, an element child, the value of a
 * text attribute (`aria-label`, `aria-roledescription`, `title`, `alt`, `placeholder`, also set through `setAttribute`
 * or `textContent`), and a `??`, `||` or destructuring default.
 *
 * Allow rule (keep it small): the Dock (`src/react/dock`) is not site output; a fallback of a value cast to a union of
 * string literals is an enum; `<style>` and `<script>` children are not text; `ALLOWED` lists the remaining data keys,
 * CSS values, identifiers and the one attribute value that stylesheets select on.
 *
 * shortcut: a literal stored in a variable first and rendered later is not followed; trace data flow if that appears.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOTS = ["src/react", "src/behaviors"];
const TEXT_ATTRIBUTES = new Set(["aria-label", "aria-roledescription", "title", "alt", "placeholder"]);
const TEXT_ASSIGNMENTS = new Set(["textContent", "innerText", "ariaLabel", "title", "alt", "placeholder"]);
/** `file: literal` pairs that are not text. */
const ALLOWED = new Set<string>([
  // Attribute values that the theme stylesheet selects on.
  "src/react/components/hero-carousel.tsx: carousel",
  "src/react/components/item-showcase.tsx: carousel",
  // Data keys, event names, identifiers, locale and severity defaults.
  "src/behaviors/static-handlers.ts: info",
  "src/behaviors/toast-region.ts: info",
  "src/react/components/event-grid.tsx: UTC",
  "src/react/components/event-grid.tsx: ticket_click",
  "src/react/components/item-showcase.tsx: title",
  "src/react/components/menu-list.tsx: en",
  "src/react/components/menu-list.tsx: group",
  "src/react/form-renderer.tsx: field",
  // CSS values.
  "src/react/components/helpers.ts: 1.5rem",
  "src/react/components/helpers.ts: 280px",
  "src/react/components/hero-carousel.tsx: 60vh",
  "src/react/components/text-media.tsx: repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
]);

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return path.endsWith(join("react", "dock")) ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const hasLetter = (text: string) => /\p{L}/u.test(text);

/** The literals an expression can evaluate to: branches, concatenations and templates, not call arguments. */
function literalsOf(node: ts.Expression): string[] {
  if (ts.isStringLiteralLike(node)) return hasLetter(node.text) ? [node.text] : [];
  if (ts.isTemplateExpression(node)) {
    const fixed = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join("…");
    return [...(hasLetter(fixed) ? [fixed] : []), ...node.templateSpans.flatMap((span) => literalsOf(span.expression))];
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return literalsOf(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalsOf(node.whenTrue), ...literalsOf(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (operator === ts.SyntaxKind.PlusToken) return [...literalsOf(node.left), ...literalsOf(node.right)];
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken) return literalsOf(node.right);
    // `??` and `||` are visited on their own, wherever they are.
  }
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(literalsOf);
  return [];
}

/** True for `(x as "a" | "b" | undefined)`: its fallback is an enum value. */
function isEnumCast(node: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(node)) return isEnumCast(node.expression);
  if (!ts.isAsExpression(node) || !ts.isUnionTypeNode(node.type)) return false;
  return node.type.types.some((type) => ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal));
}

const nameOf = (name: ts.PropertyName) => (ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : "");

function findLiteralText(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const report = (expression: ts.Expression) => found.push(...literalsOf(expression));

  function visit(node: ts.Node): void {
    if (ts.isJsxText(node) && hasLetter(node.text)) found.push(node.text.trim());
    else if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.has(node.name.getText(source))) {
      if (node.initializer && ts.isStringLiteral(node.initializer)) report(node.initializer);
      else if (node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression)
        report(node.initializer.expression);
    } else if (ts.isPropertyAssignment(node) && TEXT_ATTRIBUTES.has(nameOf(node.name))) report(node.initializer);
    else if (ts.isPropertyAssignment(node) && nameOf(node.name) === "children") report(node.initializer);
    else if (ts.isCallExpression(node)) {
      const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
      const name = callee.getText(source);
      const [first, second] = node.arguments;
      const isTag = first && ts.isStringLiteralLike(first) && (first.text === "style" || first.text === "script");
      if ((name === "createElement" || name === "h") && !isTag) node.arguments.slice(2).forEach(report);
      if (
        name === "setAttribute" &&
        first &&
        ts.isStringLiteralLike(first) &&
        TEXT_ATTRIBUTES.has(first.text) &&
        second
      )
        report(second);
      if (name === "createTextNode" && first) report(first);
    } else if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      const isFallback = operator === ts.SyntaxKind.QuestionQuestionToken || operator === ts.SyntaxKind.BarBarToken;
      if (isFallback && !isEnumCast(node.left)) report(node.right);
      if (
        operator === ts.SyntaxKind.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) &&
        TEXT_ASSIGNMENTS.has(node.left.name.text)
      )
        report(node.right);
    } else if ((ts.isBindingElement(node) || ts.isParameter(node)) && node.initializer) report(node.initializer);
    ts.forEachChild(node, visit);
  }

  visit(source);
  return found;
}

describe("no literal text in rendered output", () => {
  it("renders only props and catalogue values", () => {
    const violations = ROOTS.flatMap(sourceFiles).flatMap((file) =>
      findLiteralText(file)
        .map((literal) => `${file}: ${literal}`)
        .filter((violation) => !ALLOWED.has(violation)),
    );

    expect(violations).toEqual([]);
  });

  it("keeps the allow list free of stale entries", () => {
    const present = new Set(
      ROOTS.flatMap(sourceFiles).flatMap((file) => findLiteralText(file).map((literal) => `${file}: ${literal}`)),
    );

    expect([...ALLOWED].filter((entry) => !present.has(entry))).toEqual([]);
  });

  it("fails on a planted literal", () => {
    const directory = mkdtempSync(join(tmpdir(), "literal-text-"));
    const file = resolve(directory, "planted.tsx");
    writeFileSync(
      file,
      [
        'export const a = createElement("p", null, "Planted child");',
        'export const b = createElement("nav", { "aria-label": open ? "Planted label" : other });',
        "export const c = props.heading ?? `Planted ${count} fallback`;",
        'export const d = <img alt="Planted alt">Planted text</img>;',
        'element.textContent = "Planted assignment";',
        'export function e({ submitLabel = "Planted default" }) {}',
        'export const f = (props.layout as "planted-enum" | undefined) ?? "planted-enum";',
      ].join("\n"),
    );
    try {
      expect(findLiteralText(file)).toEqual([
        "Planted child",
        "Planted label",
        "Planted … fallback",
        "Planted alt",
        "Planted text",
        "Planted assignment",
        "Planted default",
      ]);
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});
