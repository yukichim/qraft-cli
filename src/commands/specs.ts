import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import { formatTable } from "../utils/format";
import * as logger from "../utils/logger";

interface SpecItem {
  title?: string;
  type?: string;
  status?: string;
  version?: string | number;
  updatedAt?: string;
}

interface SpecsResponse {
  data?: SpecItem[];
  specs?: SpecItem[];
  items?: SpecItem[];
}

function extractSpecs(response: unknown): SpecItem[] {
  const res = response as SpecsResponse;
  return res.data ?? res.specs ?? res.items ?? [];
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "-";
  try {
    return new Date(dateStr).toLocaleDateString("ja-JP");
  } catch {
    return dateStr;
  }
}

interface SuggestedTestCase {
  title?: string;
  description?: string;
  steps?: string[];
  expectedResult?: string;
  category?: string;
  sectionTitle?: string;
}

interface GenerateTestsResponse {
  data?: {
    specTitle?: string;
    totalSuggestions?: number;
    suggestions?: SuggestedTestCase[];
  };
  specTitle?: string;
  totalSuggestions?: number;
  suggestions?: SuggestedTestCase[];
}

function displayGenerateTestsResult(response: unknown): void {
  const res = response as GenerateTestsResponse;
  const data = res.data ?? res;
  const suggestions = data.suggestions ?? [];

  console.log(`\n🧪 テストケース自動生成結果: ${data.specTitle ?? "-"}`);
  console.log(`   合計: ${data.totalSuggestions ?? suggestions.length} 件\n`);

  const categoryLabels: Record<string, string> = {
    normal: "✅ 正常系",
    error: "❌ 異常系",
    boundary: "📏 境界値",
    domain: "🏛️ ドメイン",
  };

  // Group by category
  const grouped = new Map<string, SuggestedTestCase[]>();
  for (const tc of suggestions) {
    const cat = tc.category ?? "normal";
    const list = grouped.get(cat) ?? [];
    list.push(tc);
    grouped.set(cat, list);
  }

  for (const [category, cases] of grouped) {
    const label = categoryLabels[category] ?? category;
    console.log(`━━━ ${label} (${cases.length}件) ━━━`);
    for (const tc of cases) {
      console.log(`  📋 ${tc.title ?? "-"}`);
      if (tc.sectionTitle) {
        console.log(`     ${logger.dim(`セクション: ${tc.sectionTitle}`)}`);
      }
      if (tc.description) {
        console.log(`     ${tc.description}`);
      }
      if (tc.steps && tc.steps.length > 0) {
        console.log(`     手順:`);
        tc.steps.forEach((step, i) => {
          console.log(`       ${i + 1}. ${step}`);
        });
      }
      if (tc.expectedResult) {
        console.log(`     期待結果: ${tc.expectedResult}`);
      }
      console.log("");
    }
  }

  if (suggestions.length === 0) {
    logger.info("テストケースの提案はありません。仕様書の内容を確認してください。");
  } else {
    logger.info(
      `${suggestions.length} 件のテストケースを提案 ${logger.dim("(qraft specs generate-tests --help で詳細)")}`,
    );
  }
}

export function registerSpecsCommand(program: Command): void {
  const specs = program
    .command("specs")
    .description("仕様書を管理・参照します");

  // List subcommand (previously the main action)
  specs
    .command("list")
    .description("仕様一覧を表示します")
    .argument("[search]", "検索キーワード")
    .option("--type <type>", "仕様タイプでフィルタ")
    .option("--status <status>", "ステータスでフィルタ")
    .option("--limit <n>", "取得件数", "20")
    .action(
      async (
        search: string | undefined,
        options: { type?: string; status?: string; limit: string },
      ) => {
        try {
          const config = loadConfig();
          const client = new QraftClient(config);

          const response = await client.getSpecs({
            q: search,
            type: options.type,
            status: options.status,
            limit: parseInt(options.limit, 10),
          });

          const specs = extractSpecs(response);

          if (specs.length === 0) {
            logger.info("仕様が見つかりませんでした。");
            return;
          }

          const headers = ["Title", "Type", "Status", "Version", "Updated"];
          const rows = specs.map((spec) => [
            spec.title ?? "-",
            spec.type ?? "-",
            spec.status ?? "-",
            String(spec.version ?? "-"),
            formatDate(spec.updatedAt),
          ]);

          console.log("");
          console.log(formatTable(headers, rows));
          console.log("");
          logger.info(`${specs.length} 件の仕様を表示`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          logger.error(message);
          process.exitCode = 1;
        }
      },
    );

  // Generate tests subcommand
  specs
    .command("generate-tests")
    .description("仕様書からテストケースを自動生成します")
    .argument("<specId>", "仕様書ID")
    .option("--no-edge-cases", "エッジケースを除外")
    .option("--no-domain-rules", "ドメインルールの参照を除外")
    .action(async (specId: string, options: { edgeCases: boolean; domainRules: boolean }) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        logger.info("テストケースを生成中...");

        const response = await client.generateTests({
          specId,
          includeEdgeCases: options.edgeCases,
          includeDomainRules: options.domainRules,
        });

        displayGenerateTestsResult(response);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
