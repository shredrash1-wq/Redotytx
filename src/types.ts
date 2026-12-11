import type { Timestamp } from 'firebase/firestore';

export type StoreThemeId = 'none' | 'winter' | 'christmas' | 'summer' | 'gta6' | 'cyber';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface StoreSettings {
  storeName: string;
  tagline: string;
  currencySymbol: string;
  announcementEnabled: boolean;
  announcementText: string;
  trendingBannerEnabled: boolean;
  trendingBannerTitle: string;
  trendingBannerSubtitle: string;
  trendingBannerProductId: string;
  trendingBannerImage: string;
  activeTheme: StoreThemeId;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  categoryId: string;
  categoryName: string;
  productType: string;
  imageUrl: string;
  stock: number;
  isTrending: boolean;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: string;
  instructions: string;
  accountLabel: string;
  qrImageUrl: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  imageUrl: string;
  productType: string;
}

export interface Order {
  id: string;
  customerUid: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  items: OrderItem[];
  subtotal: number;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentReference: string;
  status: OrderStatus;
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt?: Timestamp;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export type AppView = 'store' | 'login' | 'register' | 'orders' | 'admin';
