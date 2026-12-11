import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FolderPlus,
  ImagePlus,
  Layers,
  Megaphone,
  Package,
  Palette,
  Plus,
  QrCode,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  AdminRecord,
  Category,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
  StoreThemeId,
} from '../types';
import {
  PRODUCT_TYPE_PRESETS,
  STARTER_CATEGORIES,
  STARTER_PAYMENT_METHODS,
  STARTER_PRODUCTS,
  THEME_OPTIONS,
} from '../data/defaults';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeImageUrl,
  signInWithPopup,
} from '../lib/firebase';

interface AdminPanelProps {
  user: User | null;
  isFirestoreAdmin: boolean;
  adminToken: string;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  paymentMethods: PaymentMethod[];
  onBackToStore: () => void;
  onAdminLogout: () => void;
}

type AdminTab = 'overview' | 'orders' | 'products' | 'categories' | 'payments' | 'appearance' | 'access';

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'category'
  );
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1000;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminPanel({
  user,
  isFirestoreAdmin,
  adminToken,
  settings,
  categories,
  products,
  paymentMethods,
  onBackToStore,
  onAdminLogout,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Orders live state (Admin only)
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFilter, setOrderFilter] = useState<'active' | OrderStatus | 'all'>('active');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  // Admins list
  const [adminRecords, setAdminRecords] = useState<AdminRecord[]>([]);
  const [grantUid, setGrantUid] = useState('');
  const [grantEmail, setGrantEmail] = useState('admin@gmail.com');
  const [newAdminPasscode, setNewAdminPasscode] = useState('');

  // Settings form state
  const [storeName, setStoreName] = useState(settings.storeName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [announcementEnabled, setAnnouncementEnabled] = useState(settings.announcementEnabled);
  const [announcementText, setAnnouncementText] = useState(settings.announcementText);
  const [trendingEnabled, setTrendingEnabled] = useState(settings.trendingBannerEnabled);
  const [trendingTitle, setTrendingTitle] = useState(settings.trendingBannerTitle);
  const [trendingSubtitle, setTrendingSubtitle] = useState(settings.trendingBannerSubtitle);
  const [trendingProductId, setTrendingProductId] = useState(settings.trendingBannerProductId);
  const [trendingImage, setTrendingImage] = useState(settings.trendingBannerImage);
  const [activeTheme, setActiveTheme] = useState<StoreThemeId>(settings.activeTheme);

  useEffect(() => {
    setStoreName(settings.storeName);
    setTagline(settings.tagline);
    setCurrencySymbol(settings.currencySymbol);
    setAnnouncementEnabled(settings.announcementEnabled);
    setAnnouncementText(settings.announcementText);
    setTrendingEnabled(settings.trendingBannerEnabled);
    setTrendingTitle(settings.trendingBannerTitle);
    setTrendingSubtitle(settings.trendingBannerSubtitle);
    setTrendingProductId(settings.trendingBannerProductId);
    setTrendingImage(settings.trendingBannerImage);
    setActiveTheme(settings.activeTheme);
  }, [settings]);

  // Category form state
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState(1);

  // Product form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPrice, setProdPrice] = useState('99');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodType, setProdType] = useState('Physical');
  const [prodCustomType, setProdCustomType] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('/src/assets/images/prod_stealth_hoodie_1796995371537.jpg');
  const [prodStock, setProdStock] = useState('20');
  const [prodTrending, setProdTrending] = useState(false);
  const [prodActive, setProdActive] = useState(true);

  // Payment form state
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [payName, setPayName] = useState('');
  const [payType, setPayType] = useState('qr');
  const [payAccountLabel, setPayAccountLabel] = useState('');
  const [payInstructions, setPayInstructions] = useState('');
  const [payQrUrl, setPayQrUrl] = useState('');
  const [payActive, setPayActive] = useState(true);

  useEffect(() => {
    if (!prodCategoryId && categories.length > 0) {
      setProdCategoryId(categories[0].id);
    }
  }, [categories, prodCategoryId]);

  useEffect(() => {
    if (!isFirestoreAdmin) return;
    const ordersQ = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100));
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const adminsQ = query(collection(db, 'admins'), limit(30));
    const unsubAdmins = onSnapshot(
      adminsQ,
      (snap) => {
        setAdminRecords(snap.docs.map((d) => d.data() as AdminRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    return () => {
      unsubOrders();
      unsubAdmins();
    };
  }, [isFirestoreAdmin]);

  const notifySuccess = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 3500);
  };

  const requireFirestoreAdmin = (): string | null => {
    if (!isFirestoreAdmin || !auth.currentUser) {
      setErrorMessage(
        'Cloud sync requires Google Admin authorization (laxer999x@gmail.com) or an authorized admin UID. Click "Authorize Cloud Sync" above.'
      );
      return null;
    }
    return auth.currentUser.uid;
  };

  const uploadImageFile = async (file: File): Promise<string> => {
    const dataUrl = await compressImageToDataUrl(file);
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    if (adminToken) headers['X-Admin-Token'] = adminToken;

    const res = await fetch('/api/upload', {
      method: 'POST',
      headers,
      body: JSON.stringify({ dataUrl, filename: file.name }),
    });
    const json = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !json.url) {
      throw new Error(json.error || 'Image upload failed.');
    }
    return json.url;
  };

  const handleSeedStarterCatalog = async () => {
    const uid = requireFirestoreAdmin();
    if (!uid) return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      for (const cat of STARTER_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.id), {
          ...cat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const prod of STARTER_PRODUCTS) {
        batch.set(doc(db, 'products', prod.id), {
          ...prod,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const pay of STARTER_PAYMENT_METHODS) {
        batch.set(doc(db, 'paymentMethods', pay.id), {
          ...pay,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'storeSettings', 'main'), {
        storeName: storeName.trim() || 'Undetected Store',
        tagline: tagline.trim(),
        currencySymbol: currencySymbol.trim() || '$',
        announcementEnabled,
        announcementText,
        trendingBannerEnabled: trendingEnabled,
        trendingBannerTitle: trendingTitle,
        trendingBannerSubtitle: trendingSubtitle,
        trendingBannerProductId: trendingProductId,
        trendingBannerImage: trendingImage,
        activeTheme,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      await batch.commit();
      notifySuccess('Starter categories, products, and payment methods published live to Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (overrideTheme?: StoreThemeId) => {
    const uid = requireFirestoreAdmin();
    if (!uid) return;
    const chosenTheme = overrideTheme ?? activeTheme;
    setBusy(true);
    try {
      await setDoc(doc(db, 'storeSettings', 'main'), {
        storeName: (storeName.trim() || 'Undetected Store').slice(0, 60),
        tagline: tagline.trim().slice(0, 140),
        currencySymbol: (currencySymbol.trim() || '$').slice(0, 6),
        announcementEnabled,
        announcementText: announcementText.trim().slice(0, 200),
        trendingBannerEnabled: trendingEnabled,
        trendingBannerTitle: trendingTitle.trim().slice(0, 80),
        trendingBannerSubtitle: trendingSubtitle.trim().slice(0, 160),
        trendingBannerProductId: trendingProductId.trim().slice(0, 128),
        trendingBannerImage: trendingImage.trim().slice(0, 500),
        activeTheme: chosenTheme,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      if (overrideTheme) setActiveTheme(overrideTheme);
      notifySuccess('Store settings synced live to all devices.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'storeSettings/main');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = requireFirestoreAdmin();
    if (!uid) return;
    if (!catName.trim()) return;
    setBusy(true);
    const id = editingCategoryId || `cat_${slugify(catName)}_${Date.now().toString(36)}`;
    try {
      if (editingCategoryId) {
        await updateDoc(doc(db, 'categories', id), {
          name: catName.trim().slice(0, 60),
          slug: slugify(catName).slice(0, 60),
          description: catDesc.trim().slice(0, 200),
          sortOrder: Number(catOrder) || 1,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'categories', id), {
          name: catName.trim().slice(0, 60),
          slug: slugify(catName).slice(0, 60),
          description: catDesc.trim().slice(0, 200),
          sortOrder: Number(catOrder) || 1,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setEditingCategoryId(null);
      setCatName('');
      setCatDesc('');
      setCatOrder(categories.length + 1);
      notifySuccess('Category saved live.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!requireFirestoreAdmin()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'categories', id));
      notifySuccess('Category deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireFirestoreAdmin()) return;
    const chosenCategory = categories.find((c) => c.id === prodCategoryId);
    if (!chosenCategory) {
      setErrorMessage('Please create or select a category first.');
      return;
    }
    const finalType = (prodCustomType.trim() || prodType || 'Physical').slice(0, 40);
    const id = editingProductId || `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setBusy(true);
    try {
      const payload = {
        name: prodName.trim().slice(0, 100),
        description: prodDesc.trim().slice(0, 1000),
        price: Math.max(0, Number(prodPrice) || 0),
        categoryId: chosenCategory.id,
        categoryName: chosenCategory.name.slice(0, 60),
        productType: finalType,
        imageUrl: (prodImageUrl.trim() || '/src/assets/images/prod_stealth_hoodie_1796995371537.jpg').slice(0, 500),
        stock: Math.max(0, Math.floor(Number(prodStock) || 0)),
        isTrending: prodTrending,
        isActive: prodActive,
        updatedAt: serverTimestamp(),
      };
      if (editingProductId) {
        await updateDoc(doc(db, 'products', id), payload);
      } else {
        await setDoc(doc(db, 'products', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setEditingProductId(null);
      setProdName('');
      setProdDesc('');
      setProdPrice('99');
      setProdCustomType('');
      setProdStock('20');
      setProdTrending(false);
      setProdActive(true);
      notifySuccess('Product saved and pushed live to storefront.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!requireFirestoreAdmin()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'products', id));
      notifySuccess('Product removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireFirestoreAdmin()) return;
    const id = editingPaymentId || `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    setBusy(true);
    try {
      const payload = {
        name: payName.trim().slice(0, 60),
        type: (payType.trim() || 'custom').slice(0, 30),
        accountLabel: payAccountLabel.trim().slice(0, 120),
        instructions: payInstructions.trim().slice(0, 500),
        qrImageUrl: payQrUrl.trim().slice(0, 500),
        isActive: payActive,
        updatedAt: serverTimestamp(),
      };
      if (editingPaymentId) {
        await updateDoc(doc(db, 'paymentMethods', id), payload);
      } else {
        await setDoc(doc(db, 'paymentMethods', id), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setEditingPaymentId(null);
      setPayName('');
      setPayType('qr');
      setPayAccountLabel('');
      setPayInstructions('');
      setPayQrUrl('');
      setPayActive(true);
      notifySuccess('Payment option saved live.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `paymentMethods/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePayment = async (id: string) => {
    if (!requireFirestoreAdmin()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'paymentMethods', id));
      notifySuccess('Payment method deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `paymentMethods/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!requireFirestoreAdmin()) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        adminNote: (adminNotes[orderId] ?? '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      notifySuccess(`Order ${orderId} updated to ${status}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleGrantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = requireFirestoreAdmin();
    if (!uid) return;
    const targetUid = grantUid.trim();
    if (!targetUid) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        email: grantEmail.trim().slice(0, 120),
        grantedBy: uid,
        createdAt: serverTimestamp(),
      });
      setGrantUid('');
      notifySuccess('Admin UID authorized in Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${targetUid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleChangeAdminPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAdminPasscode.length < 6) {
      setErrorMessage('Passcode must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      if (adminToken) headers['X-Admin-Token'] = adminToken;

      const res = await fetch('/api/admin/change-passcode', {
        method: 'POST',
        headers,
        body: JSON.stringify({ newPasscode: newAdminPasscode }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMessage(json.error || 'Could not update passcode.');
        return;
      }
      setNewAdminPasscode('');
      notifySuccess('Password for admin@gmail.com updated securely on the server.');
    } catch {
      setErrorMessage('Failed to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadTrigger = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onUrl: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErrorMessage('');
    try {
      const url = await uploadImageFile(file);
      onUrl(url);
      notifySuccess('Image uploaded successfully.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const activeOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'delivered');
  const filteredOrders = orders.filter((o) => {
    if (orderFilter === 'all') return true;
    if (orderFilter === 'active') return o.status !== 'cancelled' && o.status !== 'delivered';
    return o.status === orderFilter;
  });

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'orders', label: `Orders (${activeOrders.length})`, icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <Layers className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments & QR', icon: <QrCode className="w-4 h-4" /> },
    { id: 'appearance', label: 'Themes & Banners', icon: <Palette className="w-4 h-4" /> },
    { id: 'access', label: 'Access', icon: <ShieldAlert className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Top Admin Header */}
      <header className="border-b border-zinc-800 bg-zinc-950/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" /> Storefront
            </button>
            <h1 className="text-lg font-bold tracking-tight text-white truncate">
              {settings.storeName} Admin
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onAdminLogout}
              className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900 whitespace-nowrap"
            >
              Exit Admin
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Cloud Sync Gate Banner */}
        {!isFirestoreAdmin && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                Connect Google Admin for Live Cloud Writes
              </p>
              <p className="text-xs text-amber-100/80">
                Sign in with <span className="font-mono">laxer999x@gmail.com</span> once to push live products, categories, QR payments, and themes across every connected PC & phone.
                {user?.uid && (
                  <span className="block mt-1 font-mono text-[11px] text-amber-200">
                    Current signed-in UID: {user.uid}
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signInWithPopup(auth, googleProvider)}
              className="px-4 py-2.5 rounded-xl bg-amber-400 text-zinc-950 font-semibold text-xs hover:bg-amber-300 whitespace-nowrap shrink-0"
            >
              Authorize Cloud Sync with Google
            </button>
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {errorMessage}
          </div>
        )}

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-zinc-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-1">
                <p className="text-xs text-zinc-400">Active Orders</p>
                <p className="font-mono text-3xl font-bold text-white">{activeOrders.length}</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-1">
                <p className="text-xs text-zinc-400">Live Products</p>
                <p className="font-mono text-3xl font-bold text-white">{products.length}</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-1">
                <p className="text-xs text-zinc-400">Categories</p>
                <p className="font-mono text-3xl font-bold text-white">{categories.length}</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-1">
                <p className="text-xs text-zinc-400">Active Theme</p>
                <p className="text-xl font-bold text-white capitalize">
                  {THEME_OPTIONS.find((t) => t.id === settings.activeTheme)?.name || 'Off'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-white">Starter Storefront Catalog</h2>
                <p className="text-xs text-zinc-400 max-w-xl">
                  Publish the 4 starter categories, 5 studio products, and 2 default payment options directly into your live Firestore database so you can edit or customize them immediately.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || !isFirestoreAdmin}
                onClick={handleSeedStarterCatalog}
                className="px-5 py-2.5 rounded-xl bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Publish Starter Catalog
              </button>
            </div>
          </div>
        )}

        {/* ORDERS TAB */}
        {tab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              {(['active', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'all'] as const).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setOrderFilter(f)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                      orderFilter === f
                        ? 'bg-white text-zinc-950'
                        : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                    }`}
                  >
                    {f}
                  </button>
                )
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-12 text-center text-sm text-zinc-400">
                No orders match this filter.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-800">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                          <span className="font-mono text-white font-semibold">{order.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.customerName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.customerPhone}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.customerEmail}</span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          Ship to: {order.shippingAddress}
                        </p>
                        <p className="text-xs text-zinc-300">
                          Payment: {order.paymentMethodName}
                          {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono text-lg font-bold text-white">
                          {settings.currencySymbol}
                          {order.subtotal.toFixed(2)}
                        </span>
                        <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                          {order.status}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {order.items.map((item, idx) => (
                        <div
                          key={`${order.id}_${idx}`}
                          className="flex items-center gap-3 rounded-xl bg-zinc-950 border border-zinc-800 p-2.5"
                        >
                          {sanitizeImageUrl(item.imageUrl) && (
                            <img
                              src={sanitizeImageUrl(item.imageUrl)}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-white truncate">{item.name}</p>
                            <p className="text-[11px] text-zinc-400 font-mono">
                              Qty {item.qty} × {settings.currencySymbol}
                              {item.price.toFixed(2)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                      <input
                        type="text"
                        value={adminNotes[order.id] ?? order.adminNote ?? ''}
                        onChange={(e) =>
                          setAdminNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Optional customer note or tracking number"
                        className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-white placeholder-zinc-500"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        {(['confirmed', 'processing', 'shipped', 'delivered'] as OrderStatus[]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy || order.status === st}
                              onClick={() => handleUpdateOrderStatus(order.id, st)}
                              className="px-3 py-2 rounded-lg border border-zinc-700 text-xs font-medium capitalize text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
                            >
                              {st}
                            </button>
                          )
                        )}
                        {order.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateOrderStatus(order.id, 'cancelled')}
                            className="px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
                          >
                            Cancel Order
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PRODUCTS TAB */}
        {tab === 'products' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSaveProduct}
              className="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  {editingProductId ? 'Edit Product' : 'Add New Product'}
                </h2>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProductId(null);
                      setProdName('');
                      setProdDesc('');
                    }}
                    className="text-xs text-zinc-400 hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Stealth Carbon Hoodie"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Price ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Stock</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Category</label>
                  <select
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
                  >
                    {categories.length === 0 && <option value="">No categories yet</option>}
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Product Type</label>
                  <select
                    value={prodType}
                    onChange={(e) => setProdType(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
                  >
                    {PRODUCT_TYPE_PRESETS.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Or Custom Product Type (Optional)
                </label>
                <input
                  type="text"
                  value={prodCustomType}
                  onChange={(e) => setProdCustomType(e.target.value)}
                  placeholder="e.g. Digital Key, Collector Edition"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Product Photo (Upload or URL)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    placeholder="https://... or upload"
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-xs font-medium text-white cursor-pointer shrink-0">
                    <ImagePlus className="w-4 h-4" />
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadTrigger(e, setProdImageUrl)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Materials, sizing, features, and delivery info"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodTrending}
                    onChange={(e) => setProdTrending(e.target.checked)}
                    className="rounded border-zinc-700"
                  />
                  Mark as Trending
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodActive}
                    onChange={(e) => setProdActive(e.target.checked)}
                    className="rounded border-zinc-700"
                  />
                  Visible in Store
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {editingProductId ? 'Update Product' : 'Publish Product'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {products.length === 0 ? (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
                  No live products in Firestore yet. Add one on the left or publish the starter catalog from Overview.
                </div>
              ) : (
                products.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <img
                        src={sanitizeImageUrl(prod.imageUrl)}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover bg-zinc-950 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-white truncate">{prod.name}</p>
                        <p className="text-xs text-zinc-400">
                          {prod.categoryName} · {prod.productType} · Stock {prod.stock}
                        </p>
                        <p className="font-mono text-xs font-semibold text-white">
                          {settings.currencySymbol}
                          {prod.price.toFixed(2)}
                          {prod.isTrending ? ' · Trending' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProductId(prod.id);
                          setProdName(prod.name);
                          setProdDesc(prod.description);
                          setProdPrice(String(prod.price));
                          setProdCategoryId(prod.categoryId);
                          setProdType(
                            PRODUCT_TYPE_PRESETS.includes(prod.productType)
                              ? prod.productType
                              : 'Physical'
                          );
                          setProdCustomType(
                            PRODUCT_TYPE_PRESETS.includes(prod.productType) ? '' : prod.productType
                          );
                          setProdImageUrl(prod.imageUrl);
                          setProdStock(String(prod.stock));
                          setProdTrending(prod.isTrending);
                          setProdActive(prod.isActive);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="p-2 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10"
                        aria-label={`Delete ${prod.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* CATEGORIES TAB */}
        {tab === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSaveCategory}
              className="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-white">
                {editingCategoryId ? 'Edit Category' : 'Add Category'}
              </h2>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Category Name</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Digital Keys, Streetwear"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Description</label>
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Short description for this collection"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Display Order</label>
                <input
                  type="number"
                  min="0"
                  value={catOrder}
                  onChange={(e) => setCatOrder(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4" />
                {editingCategoryId ? 'Update Category' : 'Add Category'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{cat.name}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {cat.description || cat.slug} · Order {cat.sortOrder}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCategoryId(cat.id);
                        setCatName(cat.name);
                        setCatDesc(cat.description);
                        setCatOrder(cat.sortOrder);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="p-2 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10"
                      aria-label={`Delete ${cat.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PAYMENTS & QR TAB */}
        {tab === 'payments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSavePayment}
              className="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-white">
                {editingPaymentId ? 'Edit Payment Option' : 'Create Custom Payment Option'}
              </h2>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Payment Method Name</label>
                <input
                  type="text"
                  required
                  value={payName}
                  onChange={(e) => setPayName(e.target.value)}
                  placeholder="e.g. GPay / PhonePe QR, USDT TRC20, Bank"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Payment Type</label>
                <input
                  type="text"
                  required
                  value={payType}
                  onChange={(e) => setPayType(e.target.value)}
                  placeholder="qr, cod, bank, crypto, or custom"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  UPI ID / Wallet / Account Details
                </label>
                <input
                  type="text"
                  value={payAccountLabel}
                  onChange={(e) => setPayAccountLabel(e.target.value)}
                  placeholder="merchant@upi or wallet address"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Payment QR Code Image (Upload or URL)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={payQrUrl}
                    onChange={(e) => setPayQrUrl(e.target.value)}
                    placeholder="Upload QR photo or paste image URL"
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-xs font-medium text-white cursor-pointer shrink-0">
                    <Upload className="w-4 h-4" />
                    QR
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleUploadTrigger(e, setPayQrUrl)}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Checkout Instructions</label>
                <textarea
                  rows={2}
                  value={payInstructions}
                  onChange={(e) => setPayInstructions(e.target.value)}
                  placeholder="Scan QR and enter transaction ID at checkout."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payActive}
                  onChange={(e) => setPayActive(e.target.checked)}
                />
                Enabled at Checkout
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
              >
                <CreditCard className="w-4 h-4" />
                {editingPaymentId ? 'Update Payment Option' : 'Add Payment Option'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {paymentMethods.map((method) => (
                <div
                  key={method.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    {sanitizeImageUrl(method.qrImageUrl) ? (
                      <img
                        src={sanitizeImageUrl(method.qrImageUrl)}
                        alt={method.name}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl bg-white object-contain p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center shrink-0">
                        <QrCode className="w-6 h-6 text-zinc-500" />
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-white">{method.name}</p>
                      <p className="text-xs text-zinc-400 font-mono truncate">
                        {method.accountLabel || method.type}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {method.isActive ? 'Active at checkout' : 'Disabled'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPaymentId(method.id);
                        setPayName(method.name);
                        setPayType(method.type);
                        setPayAccountLabel(method.accountLabel);
                        setPayInstructions(method.instructions);
                        setPayQrUrl(method.qrImageUrl);
                        setPayActive(method.isActive);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePayment(method.id)}
                      className="p-2 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10"
                      aria-label={`Delete ${method.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* THEMES, STORE NAME, ANNOUNCEMENTS & TRENDING BANNER TAB */}
        {tab === 'appearance' && (
          <div className="space-y-8">
            {/* Seasonal Themes Switcher (Default Off) */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-white">Live Storefront Themes</h2>
                <p className="text-xs text-zinc-400">
                  All seasonal effects are OFF by default. Click any theme to activate it live for every visitor across phone and desktop.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {THEME_OPTIONS.map((t) => {
                  const selected = activeTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveSettings(t.id)}
                      className={`text-left rounded-xl border p-4 transition-all space-y-2 ${
                        selected
                          ? 'border-white bg-zinc-950'
                          : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className={`w-3.5 h-3.5 rounded-full ${t.accentPreview}`} />
                          <span className="text-sm font-semibold text-white">{t.name}</span>
                        </div>
                        <span className="text-[11px] font-medium text-zinc-400">
                          {selected ? 'Active' : 'Activate'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{t.summary}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Brand & Announcements */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-amber-400" />
                  <h2 className="text-base font-semibold text-white">Store Name & Announcements</h2>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Website / Store Name</label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-zinc-400 mb-1">Tagline</label>
                    <input
                      type="text"
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Currency</label>
                    <input
                      type="text"
                      value={currencySymbol}
                      onChange={(e) => setCurrencySymbol(e.target.value)}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white font-mono"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={announcementEnabled}
                    onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                  />
                  Show Announcement Banner on Storefront
                </label>
                <input
                  type="text"
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="Write your announcement message..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveSettings()}
                  className="w-full rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
                >
                  Save Brand & Announcement
                </button>
              </section>

              {/* Trending Product Banner */}
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  <h2 className="text-base font-semibold text-white">Trending Product Banner</h2>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trendingEnabled}
                    onChange={(e) => setTrendingEnabled(e.target.checked)}
                  />
                  Show Trending Showcase Banner
                </label>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Banner Headline</label>
                  <input
                    type="text"
                    value={trendingTitle}
                    onChange={(e) => setTrendingTitle(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Banner Subtitle</label>
                  <input
                    type="text"
                    value={trendingSubtitle}
                    onChange={(e) => setTrendingSubtitle(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Linked Product</label>
                  <select
                    value={trendingProductId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setTrendingProductId(pid);
                      const found = products.find((p) => p.id === pid);
                      if (found) setTrendingImage(found.imageUrl);
                    }}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white"
                  >
                    <option value="">None (Custom Banner Only)</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Banner Image (Upload or URL)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={trendingImage}
                      onChange={(e) => setTrendingImage(e.target.value)}
                      className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-xs font-medium text-white cursor-pointer shrink-0">
                      <Upload className="w-4 h-4" />
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleUploadTrigger(e, setTrendingImage)}
                      />
                    </label>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveSettings()}
                  className="w-full rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
                >
                  Publish Trending Banner
                </button>
              </section>
            </div>
          </div>
        )}

        {/* ACCESS TAB */}
        {tab === 'access' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-6">
              <form
                onSubmit={handleChangeAdminPasscode}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
              >
                <h2 className="text-base font-semibold text-white">admin@gmail.com Portal Password</h2>
                <p className="text-xs text-zinc-400">
                  Update the password for <span className="font-mono text-zinc-200">admin@gmail.com</span> stored securely as a salted hash on the server.
                </p>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">New Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newAdminPasscode}
                    onChange={(e) => setNewAdminPasscode(e.target.value)}
                    placeholder="Enter new admin password"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
                >
                  Update Admin Password
                </button>
              </form>

              <form
                onSubmit={handleGrantAdmin}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
              >
                <h2 className="text-base font-semibold text-white">Authorize Additional Admin UID</h2>
                <p className="text-xs text-zinc-400">
                  Grant Firestore write permissions to another Firebase user UID (such as your Email/Password admin@gmail.com account).
                </p>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Firebase User UID</label>
                  <input
                    type="text"
                    required
                    value={grantUid}
                    onChange={(e) => setGrantUid(e.target.value)}
                    placeholder="Paste Firebase UID"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Admin Email</label>
                  <input
                    type="email"
                    required
                    value={grantEmail}
                    onChange={(e) => setGrantEmail(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-white text-zinc-950 font-semibold py-3 text-sm hover:bg-zinc-200 disabled:opacity-50"
                >
                  Grant Admin Access
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
                <p className="text-sm font-semibold text-white">laxer999x@gmail.com</p>
                <p className="text-xs text-zinc-400">Verified Store Owner (Google Sign-In)</p>
              </div>
              {adminRecords.map((rec) => (
                <div
                  key={rec.uid}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex items-center justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{rec.email}</p>
                    <p className="text-xs font-mono text-zinc-400">{rec.uid}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
