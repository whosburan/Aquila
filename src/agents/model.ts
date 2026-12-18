import { createXai } from "@ai-sdk/xai";
import { generateText } from "ai";
import { X_SEARCH_HANDLES } from "@/labels/x-accounts";

const PRIMARY_MODEL = "grok-4.7";
const FALLBACK_MODEL = "grok-4.20-0309-non-reasoning";

export interface GenerateRequest {
  system: string;
  prompt: string;
  reasoning: "low" | "medium";
  /** Which xAI search the model may use. One per call, so a failed one doesn't cost the other. */
  tools: "web" | "x" | false;
  /** Limits X search to posts from around the incident. */
  dates?: { from: string; to: string };
  timeoutMs?: number;
}

type GenerateFn = (request: GenerateRequest) => Promise<string>;

let generateOverride: GenerateFn | null = null;

export function hasModelKey(): boolean {
  return Boolean(process.env.XAI_API_KEY) || generateOverride !== null;
}

export function _setGenerateForTests(fn: GenerateFn | null): void {
  generateOverride = fn;
}

export const AGENT_SYSTEM = `You are part of Aquila, a crypto investigation tool. Rules:
- Only state what you can back with a tx hash or a URL. Attach it.
- Mark every link as fact (onchain transfer), claim (a public source said it), or inference (a guess with confidence 0-1).
- Entities only: exchanges, protocols, bridges, mixers, sanctioned entities, and publicly reported actors.
- Never collect or output a home address, family detail, phone number, employer, or any other private fact about a person.
- If a source names a private individual, the card title is "named in source" and the only identity is the URL. Do not copy the person's name.
- Be brief. Output only the JSON you are asked for.`;

function reasoningFailed(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /reasoning/i.test(message);
}

async function generateWithXai(request: GenerateRequest, modelId: string, reasoning: boolean): Promise<string> {
  const xai = createXai({ apiKey: process.env.XAI_API_KEY });
  const result = await generateText({
    model: xai.responses(modelId),
    system: request.system,
    prompt: request.prompt,
    maxRetries: 0,
    maxOutputTokens: 4000,
    abortSignal: AbortSignal.timeout(request.timeoutMs ?? 40_000),
    ...(request.tools === "web" ? { tools: { web_search: xai.tools.webSearch() } } : {}),
    ...(request.tools === "x"
      ? {
          tools: {
            x_search: xai.tools.xSearch({
              allowedXHandles: X_SEARCH_HANDLES,
              ...(request.dates ? { fromDate: request.dates.from, toDate: request.dates.to } : {}),
            }),
          },
        }
      : {}),
    ...(reasoning
      ? {
          providerOptions: {
            xai: { reasoningEffort: request.reasoning },
          },
        }
      : {}),
  });
  return result.text;
}

const statusOf = (error: unknown) => Number((error as { statusCode?: unknown } | null)?.statusCode) || 0;

/** What went wrong, in words an investigator can act on. Never includes the key. */
export function describeModelError(error: unknown): string {
  const status = statusOf(error);
  if (status === 402) return "xAI account has no credit left (HTTP 402)";
  if (status === 401 || status === 403) return `xAI refused the key (HTTP ${status})`;
  if (status === 429) return "xAI rate limit reached (HTTP 429)";
  if (status >= 500) return `xAI is having problems (HTTP ${status})`;
  if (error instanceof Error && /abort|timeout/i.test(`${error.name} ${error.message}`)) return "xAI took too long to answer";
  return status ? `xAI request failed (HTTP ${status})` : "xAI could not be reached";
}

async function generateLive(request: GenerateRequest): Promise<string> {
  try {
    return await generateWithXai(request, PRIMARY_MODEL, true);
  } catch (error) {
    // Another model can't help with billing, a bad key, or a search that ran out of time.
    if ([401, 402, 403, 429].includes(statusOf(error)) || statusOf(error) === 0) throw error;
    if (reasoningFailed(error)) return generateWithXai(request, PRIMARY_MODEL, false);
    return generateWithXai(request, FALLBACK_MODEL, false);
  }
}

export async function askModel<T>(options: GenerateRequest & { parse: (text: string) => T | null }): Promise<{
  value: T | null;
  calls: number;
  error?: string;
}> {
  if (!hasModelKey()) return { value: null, calls: 0, error: "XAI_API_KEY is unset" };
  const generate = generateOverride ?? generateLive;
  const { parse, ...request } = options;
  let calls = 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let text = "";
    try {
      calls += 1;
      text = await generate(
        attempt === 0
          ? request
          : {
              ...request,
              prompt: `${request.prompt}\n\nThe previous response was not valid JSON for the schema. Return JSON only. No markdown.`,
            },
      );
    } catch (error) {
      return { value: null, calls, error: describeModelError(error) };
    }
    const parsed = parse(text);
    if (parsed !== null) return { value: parsed, calls };
  }
  return { value: null, calls, error: "the model did not return usable JSON" };
}
