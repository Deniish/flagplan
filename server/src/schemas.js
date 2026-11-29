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

export const LoginBodySchema = z
  .object({
    username: z.string().trim().min(1, 'Username is required').max(120),
    adminPin: z.string().min(1, 'Admin PIN is required').max(120),
  })
  .strict()

function isAllowedFlagsmithUrl(urlStr) {
  try {
    const u = new URL(urlStr)
    if (u.protocol === 'https:') return true
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export const RegisterBodySchema = z
  .object({
    flagsmithToken: z.string().trim().min(4, 'Flagsmith management API token is required').max(256),
    flagsmithApiUrl: z
      .string()
      .trim()
      .url('Flagsmith API URL must be a valid URL')
      .max(256)
      .refine(
        isAllowedFlagsmithUrl,
        'API URL must use HTTPS (or http://127.0.0.1 / http://localhost)',
      ),
    projectName: z.string().trim().min(1, 'Project name is required').max(120),
    geminiKey: z.string().trim().max(256).optional().default(''),
    adminPin: z.string().min(4, 'Admin PIN must be at least 4 characters').max(120),
    confirmAdminPin: z.string().min(1, 'Please confirm Admin PIN').max(120),
    demoMode: z.boolean().optional().default(false),
    host: z.string().trim().min(1).max(120).optional().default('127.0.0.1'),
    port: z.coerce.number().int().min(1).max(65535).optional().default(8787),
    seedStarter: z.boolean().optional().default(false),
  })
  .strict()
  .refine((d) => d.adminPin === d.confirmAdminPin, {
    message: 'Admin PIN and Confirm Admin PIN must match.',
    path: ['confirmAdminPin'],
  })
