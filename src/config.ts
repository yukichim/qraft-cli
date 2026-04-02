import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface QraftConfig {
  apiUrl: string;
  apiKey: string;
  projectId: string;
}

export function getConfigPath(): string {
  return join(homedir(), ".qraft", "config.json");
}

export function loadConfig(): QraftConfig {
  const envUrl = process.env["QRAFT_API_URL"];
  const envKey = process.env["QRAFT_API_KEY"];
  const envProject = process.env["QRAFT_PROJECT_ID"];

  if (envUrl && envKey && envProject) {
    return { apiUrl: envUrl, apiKey: envKey, projectId: envProject };
  }

  const configPath = getConfigPath();
  if (!existsSync(configPath)) {
    throw new Error(
      "設定ファイルが見つかりません。先に `qraft init` を実行してください。",
    );
  }

  const raw = readFileSync(configPath, "utf-8");
  const parsed = JSON.parse(raw) as Partial<QraftConfig>;

  const config: QraftConfig = {
    apiUrl: envUrl ?? parsed.apiUrl ?? "",
    apiKey: envKey ?? parsed.apiKey ?? "",
    projectId: envProject ?? parsed.projectId ?? "",
  };

  if (!config.apiUrl || !config.apiKey || !config.projectId) {
    throw new Error(
      "設定が不完全です。`qraft init` を再実行してください。",
    );
  }

  return config;
}

export function saveConfig(config: QraftConfig): void {
  const configPath = getConfigPath();
  const dir = dirname(configPath);

  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf-8");
}
