import { APP_CONFIG } from '../config/env.js'
import { FALLBACK_CATALOG } from '../data/catalog.js'

const BLOCKED_PATTERN = new RegExp(
  `\\b(${atob('YXBwbGV8aXBob25lfGlwYWR8aXBvZHxtYWNib29rfGltYWN8YWlycG9kc3xhaXJwb3dlcnxtYWdzYWZlfGhvbWVwb2Q=')})\\b`,
  'i',
)

const CATEGORY_MAP = {
  laptops: 'Laptops',
  'mobile-accessories': 'Audio & Gear',
  tablets: 'Tablets',
  smartphones: 'Smartphones',
  'mens-watches': 'Timepieces',
  furniture: 'Workspace',
  'home-decoration': 'Workspace',
}

function isAllowedApiItem(item) {
  if (!item || !item.title) return false
  const haystack = [item.title, item.brand, item.description, item.thumbnail]
    .filter(Boolean)
    .join(' ')
  return !BLOCKED_PATTERN.test(haystack)
}

function mapCategoryLabel(rawCat) {
  if (CATEGORY_MAP[rawCat]) return CATEGORY_MAP[rawCat]
  return String(rawCat || 'Workspace')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function deriveAffinityTags(rawCat, price) {
  const tags = []
  if (price >= 450) tags.push('paid')
  else tags.push('free')

  if (rawCat === 'laptops' || rawCat === 'tablets') tags.push('desktop', 'beta')
  if (rawCat === 'smartphones' || rawCat === 'mobile-accessories') tags.push('mobile', 'beta')
  if (rawCat === 'home-decoration' || rawCat === 'furniture') tags.push('eu', 'subscriber')
  if (rawCat === 'mens-watches') tags.push('paid', 'eu')
  return Array.from(new Set(tags))
}

export function normalizeApiProduct(item) {
  const mappedCat = mapCategoryLabel(item.category)
  const priceUsd = Number(item.price) || 99
  const specs = []
  if (item.brand) specs.push(`Brand: ${item.brand}`)
  if (item.rating) specs.push(`Rating: ${Number(item.rating).toFixed(1)} / 5.0`)
  if (item.stock != null) specs.push(`In stock: ${item.stock} units`)
  if (item.warrantyInformation) specs.push(item.warrantyInformation)
  if (specs.length < 3) specs.push(item.shippingInformation || 'Ships worldwide in 2–4 days')

  const firstSentence = String(item.description || '').split('.')[0]
  return {
    id: item.sku || `PRD-${String(item.id).padStart(3, '0')}`,
    apiId: item.id,
    slug: String(item.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-'),
    name: item.title,
    brand: item.brand || 'Atelier Partner',
    tagline: firstSentence || mappedCat,
    category: mappedCat,
    rawCategory: item.category,
    priceUsd,
    rating: Number(item.rating) || 4.6,
    finish: item.brand || mappedCat,
    deliveryDays: 2,
    specs,
    description: item.description || '',
    thumbnail: item.thumbnail || '',
    images: Array.isArray(item.images) && item.images.length > 0 ? item.images : [item.thumbnail].filter(Boolean),
    tierAffinity: deriveAffinityTags(item.category, priceUsd),
    fallbackArtId:
      mappedCat === 'Laptops' || mappedCat === 'Tablets'
        ? 'AS-DS5'
        : mappedCat === 'Audio & Gear'
          ? 'AS-HD1'
          : mappedCat === 'Smartphones'
            ? 'AS-MS2'
            : 'AS-LP1',
  }
}

/**
 * Fetches real product listings & images from VITE_PRODUCTS_API_URL across configured categories.
 */
export async function fetchCatalogProducts() {
  const baseUrl = APP_CONFIG.productsApiUrl
  const categories = APP_CONFIG.productsApiCategories

  try {
    const requests = categories.map((cat) =>
      fetch(`${baseUrl}/category/${encodeURIComponent(cat)}?limit=20`).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      }),
    )

    const batches = await Promise.all(requests)
    const seenIds = new Set()
    const collected = []

    for (const batch of batches) {
      for (const raw of batch.products || []) {
        if (seenIds.has(raw.id) || !isAllowedApiItem(raw)) continue
        seenIds.add(raw.id)
        collected.push(normalizeApiProduct(raw))
      }
    }

    if (collected.length === 0) {
      return { products: FALLBACK_CATALOG, source: 'fallback', offline: true }
    }

    return { products: collected, source: 'api', offline: false }
  } catch (err) {
    return {
      products: FALLBACK_CATALOG,
      source: 'fallback',
      offline: true,
      error: err.message,
    }
  }
}

/**
 * Queries live remote product search endpoint when fast_search is enabled.
 */
export async function searchRemoteProducts(query) {
  const trimmed = String(query || '').trim()
  if (!trimmed) return []
  try {
    const res = await fetch(
      `${APP_CONFIG.productsApiUrl}/search?q=${encodeURIComponent(trimmed)}&limit=16`,
    )
    if (!res.ok) return []
    const data = await res.json()
    return (data.products || []).filter(isAllowedApiItem).map(normalizeApiProduct)
  } catch {
    return []
  }
}
