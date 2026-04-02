/**
 * Test result format adapters
 * Converts framework-specific output to Qraft TestResult[]
 */
import type { TestResult } from "../client";

// ─── Jest ────────────────────────────────────────────────────────────────────
// jest --json  (or --reporters=default --json)
interface JestTestResult {
  fullName?: string;
  ancestorTitles?: string[];
  title?: string;
  status: "passed" | "failed" | "pending" | "todo" | "skipped";
  duration?: number | null;
  failureMessages?: string[];
}
interface JestFileResult {
  testFilePath?: string;
  testResults?: JestTestResult[];
}
interface JestOutput {
  testResults?: JestFileResult[];
}

export function parseJest(raw: string): TestResult[] {
  const json: JestOutput = JSON.parse(raw);
  const results: TestResult[] = [];

  for (const file of json.testResults ?? []) {
    for (const tc of file.testResults ?? []) {
      const name =
        tc.fullName?.trim() ||
        [...(tc.ancestorTitles ?? []), tc.title ?? ""].join(" > ").trim();

      let status: TestResult["status"];
      switch (tc.status) {
        case "passed":
          status = "pass";
          break;
        case "failed":
          status = "fail";
          break;
        case "pending":
        case "todo":
        case "skipped":
          status = "skip";
          break;
        default:
          status = "skip";
      }

      results.push({
        testName: name || "(unnamed)",
        status,
        durationMs: tc.duration ?? 0,
        errorMessage:
          tc.failureMessages?.join("\n").slice(0, 2000) || undefined,
      });
    }
  }

  return results;
}

// ─── Vitest ───────────────────────────────────────────────────────────────────
// vitest --reporter=json
interface VitestTask {
  name?: string;
  type?: string;
  result?: {
    state?: "pass" | "fail" | "skip" | "todo";
    duration?: number;
    error?: { message?: string; stack?: string };
  };
  tasks?: VitestTask[];
}
interface VitestFileResult {
  name?: string;
  tasks?: VitestTask[];
}
interface VitestOutput {
  testResults?: VitestFileResult[];
  // Some versions use "files" key
  files?: VitestFileResult[];
}

function flattenVitestTasks(tasks: VitestTask[], results: TestResult[], prefix = ""): void {
  for (const task of tasks) {
    const name = [prefix, task.name ?? ""].filter(Boolean).join(" > ");
    if (task.tasks && task.tasks.length > 0) {
      flattenVitestTasks(task.tasks, results, name);
    } else if (task.result) {
      const r = task.result;
      let status: TestResult["status"];
      switch (r.state) {
        case "pass":
          status = "pass";
          break;
        case "fail":
          status = "fail";
          break;
        case "skip":
        case "todo":
          status = "skip";
          break;
        default:
          status = "skip";
      }
      results.push({
        testName: name || "(unnamed)",
        status,
        durationMs: Math.round(r.duration ?? 0),
        errorMessage: r.error?.message?.slice(0, 2000) || undefined,
      });
    }
  }
}

export function parseVitest(raw: string): TestResult[] {
  const json: VitestOutput = JSON.parse(raw);
  const results: TestResult[] = [];
  const files = json.testResults ?? json.files ?? [];

  for (const file of files) {
    flattenVitestTasks(file.tasks ?? [], results);
  }

  // Fallback: Vitest JSON format may also match Jest format
  if (results.length === 0) {
    return parseJest(raw);
  }
  return results;
}

// ─── JUnit XML ────────────────────────────────────────────────────────────────
// pytest --junit-xml, Maven Surefire, Gradle, etc.
// Lightweight parser (no external deps) — handles standard JUnit XML structure.

function xmlAttr(tag: string, attr: string): string {
  const m = new RegExp(`${attr}="([^"]*)"`, "i").exec(tag);
  return m ? m[1] ?? "" : "";
}

function xmlText(content: string): string {
  return content
    .replace(/<!\[CDATA\[([\s\S]*?)]]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .trim();
}

export function parseJunit(raw: string): TestResult[] {
  const results: TestResult[] = [];

  // Match all <testcase ...> ... </testcase> blocks (including self-closing)
  const tcRegex = /<testcase([\s\S]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/gi;
  let match: RegExpExecArray | null;

  while ((match = tcRegex.exec(raw)) !== null) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";

    const rawName = xmlAttr(attrs, "name");
    const classname = xmlAttr(attrs, "classname");
    const timeStr = xmlAttr(attrs, "time");
    const durationMs = timeStr ? Math.round(parseFloat(timeStr) * 1000) : 0;

    const displayName = classname ? `${classname} > ${rawName}` : rawName;

    const hasFailure = /<failure[\s\S]*?>/i.test(body);
    const hasError = /<error[\s\S]*?>/i.test(body);
    const hasSkipped = /<skipped[\s>]/i.test(body);

    let status: TestResult["status"];
    let errorMessage: string | undefined;

    if (hasFailure) {
      status = "fail";
      const fMatch = /<failure[^>]*>([\s\S]*?)<\/failure>/i.exec(body);
      errorMessage = fMatch ? xmlText(fMatch[1] ?? "").slice(0, 2000) : undefined;
      if (!errorMessage) {
        const msgMatch = /message="([^"]*)"/i.exec(
          (/<failure([^>]*)>/i.exec(body) ?? [])[1] ?? ""
        );
        errorMessage = msgMatch?.[1];
      }
    } else if (hasError) {
      status = "error";
      const eMatch = /<error[^>]*>([\s\S]*?)<\/error>/i.exec(body);
      errorMessage = eMatch ? xmlText(eMatch[1] ?? "").slice(0, 2000) : undefined;
    } else if (hasSkipped) {
      status = "skip";
    } else {
      status = "pass";
    }

    if (displayName) {
      results.push({ testName: displayName, status, durationMs, errorMessage });
    }
  }

  return results;
}

// ─── Go test -json ────────────────────────────────────────────────────────────
// go test -json  (streaming NDJSON)
interface GoTestEvent {
  Action: "run" | "pass" | "fail" | "skip" | "output" | "pause" | "cont";
  Test?: string;
  Package?: string;
  Elapsed?: number;
  Output?: string;
}

export function parseGoTest(raw: string): TestResult[] {
  const lines = raw.split("\n").filter((l) => l.trim().startsWith("{"));
  const errors = new Map<string, string[]>();
  const results: TestResult[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    let event: GoTestEvent;
    try {
      event = JSON.parse(line) as GoTestEvent;
    } catch {
      continue;
    }

    if (!event.Test) continue; // package-level event, skip

    const key = `${event.Package ?? ""}/${event.Test}`;

    if (event.Action === "output" && event.Output) {
      const existing = errors.get(key) ?? [];
      existing.push(event.Output);
      errors.set(key, existing);
    }

    if (event.Action === "pass" || event.Action === "fail" || event.Action === "skip") {
      if (seen.has(key)) continue;
      seen.add(key);

      const elapsed = event.Elapsed ?? 0;
      const outputLines = errors.get(key) ?? [];
      const failOutput = outputLines
        .filter((l) => l.includes("Error") || l.includes("FAIL") || l.includes("---"))
        .join("")
        .trim()
        .slice(0, 2000);

      results.push({
        testName: event.Test,
        status: event.Action === "pass" ? "pass" : event.Action === "fail" ? "fail" : "skip",
        durationMs: Math.round(elapsed * 1000),
        errorMessage: event.Action === "fail" ? failOutput || undefined : undefined,
      });
    }
  }

  return results;
}

// ─── Format dispatcher ─────────────────────────────────────────────────────────

export type TestFormat = "json" | "jest" | "vitest" | "junit" | "go";

export function parseTestResults(raw: string, format: TestFormat): TestResult[] {
  switch (format) {
    case "jest":
      return parseJest(raw);
    case "vitest":
      return parseVitest(raw);
    case "junit":
      return parseJunit(raw);
    case "go":
      return parseGoTest(raw);
    case "json":
    default:
      // Native Qraft JSON format
      return JSON.parse(raw) as TestResult[];
  }
}
