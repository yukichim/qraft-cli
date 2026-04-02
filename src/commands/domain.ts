import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import * as logger from "../utils/logger";
import { dim } from "../utils/logger";

interface EntityInfo {
  name?: string;
  description?: string;
  attributes?: { name: string; type: string }[];
}

interface Relation {
  type?: string;
  target?: string;
  targetName?: string;
  description?: string;
}

interface GlossaryTerm {
  term?: string;
  name?: string;
  definition?: string;
  description?: string;
  category?: string;
}

interface DomainRule {
  name?: string;
  title?: string;
  description?: string;
}

interface RelatedSpec {
  title?: string;
  status?: string;
  testSuite?: string;
}

interface DomainContextResponse {
  entity?: EntityInfo;
  relations?: Relation[];
  glossary?: GlossaryTerm[];
  rules?: DomainRule[];
  specs?: RelatedSpec[];
  summary?: {
    entities?: number;
    terms?: number;
    rules?: number;
    specs?: number;
    tests?: number;
  };
}

function section(title: string): string {
  return `\n━━━ ${title} ━━━`;
}

function formatEntity(entity: EntityInfo): string {
  const name = entity.name ?? "-";
  const desc = entity.description ?? "";
  const lines: string[] = [`  ${name}${desc ? ` — ${desc}` : ""}`];

  if (entity.attributes && entity.attributes.length > 0) {
    const attrs = entity.attributes
      .map((a) => `${a.name} (${a.type})`)
      .join(", ");
    lines.push(`  属性: ${attrs}`);
  }

  return lines.join("\n");
}

function formatRelations(relations: Relation[]): string {
  return relations
    .map((r) => {
      const type = r.type ?? "related";
      const target = r.targetName ?? r.target ?? "-";
      const desc = r.description ? ` — ${r.description}` : "";
      return `  ${type} → ${target}${desc}`;
    })
    .join("\n");
}

function formatGlossary(terms: GlossaryTerm[]): string {
  return terms
    .map((t) => {
      const name = t.term ?? t.name ?? "-";
      const def = t.definition ?? t.description ?? "";
      const cat = t.category ? ` (カテゴリ: ${t.category})` : "";
      return `  ${name}: ${def}${cat}`;
    })
    .join("\n");
}

function formatRules(rules: DomainRule[]): string {
  return rules
    .map((r) => {
      const name = r.name ?? r.title ?? "-";
      const desc = r.description ? `: ${r.description}` : "";
      return `  ${name}${desc}`;
    })
    .join("\n");
}

function formatSpecs(specs: RelatedSpec[]): string {
  return specs
    .map((s) => {
      const title = s.title ?? "-";
      const status = s.status ? ` [${s.status}]` : "";
      const test = s.testSuite ? ` — テスト: ${s.testSuite}` : "";
      return `  ${title}${status}${test}`;
    })
    .join("\n");
}

function displayContext(name: string, response: unknown): void {
  const ctx = response as DomainContextResponse;

  console.log(`\n🧠 ドメインコンテキスト: ${name}`);

  console.log(section("エンティティ"));
  if (ctx.entity) {
    console.log(formatEntity(ctx.entity));
  } else {
    console.log("  （なし）");
  }

  console.log(section("関連エンティティ"));
  if (ctx.relations && ctx.relations.length > 0) {
    console.log(formatRelations(ctx.relations));
  } else {
    console.log("  （なし）");
  }

  console.log(section("用語集"));
  if (ctx.glossary && ctx.glossary.length > 0) {
    console.log(formatGlossary(ctx.glossary));
  } else {
    console.log("  （なし）");
  }

  console.log(section("ドメインルール"));
  if (ctx.rules && ctx.rules.length > 0) {
    console.log(formatRules(ctx.rules));
  } else {
    console.log("  （なし）");
  }

  console.log(section("関連仕様書"));
  if (ctx.specs && ctx.specs.length > 0) {
    console.log(formatSpecs(ctx.specs));
  } else {
    console.log("  （なし）");
  }

  if (ctx.summary) {
    const s = ctx.summary;
    console.log(section("影響範囲サマリー"));
    const parts = [
      `エンティティ: ${s.entities ?? 0}件`,
      `用語: ${s.terms ?? 0}件`,
      `ルール: ${s.rules ?? 0}件`,
      `仕様: ${s.specs ?? 0}件`,
      `テスト: ${s.tests ?? 0}件`,
    ];
    console.log(`  ${parts.join(" | ")}`);
  }

  console.log("");
  logger.info(
    `ドメインコンテキストを表示 ${dim("(qraft domain context --help で詳細)")}`,
  );
}

export function registerDomainCommand(program: Command): void {
  const domain = program
    .command("domain")
    .description("ドメイン知識を管理・参照します");

  domain
    .command("context")
    .description("エンティティ・用語のドメインコンテキストを取得します")
    .argument("<name>", "エンティティまたは用語の名前")
    .option("--depth <n>", "関連の探索深度", "1")
    .action(async (name: string, options: { depth: string }) => {
      try {
        const config = loadConfig();
        const client = new QraftClient(config);

        const depth = parseInt(options.depth, 10);
        const response = await client.getDomainContext({ name, depth });

        displayContext(name, response);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
