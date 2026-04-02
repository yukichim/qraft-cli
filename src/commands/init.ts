import { createInterface } from "node:readline/promises";
import type { Command } from "commander";
import { QraftClient } from "../client";
import { getConfigPath, saveConfig } from "../config";
import type { QraftConfig } from "../config";
import * as logger from "../utils/logger";

async function prompt(
  rl: ReturnType<typeof createInterface>,
  message: string,
  defaultValue?: string,
): Promise<string> {
  const suffix = defaultValue ? ` (${defaultValue})` : "";
  const answer = await rl.question(`${message}${suffix}: `);
  return answer.trim() || defaultValue || "";
}

async function runInit(): Promise<void> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    logger.info("Qraft の初期設定を行います\n");

    const apiUrl = await prompt(rl, "API URL", "http://localhost:3000");
    const apiKey = await prompt(rl, "API Key");
    const projectId = await prompt(rl, "Project ID");

    if (!apiKey) {
      logger.error("API Key は必須です。");
      process.exitCode = 1;
      return;
    }
    if (!projectId) {
      logger.error("Project ID は必須です。");
      process.exitCode = 1;
      return;
    }

    const config: QraftConfig = { apiUrl, apiKey, projectId };

    logger.info("接続を検証しています...");

    const client = new QraftClient(config);
    try {
      await client.getSpecs({ limit: 1 });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`接続に失敗しました: ${message}`);
      process.exitCode = 1;
      return;
    }

    saveConfig(config);

    console.log("");
    logger.success("Qraft の設定が完了しました");
    logger.info(`設定ファイル: ${getConfigPath()}`);
  } finally {
    rl.close();
  }
}

export function registerInitCommand(program: Command): void {
  program
    .command("init")
    .description("Qraft の初期設定を行います")
    .action(async () => {
      try {
        await runInit();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.error(message);
        process.exitCode = 1;
      }
    });
}
