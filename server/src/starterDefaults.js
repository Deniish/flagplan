export const STARTER_FLAGS = [
  { name: 'new_checkout', description: 'Redesigned one-page checkout' },
  { name: 'ai_recommendations', description: 'AI-powered product recommendations' },
  { name: 'dark_mode', description: 'Dark theme option in settings' },
  { name: 'eu_pricing_banner', description: 'Tax-inclusive pricing banner for EU shoppers' },
  { name: 'one_click_reorder', description: 'Reorder past purchases in one tap' },
  { name: 'referral_program', description: 'Invite-a-friend rewards' },
  { name: 'fast_search', description: 'New search backend' },
]

const cond = (property, operator, value) => ({ property, operator, value })
const allOf = (...conditions) => [
  { type: 'ALL', conditions: [], rules: [{ type: 'ALL', conditions, rules: [] }] },
]

export const STARTER_SEGMENTS = [
  { name: 'paying_customers', description: 'Customers on a paid plan', rules: allOf(cond('plan', 'EQUAL', 'paid')) },
  { name: 'eu_users', description: 'Users in the EU', rules: allOf(cond('region', 'EQUAL', 'eu')) },
  { name: 'beta_testers', description: 'Opted in to beta features', rules: allOf(cond('beta_tester', 'EQUAL', 'true')) },
  {
    name: 'subscribers_10pct',
    description: '10% of subscribers (matches the example in Flagsmith docs)',
    rules: allOf(cond('is_subscriber', 'EQUAL', 'true'), cond(null, 'PERCENTAGE_SPLIT', '10')),
  },
]
