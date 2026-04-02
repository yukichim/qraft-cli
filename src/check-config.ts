import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface RuleConfig {
  level: "warn" | "error" | "off";
  allowedStatuses?: string[];
  minPercent?: number;
  minScore?: number;
}

export interface CheckConfig {
  version: 1;
  rules: {
    "spec-required": RuleConfig;
    "spec-approved": RuleConfig;
    "test-coverage": RuleConfig;
    "domain-rules": RuleConfig;
    "health-score": RuleConfig;
  };
  ignore?: { paths?: string[] };
}

const DEFAULT_CONFIG: CheckConfig = {
  version: 1,
  rules: {
    "spec-required": { level: "warn" },
    "spec-approved": {
      level: "warn",
      allowedStatuses: ["approved", "review"],
    },
    "test-coverage": { level: "error", minPercent: 70 },
    "domain-rules": { level: "error" },
    "health-score": { level: "off", minScore: 60 },
  },
  ignore: {
    paths: ["docs/**", "*.md", "*.config.*", ".github/**"],
  },
};

export function getDefaultConfig(): CheckConfig {
  return structuredClone(DEFAULT_CONFIG);
}

export function loadCheckConfig(configPath?: string): CheckConfig {
  const path = configPath ?? join(process.cwd(), ".qraft", "check.json");

  if (!existsSync(path)) {
    return getDefaultConfig();
  }

  const raw = readFileSync(path, "utf-8");
  const parsed = JSON.parse(raw) as Partial<CheckConfig>;

  // Merge with defaults
  const config = getDefaultConfig();
  if (parsed.rules) {
    for (const [key, value] of Object.entries(parsed.rules)) {
      if (key in config.rules) {
        config.rules[key as keyof CheckConfig["rules"]] = {
          ...config.rules[key as keyof CheckConfig["rules"]],
          ...value,
        };
      }
    }
  }
  if (parsed.ignore) {
    config.ignore = parsed.ignore;
  }

  return config;
}
