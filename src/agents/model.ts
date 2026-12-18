import { createXai } from "@ai-sdk/xai";
import { generateText } from "ai";
import { X_SEARCH_HANDLES } from "@/labels/x-accounts";

const PRIMARY_MODEL = "grok-4.7";
const FALLBACK_MODEL = "grok-4-1-fast-non-reasoning";

export interface GenerateRequest {
  system: string;
  prompt: string;
  reasoning: "low" | "medium";
  tools: boolean;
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
    abortSignal: AbortSignal.timeout(30_000),
    ...(request.tools
      ? {
          tools: {
            web_search: xai.tools.webSearch(),
            x_search: xai.tools.xSearch({ allowedXHandles: X_SEARCH_HANDLES }),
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

async function generateLive(request: GenerateRequest): Promise<string> {
  try {
    return await generateWithXai(request, PRIMARY_MODEL, true);
  } catch (error) {
    if (reasoningFailed(error)) {
      try {
        return await generateWithXai(request, PRIMARY_MODEL, false);
      } catch {
        return generateWithXai(request, FALLBACK_MODEL, false);
      }
    }
    return generateWithXai(request, FALLBACK_MODEL, false);
  }
}

export async function askModel<T>(options: {
  system: string;
  prompt: string;
  reasoning: "low" | "medium";
  tools: boolean;
  parse: (text: string) => T | null;
}): Promise<{ value: T | null; calls: number }> {
  if (!hasModelKey()) return { value: null, calls: 0 };
  const generate = generateOverride ?? generateLive;
  let calls = 0;
  let prompt = options.prompt;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let text = "";
    try {
      calls += 1;
      text = await generate({
        system: options.system,
        prompt,
        reasoning: options.reasoning,
        tools: options.tools,
      });
    } catch {
      return { value: null, calls };
    }
    const parsed = options.parse(text);
    if (parsed !== null) return { value: parsed, calls };
    prompt = `${options.prompt}\n\nThe previous response was not valid JSON for the schema. Return JSON only. No markdown.`;
  }
  return { value: null, calls };
}
