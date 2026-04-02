import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import { loadCheckConfig, getDefaultConfig } from "../check-config";
import type { CheckConfig, RuleConfig } from "../check-config";
import * as logger from "../utils/logger";

interface CheckRuleResult {
  rule: string;
  level: "warn" | "error" | "off";
  status: "pass" | "fail" | "skip";
  message: string;
  details: Record<string, unknown>;
}

interface CheckResponse {
  data: {
    projectId: string;
    timestamp: string;
    overall: "pass" | "fail";
    results: CheckRuleResult[];
    summary: { total: number; passed: number; warned: number; failed: number };
  };
}

function statusIcon(result: CheckRuleResult): string {
  if (result.status === "pass") return "✅";
  if (result.status === "skip") return "──";
  if (result.level === "error") return "❌";
  return "⚠️ ";
}

function displayResults(response: CheckResponse["data"], projectName: string): void {
  console.log(`\n🔍 Qraft SDD Check — ${projectName}\n`);

  for (const r of response.results) {
    const icon = statusIcon(r);
    const rulePadded = r.rule.padEnd(18);
    console.log(`  ${icon} ${rulePadded} ${r.message}`);

    // Show details for non-passing rules
    if (r.status === "fail") {
      const details = r.details;
      if (r.rule === "spec-approved" && Array.isArray(details.nonCompliant)) {
        for (const item of details.nonCompliant as { title: string; status: string }[]) {
          console.log(`     → ${item.title} (${item.status})`);
        }
      }
      if (r.rule === "test-coverage" && Array.isArray(details.uncovered)) {
        for (const title of details.uncovered as string[]) {
          console.log(`     → ${title}: テスト未作成`);
        }
      }
      if (r.rule === "domain-rules" && Array.isArray(details.incomplete)) {
        for (const title of details.incomplete as string[]) {
          console.log(`     → ${title}: 条件/アクション未定義`);
        }
      }
    }
  }

  const { summary } = response;
  const parts: string[] = [];
  if (summary.failed > 0) parts.push(`${summary.failed} error`);
  if (summary.warned > 0) parts.push(`${summary.warned} warning`);

  const resultLabel = response.overall === "pass" ? "PASS" : "FAIL";
  const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  console.log(`\n  Result: ${resultLabel}${detail}\n`);
}

function displayJsonResults(response: CheckResponse["data"]): void {
  console.log(JSON.stringify(response, null, 2));
}

export function registerCheckCommand(program: Command): void {
  const check = program
    .command("check")
    .description("SDD（仕様駆動開発）コンプライアンスチェックを実行します")
    .option("--rule <rules...>", "実行するルールを指定")
    .option("--format <format>", "出力フォーマット (text|json)", "text")
    .option("--strict", "厳格モード（warnをerrorに昇格）")
    .option("--config <path>", "チェック設定ファイルのパス")
    .action(async (options: {
      rule?: string[];
      format?: string;
      strict?: boolean;
      config?: string;
    }) => {
      try {
        const qraftConfig = loadConfig();
        const client = new QraftClient(qraftConfig);
        const checkConfig = loadCheckConfig(options.config);

        // Build rules payload from config
        let rules: Record<string, RuleConfig> = { ...checkConfig.rules };

        // Filter to specific rules if --rule is specified
        if (options.rule && options.rule.length > 0) {
          const filtered: Record<string, RuleConfig> = {};
          for (const name of options.rule) {
            if (rules[name]) {
              filtered[name] = rules[name];
            } else {
              logger.warn(`不明なルール: ${name}`);
            }
          }
          rules = filtered;
        }

        const response = (await client.runSddCheck({
          rules,
          strict: options.strict,
        })) as CheckResponse;

        if (options.format === "json") {
          displayJsonResults(response.data);
        } else {
          displayResults(response.data, qraftConfig.projectId);
        }

        if (response.data.overall === "fail") {
          process.exitCode = 1;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });

  check
    .command("init")
    .description("デフォルトの .qraft/check.json 設定ファイルを生成します")
    .action(async () => {
      try {
        const targetDir = join(process.cwd(), ".qraft");
        const targetFile = join(targetDir, "check.json");

        if (existsSync(targetFile)) {
          logger.warn(
            `.qraft/check.json は既に存在します。上書きする場合はファイルを削除してから再実行してください。`,
          );
          return;
        }

        if (!existsSync(targetDir)) {
          mkdirSync(targetDir, { recursive: true });
        }

        const config = getDefaultConfig();
        writeFileSync(
          targetFile,
          JSON.stringify(config, null, 2) + "\n",
          "utf-8",
        );

        logger.success(`.qraft/check.json を生成しました`);
        console.log(`\n  設定ファイルを編集してルールのレベルやしきい値をカスタマイズできます。`);
        console.log(`  実行: qraft check\n`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
