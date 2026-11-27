import { z } from 'zod'

export const OverviewQuerySchema = z
  .object({
    refresh: z.enum(['0', '1', 'true', 'false']).optional(),
  })
  .strict()

export const IdentitiesQuerySchema = z
  .object({
    q: z.string().max(100).optional(),
  })
  .strict()

export const AgentPromptBodySchema = z
  .object({
    prompt: z.string().trim().min(1, 'Prompt is required').max(500, 'Prompt max 500 characters'),
  })
  .strict()

export const ChangeSchema = z
  .object({
    type: z.enum(['ENV_DEFAULT', 'SEGMENT_OVERRIDE']),
    featureId: z.number().int().positive(),
    envApiKey: z.string().min(1).max(120),
    enabled: z.boolean(),
    segmentId: z.number().int().positive().nullable(),
    rolloutPercentage: z.number().int().min(0).max(100),
  })
  .strict()

export const SimulateBodySchema = z
  .object({
    envApiKey: z.string().min(1).max(120),
    featureId: z.number().int().positive(),
    proposedEnabled: z.boolean(),
    segmentId: z.number().int().positive().nullable().optional().default(null),
    rolloutPercentage: z.number().int().min(0).max(100).optional().default(100),
  })
  .strict()

export const AiReviewBodySchema = SimulateBodySchema

export const TraceBodySchema = z
  .object({
    userId: z.string().min(1).max(64),
    featureName: z.string().min(1).max(120).optional(),
    envApiKey: z.string().min(1).max(120).optional(),
  })
  .strict()

export const TraceExplainBodySchema = z
  .object({
    userId: z.string().min(1).max(64),
    featureName: z.string().min(1).max(120),
    envApiKey: z.string().min(1).max(120).optional(),
  })
  .strict()

export const ProposalCreateBodySchema = z
  .object({
    envApiKey: z.string().min(1).max(120),
    featureId: z.number().int().positive(),
    change: ChangeSchema,
  })
  .strict()

export const ProposalIdParamSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict()

export const EmptyBodySchema = z.object({}).strict().optional()
