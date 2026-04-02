import type { QraftConfig } from "./config";

export interface SpecsParams {
  page?: number;
  limit?: number;
  type?: string;
  status?: string;
  q?: string;
}

export interface GlossaryParams {
  q?: string;
  category?: string;
}

export interface DomainContextParams {
  name: string;
  depth?: number;
}

export interface TestResult {
  testName: string;
  status: "pass" | "fail" | "skip" | "error";
  durationMs: number;
  errorMessage?: string;
}

export interface TestRunPayload {
  suiteId: string;
  triggeredBy: string;
  githubRunId?: string;
  results: TestResult[];
}

export interface TraceabilityParams {
  specId?: string;
  suiteId?: string;
}

export interface GenerateTestsParams {
  specId: string;
  includeEdgeCases?: boolean;
  includeDomainRules?: boolean;
}

export interface SddCheckParams {
  rules?: Record<string, { level?: string; allowedStatuses?: string[]; minPercent?: number; minScore?: number }>;
  strict?: boolean;
}

export class QraftClient {
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly projectId: string;

  constructor(config: QraftConfig) {
    this.apiUrl = config.apiUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.projectId = config.projectId;
  }

  private buildUrl(path: string, params?: Record<string, string>): string {
    const url = new URL(
      `/api/v1/projects/${this.projectId}${path}`,
      this.apiUrl,
    );
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== "") {
          url.searchParams.set(key, value);
        }
      }
    }
    return url.toString();
  }

  private async request<T>(url: string, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `API エラー (${res.status}): ${res.statusText}${body ? ` — ${body}` : ""}`,
      );
    }

    return res.json() as Promise<T>;
  }

  async getSpecs(params?: SpecsParams): Promise<unknown> {
    const query: Record<string, string> = {};
    if (params?.page !== undefined) query["page"] = String(params.page);
    if (params?.limit !== undefined) query["limit"] = String(params.limit);
    if (params?.type) query["type"] = params.type;
    if (params?.status) query["status"] = params.status;
    if (params?.q) query["q"] = params.q;

    return this.request(this.buildUrl("/specs", query));
  }

  async getGlossary(params?: GlossaryParams): Promise<unknown> {
    const query: Record<string, string> = {};
    if (params?.q) query["q"] = params.q;
    if (params?.category) query["category"] = params.category;

    return this.request(this.buildUrl("/domains/glossary", query));
  }

  async getDomainContext(params: DomainContextParams): Promise<unknown> {
    const query: Record<string, string> = { name: params.name };
    if (params.depth !== undefined) query["depth"] = String(params.depth);
    return this.request(this.buildUrl("/domains/context", query));
  }

  async postTestResults(data: TestRunPayload): Promise<unknown> {
    return this.request(this.buildUrl("/tests/runs"), {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getTraceability(params: TraceabilityParams): Promise<unknown> {
    const query: Record<string, string> = {};
    if (params.specId) query["specId"] = params.specId;
    if (params.suiteId) query["suiteId"] = params.suiteId;
    return this.request(this.buildUrl("/traceability", query));
  }

  async generateTests(params: GenerateTestsParams): Promise<unknown> {
    return this.request(
      this.buildUrl(`/specs/${params.specId}/generate-tests`),
      {
        method: "POST",
        body: JSON.stringify({
          includeEdgeCases: params.includeEdgeCases ?? true,
          includeDomainRules: params.includeDomainRules ?? true,
        }),
      },
    );
  }

  async getProjectHealth(params?: {
    detailed?: boolean;
  }): Promise<unknown> {
    const query: Record<string, string> = {};
    if (params?.detailed) query["detailed"] = "true";
    return this.request(this.buildUrl("/health", query));
  }

  async runSddCheck(params: SddCheckParams): Promise<unknown> {
    return this.request(this.buildUrl("/check"), {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  // ─── Templates ──────────────────────────────────────────────────

  async listTemplates(options?: {
    industry?: string;
    language?: string;
  }): Promise<unknown> {
    const query: Record<string, string> = {};
    if (options?.industry) query["industry"] = options.industry;
    if (options?.language) query["language"] = options.language;

    const url = new URL(`/api/v1/templates`, this.apiUrl);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
    return this.request(url.toString());
  }

  async importTemplate(
    templateName: string,
    options?: { merge?: boolean; dryRun?: boolean },
  ): Promise<unknown> {
    return this.request(this.buildUrl("/templates/import"), {
      method: "POST",
      body: JSON.stringify({
        templateName,
        merge: options?.merge ?? false,
        dryRun: options?.dryRun ?? false,
      }),
    });
  }

  async exportTemplate(options: {
    name: string;
    version?: string;
    description?: string;
    industry?: string;
  }): Promise<unknown> {
    return this.request(this.buildUrl("/templates/export"), {
      method: "POST",
      body: JSON.stringify(options),
    });
  }
}
