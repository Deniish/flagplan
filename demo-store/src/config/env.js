const rawEnv = import.meta.env || {}

const parsedCategories = String(
  rawEnv.VITE_PRODUCTS_API_CATEGORIES ||
    'laptops,mobile-accessories,tablets,smartphones,mens-watches,furniture,home-decoration',
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

export const APP_CONFIG = {
  appName: rawEnv.VITE_APP_NAME || 'Atelier Studio',
  apiPrefix: rawEnv.VITE_API_PREFIX || '/api',
  flagplanApiUrl: rawEnv.VITE_FLAGPLAN_API_URL || '',
  productsApiUrl: (rawEnv.VITE_PRODUCTS_API_URL || 'https://dummyjson.com/products').replace(/\/$/, ''),
  productsApiCategories: parsedCategories,
  flagDataSource: rawEnv.VITE_FLAG_DATA_SOURCE || 'flagplan',
  flagsmithEdgeUrl: rawEnv.VITE_FLAGSMITH_API_URL || 'https://edge.api.flagsmith.com/api/v1',
  flagsmithDefaultEnvKey: rawEnv.VITE_FLAGSMITH_DEFAULT_ENV_KEY || '',
  defaultUserId: rawEnv.VITE_DEFAULT_USER_ID || 'usr_0001',
  pollIntervalMs: Math.max(5000, Number(rawEnv.VITE_FLAG_POLL_INTERVAL_MS) || 15000),
  autoPollEnabled: String(rawEnv.VITE_AUTO_POLL_ENABLED || 'false').toLowerCase() === 'true',
}
