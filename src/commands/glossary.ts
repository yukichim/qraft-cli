import type { Command } from "commander";
import { QraftClient } from "../client";
import { loadConfig } from "../config";
import { formatList } from "../utils/format";
import * as logger from "../utils/logger";
import { dim } from "../utils/logger";

interface GlossaryTerm {
  term?: string;
  name?: string;
  definition?: string;
  description?: string;
  aliases?: string[];
  category?: string;
}

interface GlossaryResponse {
  data?: GlossaryTerm[];
  terms?: GlossaryTerm[];
  items?: GlossaryTerm[];
}

function extractTerms(response: unknown): GlossaryTerm[] {
  const res = response as GlossaryResponse;
  return res.data ?? res.terms ?? res.items ?? [];
}

function formatTerm(term: GlossaryTerm): string {
  const name = term.term ?? term.name ?? "-";
  const definition = term.definition ?? term.description ?? "-";
  const items: { label: string; value: string }[] = [
    { label: "定義", value: definition },
  ];

  if (term.aliases && term.aliases.length > 0) {
    items.push({ label: "別名", value: term.aliases.join(", ") });
  }
  if (term.category) {
    items.push({ label: "カテゴリ", value: term.category });
  }

  return `\n  📖 ${name}\n${formatList(items)}`;
}

export function registerGlossaryCommand(program: Command): void {
  program
    .command("glossary")
    .description("ドメイン用語集を表示します")
    .argument("[search]", "検索キーワード")
    .option("--category <cat>", "カテゴリでフィルタ")
    .action(
      async (
        search: string | undefined,
        options: { category?: string },
      ) => {
        try {
          const config = loadConfig();
          const client = new QraftClient(config);

          const response = await client.getGlossary({
            q: search,
            category: options.category,
          });

          const terms = extractTerms(response);

          if (terms.length === 0) {
            logger.info("用語が見つかりませんでした。");
            return;
          }

          for (const term of terms) {
            console.log(formatTerm(term));
          }

          console.log("");
          logger.info(
            `${terms.length} 件の用語を表示 ${dim("(qraft glossary --help で詳細)")}`,
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          logger.error(message);
          process.exitCode = 1;
        }
      },
    );
}
