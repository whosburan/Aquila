import { z } from "zod";

export const chainSchema = z.enum(["ethereum", "arbitrum", "base"]);

export const agentNameSchema = z.enum([
  "orchestrator",
  "tracer",
  "bridge-hunter",
  "labeler",
  "osint",
  "analyst",
  "fact-checker",
]);

export const evidenceSchema = z.object({
  type: z.enum(["tx", "url"]),
  ref: z.string().min(1),
  quote: z.string().optional(),
  date: z.string().optional(),
  sourceType: z.enum(["news", "official", "researcher", "forum", "other"]).optional(),
});

export const caseNodeSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["wallet", "contract", "entity", "tx", "article", "post", "note"]),
  chain: chainSchema.optional(),
  address: z.string().optional(),
  title: z.string().min(1),
  label: z
    .object({
      name: z.string(),
      category: z.enum(["exchange", "bridge", "mixer", "defi", "sanctioned", "exploiter", "other"]),
      source: z.string().url(),
    })
    .optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
  addedBy: agentNameSchema,
  createdAt: z.string(),
  pinned: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

export const caseEdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  kind: z.enum(["transfer", "claim", "inference"]),
  amount: z
    .object({
      value: z.string(),
      token: z.string(),
      usd: z.number().optional(),
    })
    .optional(),
  time: z.string().optional(),
  evidence: z.array(evidenceSchema).min(1),
  confidence: z.number().min(0).max(1).optional(),
  status: z.enum(["proposed", "confirmed", "rejected", "downgraded"]),
  addedBy: agentNameSchema,
});

export const caseNotesSchema = z.object({
  summary: z.string(),
  timeline: z.array(
    z.object({
      time: z.string(),
      event: z.string(),
      evidence: z.array(evidenceSchema).min(1),
    }),
  ),
  patterns: z.array(
    z.object({
      name: z.string(),
      nodes: z.array(z.string()),
      evidence: z.array(evidenceSchema).min(1),
    }),
  ),
  openQuestions: z.array(z.string()),
});

export const agentEventSchema = z.object({
  at: z.string(),
  agent: agentNameSchema,
  action: z.string(),
  detail: z.string().optional(),
  busy: z.boolean().optional(),
  progress: z.object({ done: z.number(), total: z.number() }).optional(),
  refs: z.array(z.string()).optional(),
});

export const caseSchema = z.object({
  id: z.string(),
  seed: z.object({
    address: z.string(),
    chains: z.array(chainSchema),
    depth: z.number().int().min(1).max(2),
  }),
  nodes: z.array(caseNodeSchema),
  edges: z.array(caseEdgeSchema),
  notes: caseNotesSchema.optional(),
  log: z.array(agentEventSchema),
  fingerprint: z.string().optional(),
  apiCalls: z.number().optional(),
});

export const osintFindingSchema = z.object({
  about: z.string(),
  claim: z.string(),
  url: z.string().url(),
  quote: z.string(),
  date: z.string().nullable(),
  sourceType: z.enum(["news", "official", "researcher", "forum", "other"]),
});

export const factCheckVerdictSchema = z.object({
  id: z.string(),
  verdict: z.enum(["keep", "downgrade", "remove"]),
  reason: z.string(),
});

export const osintFindingsSchema = z.array(osintFindingSchema);
export const factCheckVerdictsSchema = z.array(factCheckVerdictSchema);
