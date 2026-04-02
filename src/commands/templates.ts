import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import * as logger from "../utils/logger";
import { dim } from "../utils/logger";
import { writeFileSync } from "node:fs";

interface TemplateSummary {
  name: string;
  displayName: string;
  displayNameEn?: string;
  description: string;
  industry: string;
  language: string;
  tags: string[];
  counts: {
    glossary: number;
    rules: number;
    entities: number;
    relations: number;
  };
}

interface ImportResult {
  template: string;
  dryRun: boolean;
  counts: { glossary: number; rules: number; entities: number; relations: number };
  skipped: { glossary: number; rules: number; entities: number; relations: number };
}

interface TemplateData {
  name: string;
  version: string;
  displayName: string;
  description: string;
  industry: string;
  content: {
    glossary: unknown[];
    rules: unknown[];
    entities: unknown[];
    relations: unknown[];
  };
}

function section(title: string): string {
  return `\n━━━ ${title} ━━━`;
}

function displayTemplateList(templates: TemplateSummary[]): void {
  if (templates.length === 0) {
    console.log("  テンプレートが見つかりません。");
    return;
  }

  for (const t of templates) {
    const counts = [
      `用語: ${t.counts.glossary}`,
      `ルール: ${t.counts.rules}`,
      `エンティティ: ${t.counts.entities}`,
      `リレーション: ${t.counts.relations}`,
    ].join(", ");
    console.log(`\n  📋 ${t.displayName} ${dim(`(${t.name})`)}`);
    console.log(`     ${t.description}`);
    console.log(`     業種: ${t.industry} | ${counts}`);
  }
}

function displayTemplateInfo(template: TemplateSummary): void {
  console.log(`\n📋 ${template.displayName} ${dim(`(${template.name})`)}`);
  console.log(`  ${template.description}`);
  console.log(section("基本情報"));
  console.log(`  業種: ${template.industry}`);
  console.log(`  言語: ${template.language}`);
  console.log(`  タグ: ${template.tags.join(", ")}`);
  console.log(section("コンテンツ"));
  console.log(`  用語: ${template.counts.glossary}件`);
  console.log(`  ルール: ${template.counts.rules}件`);
  console.log(`  エンティティ: ${template.counts.entities}件`);
  console.log(`  リレーション: ${template.counts.relations}件`);
}

function displayImportResult(result: ImportResult): void {
  const prefix = result.dryRun ? "🔍 ドライラン結果" : "✅ インポート完了";
  console.log(`\n${prefix}: ${result.template}`);

  const items = [
    { label: "用語", count: result.counts.glossary, skip: result.skipped.glossary },
    { label: "ルール", count: result.counts.rules, skip: result.skipped.rules },
    { label: "エンティティ", count: result.counts.entities, skip: result.skipped.entities },
    { label: "リレーション", count: result.counts.relations, skip: result.skipped.relations },
  ];

  for (const item of items) {
    const skipText = item.skip > 0 ? ` ${dim(`(スキップ: ${item.skip}件)`)}` : "";
    console.log(`  ${item.label}: ${item.count}件${skipText}`);
  }
}

export function registerTemplatesCommand(program: Command): void {
  const templates = program
    .command("templates")
    .description("ドメイン知識テンプレートを管理します");

  templates
    .command("list")
    .description("利用可能なテンプレートを一覧表示します")
    .option("--builtin", "ビルトインテンプレートのみ表示")
    .option("--industry <industry>", "業種でフィルタ (ecommerce, saas, fintech, healthcare)")
    .action(async (options: { builtin?: boolean; industry?: string }) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        const response = (await client.listTemplates({
          industry: options.industry,
        })) as { data: TemplateSummary[] };

        console.log("\n📚 ドメインテンプレート一覧");
        displayTemplateList(response.data);
        console.log("");
        logger.info(
          `テンプレートを表示 ${dim("(qraft templates import <name> でインポート)")}`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });

  templates
    .command("info")
    .description("テンプレートの詳細情報を表示します")
    .argument("<name>", "テンプレート名")
    .action(async (name: string) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        const response = (await client.listTemplates()) as {
          data: TemplateSummary[];
        };

        const template = response.data.find((t) => t.name === name);
        if (!template) {
          logger.error(`テンプレート "${name}" が見つかりません。`);
          process.exitCode = 1;
          return;
        }

        displayTemplateInfo(template);
        console.log("");
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });

  templates
    .command("import")
    .description("テンプレートをプロジェクトにインポートします")
    .argument("<name>", "インポートするテンプレート名")
    .option("--merge", "既存の項目をスキップしてマージ")
    .option("--dry-run", "実際にはインポートせず、結果のみ表示")
    .action(async (name: string, options: { merge?: boolean; dryRun?: boolean }) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        const response = (await client.importTemplate(name, {
          merge: options.merge,
          dryRun: options.dryRun,
        })) as { data: ImportResult };

        displayImportResult(response.data);
        console.log("");
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });

  templates
    .command("export")
    .description("プロジェクトのドメイン知識をテンプレートとしてエクスポートします")
    .requiredOption("--name <name>", "テンプレート名")
    .option("--output <file>", "出力先ファイルパス")
    .action(async (options: { name: string; output?: string }) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        const response = (await client.exportTemplate({
          name: options.name,
        })) as { data: TemplateData };

        const template = response.data;

        if (options.output) {
          writeFileSync(options.output, JSON.stringify(template, null, 2) + "\n", "utf-8");
          logger.success(`テンプレートを ${options.output} に保存しました`);
        } else {
          console.log(JSON.stringify(template, null, 2));
        }

        const c = template.content;
        console.log(`\n📦 エクスポート完了: ${template.name}`);
        console.log(`  用語: ${c.glossary.length} | ルール: ${c.rules.length} | エンティティ: ${c.entities.length} | リレーション: ${c.relations.length}`);
        console.log("");
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
