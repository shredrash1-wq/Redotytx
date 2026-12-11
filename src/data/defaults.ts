import type { Category, PaymentMethod, Product, StoreSettings, StoreThemeId } from '../types';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_undetected_drop_1796995372173.jpg';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Undetected Store',
  tagline: 'Precision hardware, heavy-gauge streetwear, and limited drops engineered for daily carry.',
  currencySymbol: '$',
  announcementEnabled: false,
  announcementText: 'Free express dispatch on orders above $150 this week.',
  trendingBannerEnabled: true,
  trendingBannerTitle: 'Season 04 Archive Drop',
  trendingBannerSubtitle: 'Stealth technical outerwear and CNC-machined desk audio, available in limited batch quantities.',
  trendingBannerProductId: 'demo_stealth_hoodie',
  trendingBannerImage: HERO_BANNER_IMAGE,
  activeTheme: 'none',
};

export const THEME_OPTIONS: Array<{
  id: StoreThemeId;
  name: string;
  summary: string;
  accentPreview: string;
}> = [
  {
    id: 'none',
    name: 'Default Studio',
    summary: 'Clean obsidian and architectural stone storefront with zero overlay effects.',
    accentPreview: 'bg-zinc-900',
  },
  {
    id: 'winter',
    name: 'Winter Snowfall',
    summary: 'Live animated canvas snowfall with frosted ice accents across the storefront.',
    accentPreview: 'bg-sky-500',
  },
  {
    id: 'christmas',
    name: 'Christmas Holiday',
    summary: 'Snowfall paired with warm pine, crimson accents, and twinkling garland lights.',
    accentPreview: 'bg-rose-600',
  },
  {
    id: 'summer',
    name: 'Summer Solstice',
    summary: 'Sunlit golden-amber shimmer, coastal warmth, and rising sunlit particles.',
    accentPreview: 'bg-amber-500',
  },
  {
    id: 'gta6',
    name: 'GTA 6 Vice Sunset',
    summary: 'Vice City sunset gradients, neon palm silhouettes, and kinetic heat-haze atmosphere.',
    accentPreview: 'bg-fuchsia-500',
  },
  {
    id: 'cyber',
    name: 'Night Ops Prism',
    summary: 'Deep midnight carbon canvas with electric cobalt highlights and subtle grid motion.',
    accentPreview: 'bg-indigo-600',
  },
];

export const STARTER_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'cat_streetwear',
    name: 'Streetwear',
    slug: 'streetwear',
    description: 'Heavyweight cut-and-sew garments and weather-sealed outerwear.',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'cat_audio_tech',
    name: 'Audio & Desk',
    slug: 'audio-desk',
    description: 'Anodized studio headphones and custom CNC-machined input gear.',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'cat_timepieces',
    name: 'Timepieces',
    slug: 'timepieces',
    description: 'Brushed titanium chronographs and monochrome field watches.',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'cat_carry',
    name: 'Everyday Carry',
    slug: 'everyday-carry',
    description: 'Ballistic nylon slings and modular travel packs.',
    sortOrder: 4,
    isActive: true,
  },
];

export const STARTER_PRODUCTS: Omit<Product, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'demo_stealth_hoodie',
    name: 'Archive 480gsm Structured Hoodie',
    description:
      'Cut from custom 480gsm combed French terry with dropped shoulders, matte metal cord tips, and double-lined architectural hood.',
    price: 135,
    categoryId: 'cat_streetwear',
    categoryName: 'Streetwear',
    productType: 'Physical',
    imageUrl: '/src/assets/images/prod_stealth_hoodie_1796995371537.jpg',
    stock: 28,
    isTrending: true,
    isActive: true,
  },
  {
    id: 'demo_phantom_headphones',
    name: 'Onyx Studio Reference Headphones',
    description:
      'Precision-milled anodized aluminum earcups with 45mm beryllium drivers, hybrid memory foam pads, and 48-hour lossless wireless.',
    price: 340,
    categoryId: 'cat_audio_tech',
    categoryName: 'Audio & Desk',
    productType: 'Limited Drop',
    imageUrl: '/src/assets/images/prod_phantom_headphones_1796995372001.jpg',
    stock: 14,
    isTrending: true,
    isActive: true,
  },
  {
    id: 'demo_chrono_watch',
    name: 'Grade-5 Titanium Field Chronograph',
    description:
      'Micro-blasted titanium 40mm case, anti-reflective sapphire crystal, luminous baton indices, and 100m water resistance.',
    price: 420,
    categoryId: 'cat_timepieces',
    categoryName: 'Timepieces',
    productType: 'Physical',
    imageUrl: '/src/assets/images/prod_chrono_watch_1796995371853.jpg',
    stock: 9,
    isTrending: false,
    isActive: true,
  },
  {
    id: 'demo_tactical_pack',
    name: 'Ballistic 1050D Modular Sling',
    description:
      'Weatherproof 1050D ballistic nylon crossbody sling featuring a quick-release magnetic Fidlock buckle and padded tech divider.',
    price: 165,
    categoryId: 'cat_carry',
    categoryName: 'Everyday Carry',
    productType: 'Physical',
    imageUrl: '/src/assets/images/prod_tactical_pack_1796995372562.jpg',
    stock: 34,
    isTrending: true,
    isActive: true,
  },
  {
    id: 'demo_keycap_deck',
    name: 'Monolith 65% CNC Mechanical Deck',
    description:
      'Gasket-mounted 65% aluminum mechanical keyboard with custom coiled aviator cable, hot-swap PCB, and dye-sub PBT keycaps.',
    price: 275,
    categoryId: 'cat_audio_tech',
    categoryName: 'Audio & Desk',
    productType: 'Limited Drop',
    imageUrl: '/src/assets/images/prod_keycap_deck_1796995371231.jpg',
    stock: 11,
    isTrending: false,
    isActive: true,
  },
];

export const STARTER_PAYMENT_METHODS: Omit<PaymentMethod, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'pay_cod',
    name: 'Cash on Delivery',
    type: 'cod',
    instructions: 'Pay in cash or instant scan upon doorstep delivery. Order ships after phone confirmation.',
    accountLabel: 'Pay on Arrival',
    qrImageUrl: '',
    isActive: true,
  },
  {
    id: 'pay_instant_qr',
    name: 'Instant QR / UPI Pay',
    type: 'qr',
    instructions: 'Scan the QR code or transfer to the payment ID below, then enter your transaction reference.',
    accountLabel: 'undetectedstore@upi',
    qrImageUrl: '',
    isActive: true,
  },
];

export const PRODUCT_TYPE_PRESETS = [
  'Physical',
  'Digital',
  'Limited Drop',
  'Bundle',
  'Pre-Order',
  'VIP Pass',
];
