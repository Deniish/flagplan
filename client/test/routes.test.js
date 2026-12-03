import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseAppRoute, buildDashboardPath, sanitizeUserToken } from '../src/utils/routes.js'

describe('FlagPlan URL routes helper', () => {
  it('parses /user={token}/dashboard/{tab} routes across all 4 dashboard tabs', () => {
    for (const tab of ['plan', 'trace', 'drift', 'activity']) {
      const parsed = parseAppRoute(`/user=a1b2c3d4e5f6/dashboard/${tab}`)
      assert.deepEqual(parsed, {
        view: 'dashboard',
        userToken: 'a1b2c3d4e5f6',
        tab,
      })
    }
  })

  it('defaults /user={token}/dashboard and legacy /dashboard routes cleanly', () => {
    assert.deepEqual(parseAppRoute('/user=fp99abc/dashboard/'), {
      view: 'dashboard',
      userToken: 'fp99abc',
      tab: 'plan',
    })
    assert.deepEqual(parseAppRoute('/dashboard'), {
      view: 'dashboard',
      userToken: null,
      tab: 'plan',
    })
    assert.deepEqual(parseAppRoute('/dashboard/drift'), {
      view: 'dashboard',
      userToken: null,
      tab: 'drift',
    })
    assert.deepEqual(parseAppRoute('/user=fp99abc/dashboard/unknown'), {
      view: 'dashboard',
      userToken: 'fp99abc',
      tab: 'plan',
    })
  })

  it('parses landing, login, and register routes accurately', () => {
    assert.equal(parseAppRoute('/').view, 'landing')
    assert.equal(parseAppRoute('/login').view, 'login')
    assert.equal(parseAppRoute('/home').view, 'login')
    assert.equal(parseAppRoute('/register').view, 'register')
  })

  it('builds canonical dashboard paths and sanitizes unsafe tokens', () => {
    assert.equal(buildDashboardPath('trace', 'abc123def456'), '/user=abc123def456/dashboard/trace')
    assert.equal(buildDashboardPath('invalid', 'abc123'), '/user=abc123/dashboard/plan')
    assert.equal(sanitizeUserToken('../weird?token!'), 'weirdtoken')
    assert.equal(sanitizeUserToken(''), 'session')
  })
})
