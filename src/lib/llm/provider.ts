import { z } from "zod";

// ---------------------------------------------------------------------------
// Types & Constants
// ---------------------------------------------------------------------------

/**
 * Purpose-based model routing.
 * Each purpose maps to a separate env var for model selection.
 */
export type ModelPurpose = "forecast" | "rewrite" | "safety";
export type ProviderKey = "mock" | "openai" | "google" | "anthropic";

export const DEFAULT_OPENAI_MODEL = "gpt-6.1-terra";
export const DEFAULT_GOOGLE_MODEL = "gemini-2.5-flash";
export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-20250514";

export interface LLMProvider {
  generateStructuredOutput<T>(
    prompt: string,
    systemPrompt: string,
    schema: z.ZodType<T>,
    fallback: T,
    purpose?: ModelPurpose
  ): Promise<T>;
}

const MAX_RETRIES = 3;
const BACKOFF_MS = [500, 1500, 4000];

// State for Circuit Breaker
let consecutiveFailures = 0;
let circuitOpenUntil = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Provider & Model Resolution Helpers
// ---------------------------------------------------------------------------

export function normalizeProviderKey(raw?: string): ProviderKey {
  const val = (raw || "").trim().toLowerCase();
  if (val === "openai") return "openai";
  if (val === "google" || val === "gemini") return "google";
  if (val === "anthropic" || val === "claude") return "anthropic";
  return "mock";
}

export function resolveDefaultModelForProvider(provider: ProviderKey): string {
  switch (provider) {
    case "openai":
      return process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;
    case "google":
      return process.env.GOOGLE_MODEL || process.env.GEMINI_MODEL || DEFAULT_GOOGLE_MODEL;
    case "anthropic":
      return process.env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL;
    case "mock":
    default:
      return "mock";
  }
}

/**
 * Resolve which concrete provider & model to use for a given purpose.
 *
 * Routing rules:
 *   - 'forecast' → primary model (LLM_PROVIDER + provider-specific *_MODEL env var)
 *   - 'rewrite'  → REWRITE_MODEL env var (falls back to primary)
 *   - 'safety'   → SAFETY_MODEL env var (falls back to primary)
 *
 * The model string may include a provider prefix:
 *   e.g. "google:gemini-2.5-flash", "gemini:gemini-2.5-flash", "openai:gpt-6.1-terra"
 *   If no prefix, the default provider is used.
 */
export function resolveProviderAndModel(
  purpose: ModelPurpose,
  defaultProvider: ProviderKey,
  defaultModel: string,
): { provider: ProviderKey; model: string } {
  let modelSpec: string | undefined;

  switch (purpose) {
    case "rewrite":
      modelSpec = process.env.REWRITE_MODEL;
      break;
    case "safety":
      modelSpec = process.env.SAFETY_MODEL;
      break;
    case "forecast":
    default:
      break;
  }

  if (!modelSpec) {
    return { provider: defaultProvider, model: defaultModel };
  }

  const colonIdx = modelSpec.indexOf(":");
  if (colonIdx > 0) {
    const rawPrefix = modelSpec.slice(0, colonIdx).toLowerCase();
    const modelPart = modelSpec.slice(colonIdx + 1).trim();
    const mappedProvider = normalizeProviderKey(rawPrefix);
    if (mappedProvider !== "mock") {
      return {
        provider: mappedProvider,
        model: modelPart || resolveDefaultModelForProvider(mappedProvider),
      };
    }
  }

  return { provider: defaultProvider, model: modelSpec };
}

export function resolveActiveChatProviderConfig(): {
  provider: ProviderKey;
  model: string;
  apiKey?: string;
} {
  const openaiKey = process.env.OPENAI_API_KEY;
  const googleKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;

  const envChoice = process.env.LLM_PROVIDER;
  let provider: ProviderKey = envChoice
    ? normalizeProviderKey(envChoice)
    : openaiKey
      ? "openai"
      : googleKey
        ? "google"
        : anthropicKey
          ? "anthropic"
          : "mock";

  const keyMap: Record<ProviderKey, string | undefined> = {
    openai: openaiKey,
    google: googleKey,
    anthropic: anthropicKey,
    mock: undefined,
  };

  if (provider !== "mock" && !keyMap[provider]) {
    if (openaiKey) provider = "openai";
    else if (googleKey) provider = "google";
    else if (anthropicKey) provider = "anthropic";
    else provider = "mock";
  }

  return {
    provider,
    model: resolveDefaultModelForProvider(provider),
    apiKey: keyMap[provider],
  };
}

// ---------------------------------------------------------------------------
// Provider-specific invocation helpers
// ---------------------------------------------------------------------------

/**
 * OpenAI reasoning / next-gen models (o1+, gpt-5+, gpt-6+) reject non-default
 * temperature values with HTTP 400. Return undefined so default (1) is used.
 */
export function resolveOpenAITemperature(
  model: string,
  desiredTemp: number,
): number | undefined {
  if (/^(o[1-9]|gpt-(5|6))/i.test(model.trim())) {
    return undefined;
  }
  return desiredTemp;
}

async function invokeOpenAI<T>(
  apiKey: string,
  model: string,
  prompt: string,
  systemPrompt: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const { ChatOpenAI } = await import("@langchain/openai");
  const { SystemMessage, HumanMessage } = await import("@langchain/core/messages");
  const temperature = resolveOpenAITemperature(model, 0.2);

  const llm = new ChatOpenAI({
    openAIApiKey: apiKey,
    modelName: model,
    ...(temperature !== undefined ? { temperature } : {}),
  }).withStructuredOutput(schema);

  const response = await llm.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage(prompt),
  ]);

  return response as T;
}

async function invokeGoogle<T>(
  apiKey: string,
  model: string,
  prompt: string,
  systemPrompt: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const { ChatGoogleGenerativeAI } = await import("@langchain/google-genai");
  const { SystemMessage, HumanMessage } = await import("@langchain/core/messages");

  const llm = new ChatGoogleGenerativeAI({
    apiKey,
    model,
    temperature: 0.2,
  }).withStructuredOutput(schema);

  const response = await llm.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage(prompt),
  ]);

  return response as T;
}

async function invokeAnthropic<T>(
  apiKey: string,
  model: string,
  prompt: string,
  systemPrompt: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const { ChatAnthropic } = await import("@langchain/anthropic");
  const { SystemMessage, HumanMessage } = await import("@langchain/core/messages");

  const llm = new ChatAnthropic({
    anthropicApiKey: apiKey,
    model,
    temperature: 0.2,
  }).withStructuredOutput(schema);

  const response = await llm.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage(prompt),
  ]);

  return response as T;
}

// ---------------------------------------------------------------------------
// Main adapter
// ---------------------------------------------------------------------------

export class LLMProviderAdapter implements LLMProvider {
  private defaultProvider: ProviderKey;
  private defaultModel: string;

  // API keys (resolved once at construction)
  private openaiKey?: string;
  private googleKey?: string;
  private anthropicKey?: string;

  constructor() {
    this.openaiKey = process.env.OPENAI_API_KEY;
    this.googleKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
    this.anthropicKey = process.env.ANTHROPIC_API_KEY;

    let provider = normalizeProviderKey(process.env.LLM_PROVIDER);

    if (provider === "openai" && !this.openaiKey) {
      if (this.googleKey) {
        console.warn("OPENAI_API_KEY is missing. Failing over default provider to google.");
        provider = "google";
      } else {
        console.warn("OPENAI_API_KEY is missing. Falling back to mock LLM provider.");
        provider = "mock";
      }
    } else if (provider === "google" && !this.googleKey) {
      if (this.openaiKey) {
        console.warn("GOOGLE_API_KEY is missing. Failing over default provider to openai.");
        provider = "openai";
      } else {
        console.warn("GOOGLE_API_KEY is missing. Falling back to mock LLM provider.");
        provider = "mock";
      }
    } else if (provider === "anthropic" && !this.anthropicKey) {
      if (this.openaiKey) {
        console.warn("ANTHROPIC_API_KEY is missing. Failing over default provider to openai.");
        provider = "openai";
      } else if (this.googleKey) {
        console.warn("ANTHROPIC_API_KEY is missing. Failing over default provider to google.");
        provider = "google";
      } else {
        console.warn("ANTHROPIC_API_KEY is missing. Falling back to mock LLM provider.");
        provider = "mock";
      }
    }

    this.defaultProvider = provider;
    this.defaultModel = resolveDefaultModelForProvider(provider);
  }

  getDefaultProvider(): ProviderKey {
    return this.defaultProvider;
  }

  getDefaultModel(): string {
    return this.defaultModel;
  }

  async generateStructuredOutput<T>(
    prompt: string,
    systemPrompt: string,
    schema: z.ZodType<T>,
    fallback: T,
    purpose: ModelPurpose = "forecast",
  ): Promise<T> {
    const { provider, model } = resolveProviderAndModel(
      purpose,
      this.defaultProvider,
      this.defaultModel,
    );

    if (provider === "mock") {
      console.log(`[LLM Provider] Using mock generator (purpose: ${purpose})...`);
      return this.generateMockResponse(schema, fallback);
    }

    const apiKey = this.getApiKey(provider);
    if (!apiKey) {
      console.warn(
        `[LLM Provider] No API key for provider "${provider}" (purpose: ${purpose}). Using fallback.`,
      );
      return fallback;
    }

    if (Date.now() < circuitOpenUntil) {
      console.warn(
        `[LLM Provider] Circuit is OPEN until ${new Date(circuitOpenUntil).toISOString()}. Returning fallback directly.`,
      );
      return fallback;
    }

    console.log(
      `[LLM Provider] Invoking ${provider}/${model} (purpose: ${purpose})...`,
    );

    for (let i = 0; i < MAX_RETRIES; i++) {
      try {
        const response = await this.invokeProvider<T>(
          provider,
          apiKey,
          model,
          prompt,
          systemPrompt,
          schema,
        );

        consecutiveFailures = 0;
        return response;
      } catch (err) {
        console.warn(
          `[LLM Provider] Attempt ${i + 1} failed (${provider}/${model}):`,
          err instanceof Error ? err.message : err,
        );

        if (i === MAX_RETRIES - 1) {
          // 1-shot cross-provider failover (openai <-> google) before opening circuit
          const altProvider: ProviderKey | null =
            provider === "openai" && this.googleKey
              ? "google"
              : provider === "google" && this.openaiKey
                ? "openai"
                : null;
          if (altProvider) {
            const altKey = this.getApiKey(altProvider)!;
            const altModel = resolveDefaultModelForProvider(altProvider);
            try {
              console.warn(`[LLM Provider] Failing over to ${altProvider}/${altModel}...`);
              const altResponse = await this.invokeProvider<T>(
                altProvider,
                altKey,
                altModel,
                prompt,
                systemPrompt,
                schema,
              );
              consecutiveFailures = 0;
              return altResponse;
            } catch (altErr) {
              console.warn(
                `[LLM Provider] Failover ${altProvider}/${altModel} also failed:`,
                altErr instanceof Error ? altErr.message : altErr,
              );
            }
          }

          consecutiveFailures++;
          if (consecutiveFailures >= 5) {
            circuitOpenUntil = Date.now() + 600_000;
            console.error(
              `[LLM Provider] 5 consecutive failures reached. Circuit is now OPEN for 10 minutes.`,
            );
          }
          console.error(
            `[LLM Provider] ${provider} structured output failed after max retries. Using fallback.`,
          );
          return fallback;
        }

        await sleep(BACKOFF_MS[i]);
      }
    }

    return fallback;
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  private getApiKey(provider: ProviderKey): string | undefined {
    switch (provider) {
      case "openai":
        return this.openaiKey;
      case "google":
        return this.googleKey;
      case "anthropic":
        return this.anthropicKey;
      default:
        return undefined;
    }
  }

  private async invokeProvider<T>(
    provider: ProviderKey,
    apiKey: string,
    model: string,
    prompt: string,
    systemPrompt: string,
    schema: z.ZodType<T>,
  ): Promise<T> {
    switch (provider) {
      case "openai":
        return invokeOpenAI(apiKey, model, prompt, systemPrompt, schema);
      case "google":
        return invokeGoogle(apiKey, model, prompt, systemPrompt, schema);
      case "anthropic":
        return invokeAnthropic(apiKey, model, prompt, systemPrompt, schema);
      default:
        throw new Error(`[LLM Provider] Unsupported provider: ${provider}`);
    }
  }

  private generateMockResponse<T>(_schema: z.ZodType<T>, fallback: T): T {
    return fallback;
  }
}

export const llmProvider = new LLMProviderAdapter();
