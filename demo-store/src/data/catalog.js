export const FALLBACK_CATALOG = [
  {
    id: 'AS-HD1',
    slug: 'reference-one',
    name: 'Atelier Reference One',
    brand: 'Atelier Studio',
    tagline: 'Planar-magnetic open studio headphones',
    category: 'Audio & Gear',
    priceUsd: 549,
    rating: 4.9,
    finish: 'Matte Obsidian',
    deliveryDays: 2,
    specs: ['98 mm planar driver', 'Machined aluminum yokes', 'Balanced 4.4 mm & USB-C DAC', '340 g acoustic chassis'],
    description:
      'Engineered in milled aerospace aluminum with ultra-low distortion planar diaphragms and neutral acoustic cushions.',
    thumbnail: '',
    images: [],
    tierAffinity: ['paid', 'audio', 'mobile'],
    fallbackArtId: 'AS-HD1',
  },
  {
    id: 'AS-DS5',
    slug: 'canvas-5k',
    name: 'Atelier Canvas 5K',
    brand: 'Atelier Studio',
    tagline: '27-inch nano-matte reference monitor',
    category: 'Laptops',
    priceUsd: 1299,
    rating: 4.8,
    finish: 'Titanium Silver',
    deliveryDays: 3,
    specs: ['5120 x 2880 IPS Black', '99.4% DCI-P3 calibrated', '600 nits sustained HDR', 'Counterbalanced height stand'],
    description:
      'A micro-etched anti-reflective 5K display milled from brushed alloy, color-verified for zero-glare daylight editing.',
    thumbnail: '',
    images: [],
    tierAffinity: ['paid', 'desktop'],
    fallbackArtId: 'AS-DS5',
  },
  {
    id: 'AS-KB75',
    slug: 'tactile-75',
    name: 'Atelier Tactile 75',
    brand: 'Atelier Studio',
    tagline: 'Gasket-mount 75% mechanical keyboard',
    category: 'Audio & Gear',
    priceUsd: 249,
    rating: 4.8,
    finish: 'Anodized Slate',
    deliveryDays: 2,
    specs: ['Silicone leaf-spring mount', 'Hot-swap tactile switches', 'CNC brass weight bar', 'Tri-mode low-latency radio'],
    description:
      'Low-profile forged aluminum frame damped with acoustic foam and crisp PBT legend keycaps tuned for engineering velocity.',
    thumbnail: '',
    images: [],
    tierAffinity: ['beta', 'desktop', 'paid'],
    fallbackArtId: 'AS-KB75',
  },
  {
    id: 'AS-MS2',
    slug: 'glide-pro',
    name: 'Atelier Glide Pro',
    brand: 'Atelier Studio',
    tagline: 'Magnesium wireless precision mouse',
    category: 'Audio & Gear',
    priceUsd: 139,
    rating: 4.7,
    finish: 'Graphite Sandblast',
    deliveryDays: 2,
    specs: ['54 g exoskeleton shell', '4000 Hz wireless polling', 'Optical encoder switches', 'PTFE micro-radius glides'],
    description:
      'Sculpted lightweight chassis with an anodized scroll wheel shifting between ratchet detents and silent spin.',
    thumbnail: '',
    images: [],
    tierAffinity: ['beta', 'desktop'],
    fallbackArtId: 'AS-MS2',
  },
  {
    id: 'AS-LP1',
    slug: 'halo-task-lamp',
    name: 'Atelier Halo Task Lamp',
    brand: 'Atelier Studio',
    tagline: 'Cantilevered CRI-98 desk luminaire',
    category: 'Workspace',
    priceUsd: 219,
    rating: 4.9,
    finish: 'Brushed Pewter',
    deliveryDays: 3,
    specs: ['CRI 98+ full spectrum', '2700K–5600K rotary puck', 'Zero-flicker optical diffuser', 'Internal tension hinge'],
    description:
      'Asymmetric studio optics illuminate your desk evenly without casting reflections across matte displays.',
    thumbnail: '',
    images: [],
    tierAffinity: ['paid', 'eu'],
    fallbackArtId: 'AS-LP1',
  },
  {
    id: 'AS-DK12',
    slug: 'dock-12-port',
    name: 'Atelier Dock 12-Port',
    brand: 'Atelier Studio',
    tagline: 'Finned anodized studio connectivity hub',
    category: 'Workspace',
    priceUsd: 279,
    rating: 4.7,
    finish: 'Cold Anodized Aluminum',
    deliveryDays: 2,
    specs: ['Dual 5K display output', '96W host power delivery', '2.5 Gb Ethernet + SD UHS-II', 'Fanless thermal fins'],
    description:
      'Single-cable studio routing housed inside an extruded thermal enclosure with front UHS-II card access.',
    thumbnail: '',
    images: [],
    tierAffinity: ['desktop', 'beta', 'paid'],
    fallbackArtId: 'AS-DK12',
  },
  {
    id: 'AS-MT1',
    slug: 'acoustic-mat',
    name: 'Atelier Acoustic Mat',
    brand: 'Atelier Studio',
    tagline: 'Merino felt and brass cable channel',
    category: 'Workspace',
    priceUsd: 79,
    rating: 4.6,
    finish: 'Charcoal Wool',
    deliveryDays: 2,
    specs: ['4 mm dense merino felt', 'Vegetable-tanned underside', 'Magnetic brass cable tray', '880 x 380 mm footprint'],
    description:
      'Softens desktop resonance while framing input hardware inside an understated tactile border.',
    thumbnail: '',
    images: [],
    tierAffinity: ['free', 'eu', 'subscriber'],
    fallbackArtId: 'AS-MT1',
  },
  {
    id: 'AS-SL1',
    slug: 'transit-sleeve',
    name: 'Atelier Transit Sleeve',
    brand: 'Atelier Studio',
    tagline: 'Structured ballistic studio gear folio',
    category: 'Workspace',
    priceUsd: 95,
    rating: 4.7,
    finish: 'Matte Obsidian Weave',
    deliveryDays: 2,
    specs: ['Water-repellent 840D nylon', 'Compression EVA ribs', 'Microfiber interior', 'Hidden SSD pockets'],
    description:
      'Tailored protective architecture for mobile production kits with seam-sealed zippers and anodized hardware.',
    thumbnail: '',
    images: [],
    tierAffinity: ['mobile', 'free', 'subscriber'],
    fallbackArtId: 'AS-SL1',
  },
]

export function buildCategories(products = []) {
  const preferredOrder = ['Laptops', 'Audio & Gear', 'Tablets', 'Smartphones', 'Timepieces', 'Workspace']
  const found = new Set(products.map((p) => p.category).filter(Boolean))
  const sorted = [
    ...preferredOrder.filter((c) => found.has(c)),
    ...[...found].filter((c) => !preferredOrder.includes(c)),
  ]
  return ['All', ...sorted]
}

const EUR_VAT_MULTIPLIER = 1.09 // Illustrative VAT-inclusive EUR conversion from net USD

export function getCurrencyAmount(usdAmount, { useEurVat = false } = {}) {
  const numeric = Number(usdAmount) || 0
  return useEurVat ? Math.round(numeric * EUR_VAT_MULTIPLIER * 100) / 100 : numeric
}

export function formatMoney(usdAmount, { useEurVat = false } = {}) {
  const val = getCurrencyAmount(usdAmount, { useEurVat })
  const isWhole = Math.abs(val - Math.round(val)) < 0.005
  return new Intl.NumberFormat(useEurVat ? 'en-IE' : 'en-US', {
    style: 'currency',
    currency: useEurVat ? 'EUR' : 'USD',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(val)
}

export function formatCurrencyValue(displayValue, { useEurVat = false } = {}) {
  const val = Number(displayValue) || 0
  const isWhole = Math.abs(val - Math.round(val)) < 0.005
  return new Intl.NumberFormat(useEurVat ? 'en-IE' : 'en-US', {
    style: 'currency',
    currency: useEurVat ? 'EUR' : 'USD',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(val)
}

/**
 * Ranks live products deterministically using active FlagPlan user traits.
 */
export function getRecommendedProducts(user, products = FALLBACK_CATALOG, cartItems = []) {
  const pool = products.length > 0 ? products : FALLBACK_CATALOG
  const inCart = new Set(cartItems.map((i) => i.id))
  const traits = user?.traits || {}

  const scored = pool
    .filter((p) => !inCart.has(p.id))
    .map((product) => {
      let score = Number(product.rating || 4.5) * 2
      let reason = 'Top-rated studio selection'

      if (traits.plan === 'paid' && product.tierAffinity?.includes('paid')) {
        score += 30
        reason = 'Tailored for your Pro Studio tier'
      }
      if (traits.beta_tester === 'true' && product.tierAffinity?.includes('beta')) {
        score += 35
        reason = 'Favored by Beta Tester hardware builders'
      }
      if (traits.device === 'mobile' && product.tierAffinity?.includes('mobile')) {
        score += 24
        reason = 'Compact gear matched to mobile profile'
      }
      if (traits.device === 'desktop' && product.tierAffinity?.includes('desktop')) {
        score += 22
        reason = 'Matched to desktop workstation setup'
      }
      if (traits.region === 'eu' && product.tierAffinity?.includes('eu')) {
        score += 18
        reason = 'Popular EU express dispatch item'
      }
      if (traits.is_subscriber === 'true' && product.tierAffinity?.includes('subscriber')) {
        score += 14
        reason = 'Subscriber highlight'
      }

      return { product, score, reason }
    })

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 3)
}

export function getPastOrdersForUser(user, products = FALLBACK_CATALOG) {
  const pool = products.length > 0 ? products : FALLBACK_CATALOG
  const pick = (idx) => pool[idx % pool.length]
  const seedNum = parseInt(String(user?.id || '1').replace(/\D/g, ''), 10) || 1
  const codeBase = 4800 + (seedNum % 400)
  return [
    {
      orderId: `AT-${codeBase + 12}`,
      date: 'November 14, 2026',
      status: 'Delivered',
      items: [pick(0), pick(2)],
    },
    {
      orderId: `AT-${codeBase - 31}`,
      date: 'October 02, 2026',
      status: 'Delivered',
      items: [pick(3)],
    },
    {
      orderId: `AT-${codeBase - 94}`,
      date: 'August 19, 2026',
      status: 'Delivered',
      items: [pick(1), pick(4)],
    },
  ]
}
