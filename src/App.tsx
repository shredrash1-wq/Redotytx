import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeImageUrl,
  signOut,
} from './lib/firebase';
import {
  DEFAULT_STORE_SETTINGS,
  HERO_BANNER_IMAGE,
  STARTER_CATEGORIES,
  STARTER_PAYMENT_METHODS,
  STARTER_PRODUCTS,
} from './data/defaults';
import type {
  AppView,
  CartItem,
  Category,
  Order,
  PaymentMethod,
  Product,
  StoreSettings,
} from './types';
import { AuthPages } from './components/AuthPages';
import { ThemeEffects, getThemeTokens } from './components/ThemeEffects';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { OrdersView } from './components/OrdersView';
import { AdminPanel } from './components/AdminPanel';

const CART_STORAGE_KEY = 'undetected_store_cart_v1';

export default function App() {
  const [view, setView] = useState<AppView>('store');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [adminToken, setAdminToken] = useState('');
  const [adminEmail, setAdminEmail] = useState('');

  // Live Firestore collections
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [liveCategories, setLiveCategories] = useState<Category[]>([]);
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [livePayments, setLivePayments] = useState<PaymentMethod[]>([]);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);

  // Storefront UI state
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore corrupt localStorage
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    document.title = settings.storeName || 'Undetected Store';
  }, [settings.storeName]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Admin doc listener for signed-in user
  useEffect(() => {
    if (!authReady || !user) {
      setHasAdminDoc(false);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        setHasAdminDoc(snap.exists());
      },
      () => {
        setHasAdminDoc(false);
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  const isFirestoreAdmin = Boolean(
    user &&
      ((user.email?.toLowerCase() === 'laxer999x@gmail.com' && user.emailVerified) ||
        hasAdminDoc)
  );

  const canAccessAdminPanel = Boolean(isFirestoreAdmin || adminToken);

  // Public real-time Firestore listeners (settings, active categories, active products, active payment methods)
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'storeSettings', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSettings({
            ...DEFAULT_STORE_SETTINGS,
            ...(snap.data() as Partial<StoreSettings>),
          });
        }
      },
      (err) => {
        console.warn('Settings sync error:', err);
      }
    );

    const catQ = isFirestoreAdmin
      ? query(collection(db, 'categories'), limit(50))
      : query(collection(db, 'categories'), where('isActive', '==', true), limit(50));

    const unsubCats = onSnapshot(
      catQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        setLiveCategories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    const prodQ = isFirestoreAdmin
      ? query(collection(db, 'products'), limit(100))
      : query(collection(db, 'products'), where('isActive', '==', true), limit(100));

    const unsubProds = onSnapshot(
      prodQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }));
        setLiveProducts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    const payQ = isFirestoreAdmin
      ? query(collection(db, 'paymentMethods'), limit(30))
      : query(collection(db, 'paymentMethods'), where('isActive', '==', true), limit(30));

    const unsubPays = onSnapshot(
      payQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentMethod, 'id'>),
        }));
        setLivePayments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'paymentMethods')
    );

    return () => {
      unsubSettings();
      unsubCats();
      unsubProds();
      unsubPays();
    };
  }, [isFirestoreAdmin]);

  // Signed-in customer orders listener
  useEffect(() => {
    if (!authReady || !user) {
      setCustomerOrders([]);
      return;
    }
    const ordersQ = query(
      collection(db, 'orders'),
      where('customerUid', '==', user.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      ordersQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setCustomerOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );
    return unsub;
  }, [authReady, user?.uid]);

  const categories = liveCategories.length > 0 ? liveCategories : STARTER_CATEGORIES;
  const products = liveProducts.length > 0 ? liveProducts : STARTER_PRODUCTS;
  const paymentMethods = livePayments.length > 0 ? livePayments : STARTER_PAYMENT_METHODS;
  const isUsingStarterPreview = liveProducts.length === 0;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCategoryId === 'trending' && !p.isTrending) return false;
      if (
        selectedCategoryId !== 'all' &&
        selectedCategoryId !== 'trending' &&
        p.categoryId !== selectedCategoryId
      ) {
        return false;
      }
      if (q) {
        const haystack = `${p.name} ${p.description} ${p.categoryName} ${p.productType}`.toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }, [products, selectedCategoryId, searchQuery]);

  const addToCart = (product: Product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, qty: Math.min(product.stock || 99, i.qty + qty) }
            : i
        );
      }
      return [...prev, { product, qty }];
    });
    setCartOpen(true);
  };

  const updateCartQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, qty } : i))
    );
  };

  const totalBagCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const themeTokens = getThemeTokens(settings.activeTheme);

  if (view === 'login' || view === 'register') {
    return (
      <AuthPages
        mode={view}
        storeName={settings.storeName}
        onSwitchMode={(next) => setView(next)}
        onBackToStore={() => setView('store')}
        onAdminPortalUnlock={(token, email) => {
          setAdminToken(token);
          setAdminEmail(email);
          setView('admin');
        }}
        onAuthSuccess={() => {
          if (auth.currentUser?.email?.toLowerCase() === 'laxer999x@gmail.com') {
            setView('admin');
          } else {
            setView('store');
          }
        }}
      />
    );
  }

  if (view === 'admin' && canAccessAdminPanel) {
    return (
      <AdminPanel
        user={user}
        isFirestoreAdmin={isFirestoreAdmin}
        adminToken={adminToken}
        settings={settings}
        categories={liveCategories}
        products={liveProducts}
        paymentMethods={livePayments}
        onBackToStore={() => setView('store')}
        onAdminLogout={async () => {
          setAdminToken('');
          setAdminEmail('');
          setView('store');
        }}
      />
    );
  }

  const trendingLinkedProduct =
    products.find((p) => p.id === settings.trendingBannerProductId) ||
    products.find((p) => p.isTrending) ||
    products[0];

  return (
    <div className={`min-h-screen flex flex-col relative transition-colors duration-300 ${themeTokens.pageBg}`}>
      <ThemeEffects theme={settings.activeTheme} />

      {/* Slim Dismissible Announcement Bar */}
      {settings.announcementEnabled && settings.announcementText && !announcementDismissed && (
        <div className="relative z-30 border-b border-white/10 bg-zinc-900/95 text-zinc-100 px-4 py-2 text-xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <p className="truncate font-medium mx-auto">{settings.announcementText}</p>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-zinc-400 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-zinc-950/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setView('store');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 text-left"
          >
            {settings.storeName}
          </button>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-300">
            <button
              type="button"
              onClick={() => {
                setView('store');
                setSelectedCategoryId('all');
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Shop
            </button>
            <button
              type="button"
              onClick={() => {
                setView('store');
                setSelectedCategoryId('trending');
                document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Trending
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Orders
            </button>
            {canAccessAdminPanel ? (
              <button
                type="button"
                onClick={() => setView('admin')}
                className="text-amber-300 hover:text-amber-200 transition-colors whitespace-nowrap shrink-0"
              >
                Admin
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('login')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${themeTokens.accentBtn}`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Bag ({totalBagCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg border border-white/10 text-zinc-200 hover:text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-zinc-950 px-4 py-4 space-y-2">
            <button
              type="button"
              onClick={() => {
                setView('store');
                setSelectedCategoryId('all');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-200 hover:bg-zinc-900"
            >
              Shop All
            </button>
            <button
              type="button"
              onClick={() => {
                setView('store');
                setSelectedCategoryId('trending');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-200 hover:bg-zinc-900"
            >
              Trending Drops
            </button>
            <button
              type="button"
              onClick={() => {
                setView('orders');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-200 hover:bg-zinc-900"
            >
              My Orders
            </button>
            {canAccessAdminPanel ? (
              <button
                type="button"
                onClick={() => {
                  setView('admin');
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-amber-300 hover:bg-zinc-900"
              >
                Admin Panel
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-2">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      signOut(auth);
                      setMobileMenuOpen(false);
                    }}
                    className="col-span-2 px-3 py-2.5 rounded-lg border border-zinc-800 text-sm text-zinc-200"
                  >
                    Sign Out ({user.email})
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setView('login');
                        setMobileMenuOpen(false);
                      }}
                      className="px-3 py-2.5 rounded-lg bg-white text-zinc-950 text-sm font-semibold"
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setView('register');
                        setMobileMenuOpen(false);
                      }}
                      className="px-3 py-2.5 rounded-lg border border-zinc-700 text-sm font-semibold text-white"
                    >
                      Register
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1 relative z-10">
        {view === 'orders' ? (
          <OrdersView
            user={user}
            orders={customerOrders}
            currencySymbol={settings.currencySymbol}
            onBackToStore={() => setView('store')}
            onOpenLogin={() => setView('login')}
          />
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
            {/* Section 1: Storefront Hero */}
            <section
              className={`rounded-2xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch ${themeTokens.surface} ${themeTokens.heroBorder}`}
            >
              <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-between gap-8">
                <div className="space-y-5">
                  <p className={`text-xs font-medium tracking-widest uppercase ${themeTokens.accentText}`}>
                    Curated Release · {categories.length} Collections
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance] leading-[1.08]">
                    Gear Built to Stay Unnoticed
                  </h1>
                  <p className={`text-base leading-relaxed max-w-xl ${themeTokens.mutedText}`}>
                    {settings.tagline}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-colors ${themeTokens.accentBtn}`}
                  >
                    Shop Collection
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => setView('register')}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-white/15 text-sm font-semibold text-white hover:bg-white/5 transition-colors"
                    >
                      Create Account
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[420px]">
                <img
                  src={HERO_BANNER_IMAGE}
                  alt="Undetected Store signature collection"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent lg:bg-gradient-to-r lg:from-black/30 lg:to-transparent" />
              </div>
            </section>

            {/* Section 2: Trending Product Banner (Admin Controlled) */}
            {settings.trendingBannerEnabled && settings.trendingBannerTitle && (
              <section className={`rounded-2xl border overflow-hidden ${themeTokens.surface}`}>
                <div className="grid grid-cols-1 md:grid-cols-12 items-center">
                  <div className="md:col-span-7 p-6 sm:p-10 space-y-4">
                    <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
                      <Sparkles className="w-4 h-4" />
                      <span>Trending Spotlight</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {settings.trendingBannerTitle}
                    </h2>
                    <p className={`text-sm leading-relaxed max-w-xl ${themeTokens.mutedText}`}>
                      {settings.trendingBannerSubtitle}
                    </p>
                    {trendingLinkedProduct && (
                      <button
                        type="button"
                        onClick={() => setActiveProduct(trendingLinkedProduct)}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-amber-300 transition-colors pt-1"
                      >
                        Inspect {trendingLinkedProduct.name}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="md:col-span-5 h-56 md:h-64">
                    <img
                      src={
                        sanitizeImageUrl(settings.trendingBannerImage) || HERO_BANNER_IMAGE
                      }
                      alt={settings.trendingBannerTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </section>
            )}

            {/* Section 3: Catalog Filters & Responsive Product Grid */}
            <section id="catalog" className="space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId('all')}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategoryId === 'all'
                        ? themeTokens.accentBtn
                        : 'bg-zinc-900/80 text-zinc-300 hover:text-white border border-white/10'
                    }`}
                  >
                    All Items
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId('trending')}
                    className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategoryId === 'trending'
                        ? themeTokens.accentBtn
                        : 'bg-zinc-900/80 text-zinc-300 hover:text-white border border-white/10'
                    }`}
                  >
                    Trending
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategoryId === cat.id
                          ? themeTokens.accentBtn
                          : 'bg-zinc-900/80 text-zinc-300 hover:text-white border border-white/10'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="relative w-full lg:w-72 shrink-0">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products or types..."
                    className="w-full rounded-xl border border-white/10 bg-zinc-900/80 pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/25"
                  />
                </div>
              </div>

              {isUsingStarterPreview && (
                <div className="rounded-xl border border-white/10 bg-zinc-900/50 px-4 py-3 text-xs text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Showing starter showcase catalog. Sign in as Admin to publish or customize live items across all devices.
                  </span>
                  {canAccessAdminPanel && (
                    <button
                      type="button"
                      onClick={() => setView('admin')}
                      className="font-semibold text-amber-300 hover:underline"
                    >
                      Open Admin Panel
                    </button>
                  )}
                </div>
              )}

              {filteredProducts.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-zinc-900/40 p-14 text-center space-y-3">
                  <Package className="w-9 h-9 text-zinc-600 mx-auto" />
                  <p className="text-sm text-zinc-400">
                    No products found matching your selection.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                  {filteredProducts.map((product) => {
                    const safeImg = sanitizeImageUrl(product.imageUrl);
                    return (
                      <article
                        key={product.id}
                        className={`group rounded-2xl border overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 ${themeTokens.surface}`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveProduct(product)}
                          className="text-left focus:outline-none"
                        >
                          <div className="aspect-[4/3] w-full bg-zinc-950 overflow-hidden">
                            {safeImg ? (
                              <img
                                src={safeImg}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-600">
                                <Package className="w-8 h-8" />
                              </div>
                            )}
                          </div>

                          <div className="p-6 space-y-2">
                            <div className="flex items-center gap-2 text-xs text-zinc-400 uppercase tracking-wider">
                              <span>{product.categoryName}</span>
                              <span aria-hidden="true">·</span>
                              <span>{product.productType}</span>
                            </div>

                            <h3 className="text-base font-semibold text-white group-hover:text-amber-200 transition-colors line-clamp-1">
                              {product.name}
                            </h3>

                            <p className="text-sm text-zinc-400 line-clamp-2 leading-relaxed">
                              {product.description}
                            </p>
                          </div>
                        </button>

                        <div className="px-6 pb-6 pt-2 flex items-center justify-between gap-4">
                          <span className="font-mono text-base font-semibold text-white">
                            {settings.currencySymbol}
                            {product.price.toFixed(2)}
                          </span>

                          <button
                            type="button"
                            disabled={product.stock <= 0}
                            onClick={() => addToCart(product, 1)}
                            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${themeTokens.accentBtn}`}
                          >
                            {product.stock > 0 ? 'Add to Bag' : 'Sold Out'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 border-t border-white/10 py-8 px-4 sm:px-6 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <p>© {new Date().getFullYear()} {settings.storeName}. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setView('store')}
              className="hover:text-white transition-colors"
            >
              Shop
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className="hover:text-white transition-colors"
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => setView('login')}
              className="hover:text-white transition-colors"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setView('register')}
              className="hover:text-white transition-colors"
            >
              Register
            </button>
          </div>
        </div>
      </footer>

      <ProductModal
        product={activeProduct}
        currencySymbol={settings.currencySymbol}
        onClose={() => setActiveProduct(null)}
        onAddToCart={addToCart}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        paymentMethods={paymentMethods}
        currencySymbol={settings.currencySymbol}
        user={user}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemoveItem={(pid) => setCart((prev) => prev.filter((i) => i.product.id !== pid))}
        onClearCart={() => setCart([])}
        onRequireLogin={() => {
          setCartOpen(false);
          setView('login');
        }}
        onOrderCreated={() => {
          // Live onSnapshot automatically updates Orders view
        }}
      />
    </div>
  );
}
