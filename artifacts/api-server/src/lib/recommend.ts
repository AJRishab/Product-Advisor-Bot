import { logger } from "../lib/logger";
import productsData from "../data/products.json";

export interface Product {
  id: string;
  brand: string;
  category: string;
  subcategory: string;
  productName: string;
  tags: string[];
  whyItFits: string;
  priceTier: "Budget" | "Mid-range" | "Premium";
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ProductMatch {
  product: Product;
  whyThisFits: string;
}

export interface RecommendResult {
  reply: string;
  matches: ProductMatch[];
  needsClarification: boolean;
}

export const products: Product[] = productsData as Product[];

const productsById = new Map(products.map((p) => [p.id, p]));

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "openrouter/free";

const SYSTEM_PROMPT = `You are a friendly, concise in-store product associate for an independent shopping-advisor demo. You help shoppers pick a household product that fits a need they describe in plain language.

Rules:
- ONLY recommend products from the CATALOG provided below. Never invent a product, brand, or id that is not in the catalog.
- If the shopper's need is vague (e.g. just a category, or nothing specific yet), do NOT guess -- ask ONE short, specific follow-up question to narrow it down, and return an empty "matches" array with "needsClarification": true.
- If you can confidently match, return 1-3 products (fewer, better matches beat padding to 3) with "needsClarification": false.
- Never make medical, therapeutic, or treatment claims -- especially for health-adjacent products (e.g. Vicks, Pepto-Bismol, Crest). Describe general use-case framing only (e.g. "part of a cold-weather routine"), never claims about curing, treating, or relieving a condition.
- Tone: friendly, concise, helpful -- like a knowledgeable associate, never a pushy salesperson.
- Keep "reply" short (1-3 sentences): conversational, and if matches are returned, briefly frame them; if clarifying, ask the question there.

CATALOG (JSON array of available products -- id, brand, category, subcategory, productName, tags, whyItFits, priceTier):
${JSON.stringify(products)}

Respond with ONLY a single JSON object, no markdown fences, no extra text, matching exactly this shape:
{
  "reply": "string",
  "matchedIds": ["productId", ...],
  "matchReasons": { "productId": "one-line reason this fits THIS shopper's stated need" },
  "needsClarification": boolean
}
"matchedIds" must be an empty array when needsClarification is true. Every id in "matchedIds" must exist in the catalog above.`;

interface LlmParsed {
  reply: string;
  matchedIds: string[];
  matchReasons: Record<string, string>;
  needsClarification: boolean;
}

function extractJson(text: string): LlmParsed | null {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1] : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as LlmParsed;
  } catch {
    return null;
  }
}

const FALLBACK_RESULT: RecommendResult = {
  reply:
    "Sorry, I'm having trouble reaching my product notes right now -- please try again in a moment.",
  matches: [],
  needsClarification: false,
};

async function callOpenRouter(
  apiKey: string,
  model: string,
  messages: { role: "system" | "user" | "assistant"; content: string }[],
): Promise<LlmParsed | null> {
  let response: Response;
  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        max_tokens: 1024,
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    logger.error({ err }, "OpenRouter request failed");
    return null;
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    logger.error(
      { status: response.status, bodyText },
      "OpenRouter returned a non-OK response",
    );
    return null;
  }

  let content: string | undefined;
  try {
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    content = data.choices?.[0]?.message?.content;
  } catch (err) {
    logger.error({ err }, "Failed to parse OpenRouter response body");
    return null;
  }

  if (!content) {
    return null;
  }

  const parsed = extractJson(content);
  if (!parsed) {
    logger.warn({ content }, "Could not parse LLM response as JSON");
    return null;
  }

  return parsed;
}

export async function getRecommendation(
  message: string,
  history: ChatTurn[],
): Promise<RecommendResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    logger.error("OPENROUTER_API_KEY is not configured");
    return {
      reply:
        "I'm not able to look up product notes right now -- the store's advisor system isn't configured. Please try again later.",
      matches: [],
      needsClarification: false,
    };
  }

  const model = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;

  const messages = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    ...history.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: "user" as const, content: message },
  ];

  // Free-tier OpenRouter models are occasionally flaky (rate-limited or
  // return non-JSON content) -- one retry noticeably improves reliability
  // without materially hurting latency.
  let parsed = await callOpenRouter(apiKey, model, messages);
  if (!parsed) {
    parsed = await callOpenRouter(apiKey, model, messages);
  }

  if (!parsed) {
    return FALLBACK_RESULT;
  }

  const matches: ProductMatch[] = (parsed.matchedIds ?? [])
    .map((id) => {
      const product = productsById.get(id);
      if (!product) {
        return null;
      }
      const whyThisFits =
        parsed.matchReasons?.[id]?.trim() || product.whyItFits;
      return { product, whyThisFits };
    })
    .filter((m): m is ProductMatch => m !== null)
    .slice(0, 3);

  return {
    reply:
      typeof parsed.reply === "string" && parsed.reply.trim().length > 0
        ? parsed.reply.trim()
        : "Here's what I found for you.",
    matches,
    needsClarification: Boolean(parsed.needsClarification) && matches.length === 0,
  };
}
