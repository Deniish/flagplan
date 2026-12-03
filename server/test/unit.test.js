import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  getHashedPercentage,
  evaluateCondition,
  evaluateRuleGroup,
  identityInSegment,
  evaluateFeature,
} from '../src/evaluator.js'
import { computeSimulationDiff } from '../src/diff.js'
import { POPULATION } from '../src/population.js'
import {
  AgentPromptBodySchema,
  SimulateBodySchema,
  ProposalCreateBodySchema,
  ProposalIdParamSchema,
} from '../src/schemas.js'
import { buildRolloutSegmentName, buildRolloutSegmentRules } from '../src/flagsmith.js'
import {
  resolveLiveFlagStatus,
  resolveConfigurationFromLive,
  getOverridesSignature,
  extractSegmentPercentage,
  sanitizeRolloutInputDraft,
  resolveRolloutInputCommit,
} from '../../client/src/utils/flagStatus.js'

describe('evaluator.js', () => {
  const identity = {
    id: 'usr_0042',
    traits: {
      plan: 'paid',
      region: 'eu',
      email: 'alex@acme.io',
      age: 30,
      version: '2.4.1',
      empty_note: '',
    },
  }

  it('evaluates all standard operators accurately', () => {
    assert.equal(evaluateCondition({ property: 'plan', operator: 'EQUAL', value: 'paid' }, identity), true)
    assert.equal(evaluateCondition({ property: 'plan', operator: '=', value: 'free' }, identity), false)
    assert.equal(evaluateCondition({ property: 'plan', operator: 'NOT_EQUAL', value: 'free' }, identity), true)
    assert.equal(evaluateCondition({ property: 'missing', operator: 'NOT_EQUAL', value: 'free' }, identity), false)

    assert.equal(evaluateCondition({ property: 'email', operator: 'CONTAINS', value: '@acme' }, identity), true)
    assert.equal(evaluateCondition({ property: 'email', operator: 'NOT_CONTAINS', value: 'gmail' }, identity), true)

    assert.equal(evaluateCondition({ property: 'age', operator: 'GREATER_THAN', value: '25' }, identity), true)
    assert.equal(evaluateCondition({ property: 'age', operator: 'GREATER_THAN_INCLUSIVE', value: '30' }, identity), true)
    assert.equal(evaluateCondition({ property: 'age', operator: 'LESS_THAN', value: '30' }, identity), false)
    assert.equal(evaluateCondition({ property: 'age', operator: 'LESS_THAN_INCLUSIVE', value: '30' }, identity), true)

    assert.equal(evaluateCondition({ property: 'plan', operator: 'IS_SET', value: '' }, identity), true)
    assert.equal(evaluateCondition({ property: 'missing', operator: 'IS_SET', value: '' }, identity), false)
    assert.equal(evaluateCondition({ property: 'empty_note', operator: 'IS_NOT_SET', value: '' }, identity), true)

    assert.equal(evaluateCondition({ property: 'region', operator: 'IN', value: 'us, eu, apac' }, identity), true)
    assert.equal(evaluateCondition({ property: 'email', operator: 'REGEX', value: '^alex@.*\\.io$' }, identity), true)
  })

  it('supports Environment Document property_ field name', () => {
    assert.equal(
      evaluateCondition({ property_: 'region', operator: 'EQUAL', value: 'eu' }, identity),
      true,
    )
  })

  it('computes deterministic percentage hashes in 1..100', () => {
    const a = getHashedPercentage('usr_0042', 'seg_99')
    const b = getHashedPercentage('usr_0042', 'seg_99')
    assert.equal(a, b)
    assert.ok(Number.isInteger(a) && a >= 1 && a <= 100)

    const pct100 = evaluateCondition({ property: null, operator: 'PERCENTAGE_SPLIT', value: '100' }, identity, 99)
    const pct0 = evaluateCondition({ property: null, operator: 'PERCENTAGE_SPLIT', value: '0' }, identity, 99)
    assert.equal(pct100, true)
    assert.equal(pct0, false)
  })

  it('evaluates nested ALL, ANY, and NONE rule groups', () => {
    const group = {
      type: 'ALL',
      conditions: [{ property: 'plan', operator: 'EQUAL', value: 'paid' }],
      rules: [
        {
          type: 'ANY',
          conditions: [
            { property: 'region', operator: 'EQUAL', value: 'us' },
            { property: 'region', operator: 'EQUAL', value: 'eu' },
          ],
          rules: [],
        },
        {
          type: 'NONE',
          conditions: [{ property: 'email', operator: 'CONTAINS', value: 'blocked.com' }],
          rules: [],
        },
      ],
    }
    assert.equal(evaluateRuleGroup(group, identity, 1), true)

    const blockedIdentity = { ...identity, traits: { ...identity.traits, email: 'x@blocked.com' } }
    assert.equal(evaluateRuleGroup(group, blockedIdentity, 1), false)

    assert.equal(identityInSegment({ id: 1, rules: [] }, identity), false)
  })

  it('applies segment overrides by lowest priority number and formats priority consistently', () => {
    const segLow = {
      id: 1,
      name: 'eu_users',
      rules: [{ type: 'ALL', conditions: [{ property: 'region', operator: 'EQUAL', value: 'eu' }], rules: [] }],
    }
    const segHigh = {
      id: 2,
      name: 'paying_customers',
      rules: [{ type: 'ALL', conditions: [{ property: 'plan', operator: 'EQUAL', value: 'paid' }], rules: [] }],
    }

    const res = evaluateFeature(
      { id: 10, name: 'new_checkout', default_enabled: false },
      { enabled: false, value: null },
      [
        { segment: segLow, enabled: false, value: null, priority: 2 },
        { segment: segHigh, enabled: true, value: 'v2', priority: 0 },
      ],
      identity,
    )

    assert.equal(res.enabled, true)
    assert.equal(res.value, 'v2')
    assert.equal(res.ruleType, 'SEGMENT_OVERRIDE')
    assert.equal(res.reason, 'Segment override: "paying_customers" (priority 0)')
  })
})

describe('diff.js', () => {
  const feature = { id: 1, name: 'new_checkout', default_enabled: false }
  const paidSeg = {
    id: 10,
    name: 'paying_customers',
    rules: [{ type: 'ALL', conditions: [{ property: 'plan', operator: 'EQUAL', value: 'paid' }], rules: [] }],
  }

  it('calculates counts, segment impact, and HIGH risk when all paying users turn on', () => {
    const diff = computeSimulationDiff({
      feature,
      currentEnvState: { enabled: false, value: null },
      proposedEnvState: { enabled: true, value: null },
      rolloutPercentage: 100,
      segments: [paidSeg],
      population: POPULATION,
    })

    assert.equal(diff.summary.totalUsers, 1200)
    assert.equal(diff.summary.turnedOnCount, 1200)
    assert.equal(diff.summary.turnedOffCount, 0)
    assert.equal(diff.summary.overallPercentage, 100)
    assert.equal(diff.summary.riskLevel, 'HIGH')
    assert.equal(diff.segmentImpact[0].name, 'paying_customers')
    assert.equal(diff.segmentImpact[0].percentage, 100)
  })

  it('calculates partial rollout monotonically across percentages', () => {
    const diff20 = computeSimulationDiff({
      feature,
      currentEnvState: { enabled: false, value: null },
      proposedEnvState: { enabled: true, value: null },
      rolloutPercentage: 20,
      segments: [paidSeg],
      population: POPULATION,
    })
    const diff50 = computeSimulationDiff({
      feature,
      currentEnvState: { enabled: false, value: null },
      proposedEnvState: { enabled: true, value: null },
      rolloutPercentage: 50,
      segments: [paidSeg],
      population: POPULATION,
    })

    const onAt20 = new Set(diff20.users.filter((u) => u.proposed.enabled).map((u) => u.id))
    const onAt50 = new Set(diff50.users.filter((u) => u.proposed.enabled).map((u) => u.id))
    for (const id of onAt20) {
      assert.ok(onAt50.has(id), `User ${id} enabled at 20% must remain enabled at 50%`)
    }
    assert.ok(diff20.summary.turnedOnCount > 150 && diff20.summary.turnedOnCount < 320)
  })
})

describe('schemas.js', () => {
  it('rejects unknown fields and invalid types', () => {
    assert.equal(
      SimulateBodySchema.safeParse({
        envApiKey: 'key1',
        featureId: 1,
        proposedEnabled: true,
        evil: true,
      }).success,
      false,
    )
    assert.equal(
      SimulateBodySchema.safeParse({
        envApiKey: 'key1',
        featureId: 'not-a-number',
        proposedEnabled: true,
      }).success,
      false,
    )
    assert.equal(
      SimulateBodySchema.safeParse({
        envApiKey: 'key1',
        featureId: 1,
        proposedEnabled: true,
        rolloutPercentage: 25,
      }).success,
      true,
    )
  })

  it('enforces prompt length <= 500 chars and UUID proposal IDs', () => {
    assert.equal(AgentPromptBodySchema.safeParse({ prompt: 'a'.repeat(501) }).success, false)
    assert.equal(AgentPromptBodySchema.safeParse({ prompt: '   ' }).success, false)
    assert.equal(AgentPromptBodySchema.safeParse({ prompt: 'Enable new_checkout' }).success, true)

    assert.equal(ProposalIdParamSchema.safeParse({ id: 'fake-id' }).success, false)
    assert.equal(
      ProposalIdParamSchema.safeParse({ id: '123e4567-e89b-12d3-a456-426614174000' }).success,
      true,
    )

    assert.equal(
      ProposalCreateBodySchema.safeParse({
        envApiKey: 'env1',
        featureId: 1,
        change: {
          type: 'ENV_DEFAULT',
          featureId: 1,
          envApiKey: 'env1',
          enabled: true,
          segmentId: null,
          rolloutPercentage: 100,
        },
      }).success,
      true,
    )
  })
})

describe('flagsmith.js rollout helpers', () => {
  it('builds deterministic segment names and Flagsmith PERCENTAGE_SPLIT rule graphs', () => {
    assert.equal(
      buildRolloutSegmentName('new_checkout', 'paying_customers'),
      'flagplan_new_checkout_paying_customers_pct',
    )
    assert.equal(buildRolloutSegmentName('fast_search', null), 'flagplan_fast_search_all_pct')

    const allRules = buildRolloutSegmentRules({ targetSegment: null, rolloutPercentage: 15 })
    assert.equal(allRules.length, 1)
    assert.equal(allRules[0].rules[0].conditions[0].operator, 'PERCENTAGE_SPLIT')
    assert.equal(allRules[0].rules[0].conditions[0].property, null)
    assert.equal(allRules[0].rules[0].conditions[0].value, '15')

    const combinedRules = buildRolloutSegmentRules({
      targetSegment: {
        id: 401,
        name: 'paying_customers',
        rules: [
          {
            type: 'ALL',
            conditions: [],
            rules: [{ type: 'ALL', conditions: [{ property: 'plan', operator: 'EQUAL', value: 'paid' }], rules: [] }],
          },
        ],
      },
      rolloutPercentage: 30,
    })
    const conds = combinedRules[0].rules[0].conditions
    assert.equal(conds.length, 2)
    assert.deepEqual(conds[0], { operator: 'EQUAL', property: 'plan', value: 'paid' })
    assert.deepEqual(conds[1], { operator: 'PERCENTAGE_SPLIT', property: null, value: '30' })
    assert.equal(
      identityInSegment({ id: 901, rules: combinedRules }, { id: 'usr_0001', traits: { plan: 'free' } }),
      false,
    )
  })
})

describe('flagStatus.js ON / OFF / PARTIAL resolver', () => {
  it('classifies default ON/OFF and segment or percentage overrides as PARTIAL', () => {
    assert.equal(resolveLiveFlagStatus({ envState: { enabled: false }, segmentOverrides: [] }).status, 'OFF')
    assert.equal(resolveLiveFlagStatus({ envState: { enabled: true }, segmentOverrides: [] }).status, 'ON')

    const partialPct = resolveLiveFlagStatus({
      envState: { enabled: false },
      segmentOverrides: [
        {
          enabled: true,
          segment: {
            id: 901,
            name: 'flagplan_new_checkout_paying_customers_pct',
            rules: buildRolloutSegmentRules({ targetSegment: null, rolloutPercentage: 30 }),
          },
        },
      ],
    })
    assert.equal(partialPct.status, 'PARTIAL')
    assert.equal(partialPct.shortLabel, 'PARTIAL (30%)')
    assert.equal(extractSegmentPercentage(partialPct), null)
    assert.ok(getOverridesSignature([{ segment: { id: 901 }, enabled: true }]).length > 0)

    const partialExcept = resolveLiveFlagStatus({
      envState: { enabled: true },
      segmentOverrides: [{ enabled: false, segment: { id: 401, name: 'paying_customers', rules: [] } }],
    })
    assert.equal(partialExcept.status, 'PARTIAL')

    const cfg = resolveConfigurationFromLive({
      featureName: 'new_checkout',
      envState: { enabled: false },
      segmentOverrides: partialPct ? [
        {
          enabled: true,
          segment: {
            id: 901,
            name: 'flagplan_new_checkout_paying_customers_pct',
            rules: buildRolloutSegmentRules({ targetSegment: null, rolloutPercentage: 30 }),
          },
        },
      ] : [],
      segments: [
        { id: 401, name: 'paying_customers' },
        { id: 901, name: 'flagplan_new_checkout_paying_customers_pct' },
      ],
    })
    assert.deepEqual(cfg, {
      proposedEnabled: true,
      activeSegmentId: '401',
      rolloutPercentage: 30,
    })
  })

  it('prevents entering 0 and reverts blank/unconfirmed edits back to previous percentage', () => {
    assert.equal(sanitizeRolloutInputDraft('0'), '')
    assert.equal(sanitizeRolloutInputDraft('00'), '')
    assert.equal(sanitizeRolloutInputDraft('053'), '53')
    assert.equal(sanitizeRolloutInputDraft('50'), '50')
    assert.equal(sanitizeRolloutInputDraft('abc47%'), '47')

    assert.deepEqual(resolveRolloutInputCommit('', 41), { nextPct: 41, nextText: '41' })
    assert.deepEqual(resolveRolloutInputCommit('0', 41), { nextPct: 41, nextText: '41' })
    assert.deepEqual(resolveRolloutInputCommit('53', 41), { nextPct: 53, nextText: '53' })
    assert.deepEqual(resolveRolloutInputCommit('150', 41), { nextPct: 100, nextText: '100' })
  })
})
