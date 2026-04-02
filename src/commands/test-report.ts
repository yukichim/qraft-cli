import { readFileSync } from "node:fs";
import type { Command } from "commander";
import { QraftClient, type TestResult } from "../client";
import { loadConfig } from "../config";
import * as logger from "../utils/logger";
import { parseTestResults, type TestFormat } from "../adapters/test-formats";

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (chunk: Buffer) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    process.stdin.on("error", reject);
  });
}

function parseResults(raw: string, format: TestFormat) {
  try {
    return parseTestResults(raw, format);
  } catch (err) {
    const hint = format === "junit"
      ? "JUnit XML形式のファイルを指定してください (pytest --junit-xml, mvn test など)。"
      : format === "jest"
      ? "jest --json で出力されたJSONファイルを指定してください。"
      : format === "vitest"
      ? "vitest --reporter=json で出力されたJSONファイルを指定してください。"
      : format === "go"
      ? "go test -json で出力されたファイルを指定してください。"
      : "テスト結果は配列形式で入力してください。";
    throw new Error(`${hint} (${err instanceof Error ? err.message : String(err)})`);
  }
}

function printSummary(results: TestResult[]): void {
  const total = results.length;
  const passed = results.filter((r) => r.status === "pass").length;
  const failed = results.filter((r) => r.status === "fail").length;
  const skipped = results.filter((r) => r.status === "skip").length;
  const errors = results.filter((r) => r.status === "error").length;

  console.log("");
  console.log("  テスト結果サマリー");
  console.log("  ─────────────────");
  console.log(`  合計:     ${total}`);
  console.log(`  成功:     ${passed}`);
  console.log(`  失敗:     ${failed}`);
  console.log(`  スキップ: ${skipped}`);
  if (errors > 0) {
    console.log(`  エラー:   ${errors}`);
  }
  console.log("");
}

export function registerTestReportCommand(program: Command): void {
  const test = program
    .command("test")
    .description("テスト関連のコマンド");

  test
    .command("report")
    .description("テスト結果を Qraft に登録します")
    .requiredOption("--suite-id <id>", "テストスイート ID")
    .option("--file <path>", "テスト結果のファイルパス")
    .option(
      "--format <format>",
      "入力フォーマット: json (デフォルト) | jest | vitest | junit | go",
      "json",
    )
    .option("--triggered-by <trigger>", "トリガー種別", "ci")
    .option("--github-run-id <id>", "GitHub Actions Run ID")
    .action(
      async (options: {
        suiteId: string;
        file?: string;
        format: string;
        triggeredBy: string;
        githubRunId?: string;
      }) => {
        const format = options.format as TestFormat;
        try {
          const config = loadConfig();
          const client = new QraftClient(config);

          let raw: string;
          if (options.file) {
            try {
              raw = readFileSync(options.file, "utf-8");
            } catch {
              logger.error(`ファイルを読み込めません: ${options.file}`);
              process.exitCode = 1;
              return;
            }
          } else {
            if (process.stdin.isTTY) {
              logger.error(
                "テスト結果を --file で指定するか、stdin からパイプしてください。",
              );
              process.exitCode = 1;
              return;
            }
            raw = await readStdin();
          }

          let results;
          try {
            results = parseResults(raw, format);
          } catch (err) {
            logger.error(err instanceof Error ? err.message : "テスト結果の解析に失敗しました。");
            process.exitCode = 1;
            return;
          }

          if (results.length === 0) {
            logger.warn("テスト結果が空です。");
            return;
          }

          await client.postTestResults({
            suiteId: options.suiteId,
            triggeredBy: options.triggeredBy,
            githubRunId: options.githubRunId,
            results,
          });

          logger.success("テスト結果を登録しました");
          printSummary(results);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          logger.error(message);
          process.exitCode = 1;
        }
      },
    );
}
