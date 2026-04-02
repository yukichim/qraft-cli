import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import * as logger from "../utils/logger";

interface HealthMetric {
  score?: number;
  total?: number;
  approved?: number;
  review?: number;
  draft?: number;
  deprecated?: number;
  passed?: number;
  glossaryTerms?: number;
  rules?: number;
  entities?: number;
  relations?: number;
  testedSpecs?: number;
  activeSpecs?: number;
}

interface HealthResponse {
  data?: {
    specCoverage?: HealthMetric;
    testPassRate?: HealthMetric;
    domainMaturity?: HealthMetric;
    specTestAlignment?: HealthMetric;
    overallScore?: number;
    riskAlerts?: string[];
    untestedSpecs?: { id: string; title: string; status: string }[];
    failingTests?: {
      testName: string;
      suiteName: string;
      errorMessage?: string | null;
    }[];
    domainGaps?: string[];
  };
}

// ANSI escape helpers (no chalk dependency)
const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";

function colorize(text: string, code: string): string {
  return `${code}${text}${RESET}`;
}

function progressBar(percent: number, width = 16): string {
  const filled = Math.round((percent / 100) * width);
  const empty = width - filled;
  return "█".repeat(filled) + "░".repeat(empty);
}

function scoreEmoji(score: number): string {
  if (score >= 90) return "✅";
  if (score >= 60) return "";
  return "⚠️";
}

function overallEmoji(score: number): string {
  if (score >= 80) return "🟢";
  if (score >= 60) return "🟡";
  return "🔴";
}

function displayHealth(response: HealthResponse): void {
  const health = response.data;
  if (!health) {
    logger.error("健全性データが取得できませんでした");
    return;
  }

  const specScore = health.specCoverage?.score ?? 0;
  const testScore = health.testPassRate?.score ?? 0;
  const domainScore = health.domainMaturity?.score ?? 0;
  const alignScore = health.specTestAlignment?.score ?? 0;
  const overall = health.overallScore ?? 0;

  console.log("");
  console.log(
    colorize(`📊 プロジェクト健全性ダッシュボード`, BOLD),
  );
  console.log("");

  // Metric rows
  const metrics = [
    { label: "仕様カバレッジ  ", score: specScore },
    { label: "テスト合格率    ", score: testScore },
    { label: "ドメイン知識    ", score: domainScore },
    { label: "仕様-テスト整合 ", score: alignScore },
  ];

  for (const m of metrics) {
    const bar = progressBar(m.score);
    const pct = `${String(m.score).padStart(3)}%`;
    const emoji = scoreEmoji(m.score);
    const color = m.score >= 80 ? GREEN : m.score >= 60 ? YELLOW : RED;
    console.log(
      `  ${colorize(m.label, DIM)} ${colorize(bar, color)} ${colorize(pct, BOLD)} ${emoji}`,
    );
  }

  console.log("");
  console.log(
    `  ${colorize("Overall Score:", BOLD)} ${colorize(String(overall), CYAN)}/100 ${overallEmoji(overall)}`,
  );

  // Risk alerts
  if (health.riskAlerts && health.riskAlerts.length > 0) {
    console.log("");
    console.log(colorize("  ⚠️  リスクアラート:", BOLD + YELLOW));
    for (const alert of health.riskAlerts) {
      console.log(`  ${colorize("-", DIM)} ${alert}`);
    }
  }

  // Detailed sections
  if (health.untestedSpecs && health.untestedSpecs.length > 0) {
    console.log("");
    console.log(colorize("  📋 未テスト仕様:", BOLD));
    for (const spec of health.untestedSpecs.slice(0, 10)) {
      console.log(
        `  ${colorize("-", DIM)} ${spec.title} ${colorize(`[${spec.status}]`, DIM)}`,
      );
    }
    if (health.untestedSpecs.length > 10) {
      console.log(
        `  ${colorize(`  ...他${health.untestedSpecs.length - 10}件`, DIM)}`,
      );
    }
  }

  if (health.failingTests && health.failingTests.length > 0) {
    console.log("");
    console.log(colorize("  ❌ 失敗テスト:", BOLD + RED));
    for (const t of health.failingTests.slice(0, 10)) {
      const msg = t.errorMessage
        ? `: ${t.errorMessage.slice(0, 60)}`
        : "";
      console.log(
        `  ${colorize("-", DIM)} ${t.suiteName} / ${t.testName}${colorize(msg, DIM)}`,
      );
    }
    if (health.failingTests.length > 10) {
      console.log(
        `  ${colorize(`  ...他${health.failingTests.length - 10}件`, DIM)}`,
      );
    }
  }

  if (health.domainGaps && health.domainGaps.length > 0) {
    console.log("");
    console.log(colorize("  🧩 ドメインギャップ:", BOLD));
    for (const gap of health.domainGaps) {
      console.log(`  ${colorize("-", DIM)} ${gap}`);
    }
  }

  console.log("");
}

export function registerHealthCommand(program: Command): void {
  program
    .command("health")
    .description("プロジェクトの健全性ダッシュボードを表示します")
    .option("--detailed", "詳細レポートを表示", false)
    .option("--json", "JSON形式で出力", false)
    .action(async (options: { detailed: boolean; json: boolean }) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        const response = await client.getProjectHealth({
          detailed: options.detailed,
        });

        if (options.json) {
          console.log(JSON.stringify(response, null, 2));
        } else {
          displayHealth(response as HealthResponse);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
