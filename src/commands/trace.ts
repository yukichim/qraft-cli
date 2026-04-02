import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import * as logger from "../utils/logger";
import { dim } from "../utils/logger";

interface TraceSpecResult {
  spec?: { id?: string; title?: string; status?: string };
  traceMatrix?: {
    section?: { id?: string; title?: string };
    linkedTests?: {
      testCase?: { id?: string; title?: string };
      latestResult?: { status?: string; runAt?: string } | null;
    }[];
    coverage?: string;
  }[];
  summary?: {
    totalSections?: number;
    coveredSections?: number;
    partialSections?: number;
    uncoveredSections?: number;
    coveragePercent?: number;
  };
}

interface TraceSuiteResult {
  testSuite?: { id?: string; name?: string };
  traceMatrix?: {
    testCase?: { id?: string; title?: string };
    linkedSpecs?: {
      spec?: { id?: string; title?: string };
      section?: { id?: string; title?: string };
    }[];
    traceStatus?: string;
  }[];
  summary?: {
    totalTestCases?: number;
    linkedTestCases?: number;
    orphanTestCases?: number;
    traceabilityPercent?: number;
  };
}

interface MatrixResult {
  specMatrix?: {
    spec?: { id?: string; title?: string; status?: string };
    sections?: {
      section?: { id?: string; title?: string };
      linkedTests?: {
        testCase?: { id?: string; title?: string };
        latestResult?: { status?: string; runAt?: string } | null;
      }[];
      coverage?: string;
    }[];
  }[];
  orphanTests?: {
    testCase?: { id?: string; title?: string };
    suiteName?: string;
  }[];
  summary?: {
    totalSpecs?: number;
    totalSections?: number;
    totalTestCases?: number;
    coveredSections?: number;
    partialSections?: number;
    uncoveredSections?: number;
    coveragePercent?: number;
    orphanTestCount?: number;
  };
}

function section(title: string): string {
  return `\n━━━ ${title} ━━━`;
}

function coverageIcon(coverage: string | undefined): string {
  if (coverage === "covered") return "✅";
  if (coverage === "partial") return "⚠️";
  return "❌";
}

function traceStatusIcon(status: string | undefined): string {
  return status === "linked" ? "✅" : "❌";
}

function resultIcon(status: string | undefined): string {
  if (status === "pass") return "✅";
  if (status === "fail") return "❌";
  if (status === "skip") return "⏭️";
  if (status === "error") return "💥";
  return "⬜";
}

function displaySpecTrace(result: TraceSpecResult): void {
  const spec = result.spec;
  console.log(`\n🔍 仕様トレーサビリティ: ${spec?.title ?? "不明"} [${spec?.status ?? ""}]`);

  console.log(section("トレーサビリティマトリクス"));
  if (result.traceMatrix && result.traceMatrix.length > 0) {
    for (const row of result.traceMatrix) {
      console.log(`\n  ${coverageIcon(row.coverage)} ${row.section?.title ?? "-"}`);
      if (row.linkedTests && row.linkedTests.length > 0) {
        for (const test of row.linkedTests) {
          const r = test.latestResult;
          const statusStr = r ? `${resultIcon(r.status)} ${r.status}` : "⬜ 未実行";
          console.log(`    ├─ ${test.testCase?.title ?? "-"} → ${statusStr}`);
        }
      } else {
        console.log(`    └─ ${dim("テストケースなし")}`);
      }
    }
  } else {
    console.log("  （セクションなし）");
  }

  if (result.summary) {
    const s = result.summary;
    console.log(section("カバレッジサマリー"));
    console.log(`  セクション合計: ${s.totalSections ?? 0}`);
    console.log(`  ✅ カバー済み: ${s.coveredSections ?? 0}`);
    console.log(`  ⚠️  部分カバー: ${s.partialSections ?? 0}`);
    console.log(`  ❌ 未カバー: ${s.uncoveredSections ?? 0}`);
    console.log(`  カバレッジ率: ${s.coveragePercent ?? 0}%`);
  }

  console.log("");
}

function displaySuiteTrace(result: TraceSuiteResult): void {
  const suite = result.testSuite;
  console.log(`\n🔍 テストトレーサビリティ: ${suite?.name ?? "不明"}`);

  console.log(section("テスト → 仕様マッピング"));
  if (result.traceMatrix && result.traceMatrix.length > 0) {
    for (const row of result.traceMatrix) {
      console.log(`\n  ${traceStatusIcon(row.traceStatus)} ${row.testCase?.title ?? "-"}`);
      if (row.linkedSpecs && row.linkedSpecs.length > 0) {
        for (const link of row.linkedSpecs) {
          console.log(`    ├─ ${link.spec?.title ?? "-"} > ${link.section?.title ?? "-"}`);
        }
      } else {
        console.log(`    └─ ${dim("リンクされた仕様なし（オーファン）")}`);
      }
    }
  } else {
    console.log("  （テストケースなし）");
  }

  if (result.summary) {
    const s = result.summary;
    console.log(section("トレーサビリティサマリー"));
    console.log(`  テストケース合計: ${s.totalTestCases ?? 0}`);
    console.log(`  ✅ リンク済み: ${s.linkedTestCases ?? 0}`);
    console.log(`  ❌ オーファン: ${s.orphanTestCases ?? 0}`);
    console.log(`  トレーサビリティ率: ${s.traceabilityPercent ?? 0}%`);
  }

  console.log("");
}

function displayMatrix(result: MatrixResult): void {
  console.log("\n🔍 プロジェクト トレーサビリティマトリクス");

  if (result.specMatrix && result.specMatrix.length > 0) {
    for (const specRow of result.specMatrix) {
      console.log(section(`${specRow.spec?.title ?? "-"} [${specRow.spec?.status ?? ""}]`));
      if (specRow.sections && specRow.sections.length > 0) {
        for (const sectionRow of specRow.sections) {
          console.log(`  ${coverageIcon(sectionRow.coverage)} ${sectionRow.section?.title ?? "-"}`);
          if (sectionRow.linkedTests && sectionRow.linkedTests.length > 0) {
            for (const test of sectionRow.linkedTests) {
              const r = test.latestResult;
              const statusStr = r ? `${resultIcon(r.status)} ${r.status}` : "⬜ 未実行";
              console.log(`    ├─ ${test.testCase?.title ?? "-"} → ${statusStr}`);
            }
          }
        }
      } else {
        console.log(`  ${dim("セクションなし")}`);
      }
    }
  }

  if (result.orphanTests && result.orphanTests.length > 0) {
    console.log(section("オーファンテスト（仕様とリンクなし）"));
    for (const orphan of result.orphanTests) {
      console.log(`  ❌ ${orphan.testCase?.title ?? "-"} (${orphan.suiteName ?? ""})`);
    }
  }

  if (result.summary) {
    const s = result.summary;
    console.log(section("全体サマリー"));
    console.log(`  仕様書: ${s.totalSpecs ?? 0} | セクション: ${s.totalSections ?? 0} | テストケース: ${s.totalTestCases ?? 0}`);
    console.log(`  ✅ カバー済み: ${s.coveredSections ?? 0} | ⚠️  部分: ${s.partialSections ?? 0} | ❌ 未カバー: ${s.uncoveredSections ?? 0}`);
    console.log(`  カバレッジ率: ${s.coveragePercent ?? 0}%`);
    console.log(`  オーファンテスト: ${s.orphanTestCount ?? 0}件`);
  }

  console.log("");
}

export function registerTraceCommand(program: Command): void {
  const trace = program
    .command("trace")
    .description("仕様とテストのトレーサビリティを管理・参照します");

  trace
    .command("spec")
    .description("仕様書からテストケースへのトレーサビリティを表示します")
    .argument("<specId>", "仕様書のID")
    .action(async (specId: string) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);
        const response = await client.getTraceability({ specId });
        displaySpecTrace(response as TraceSpecResult);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });

  trace
    .command("suite")
    .description("テストスイートから仕様書へのトレーサビリティを表示します")
    .argument("<suiteId>", "テストスイートのID")
    .action(async (suiteId: string) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);
        const response = await client.getTraceability({ suiteId });
        displaySuiteTrace(response as TraceSuiteResult);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });

  trace
    .command("matrix")
    .description("プロジェクト全体のトレーサビリティマトリクスを表示します")
    .action(async () => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);
        const response = await client.getTraceability({});
        displayMatrix(response as MatrixResult);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
