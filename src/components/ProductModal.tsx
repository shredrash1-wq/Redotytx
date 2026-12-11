import { useState } from 'react';
import { Minus, Package, Plus, ShoppingBag, X } from 'lucide-react';
import type { Product } from '../types';
import { sanitizeImageUrl } from '../lib/firebase';

interface ProductModalProps {
  product: Product | null;
  currencySymbol: string;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number) => void;
}

export function ProductModal({
  product,
  currencySymbol,
  onClose,
  onAddToCart,
}: ProductModalProps) {
  const [qty, setQty] = useState(1);

  if (!product) return null;

  const safeImg = sanitizeImageUrl(product.imageUrl);
  const maxQty = Math.max(1, product.stock);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="bg-zinc-900 border border-zinc-800 w-full max-w-4xl rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span>{product.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span>{product.productType}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 overflow-y-auto">
          <div className="md:col-span-6 bg-zinc-950 flex items-center justify-center p-6">
            {safeImg ? (
              <img
                src={safeImg}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-full aspect-[4/3] object-cover rounded-xl"
              />
            ) : (
              <div className="w-full aspect-[4/3] rounded-xl bg-zinc-900 border border-zinc-800 flex flex-col items-center justify-center text-zinc-500 gap-2">
                <Package className="w-8 h-8" />
                <span className="text-xs">{product.name}</span>
              </div>
            )}
          </div>

          <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <h2 className="text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                  {product.name}
                </h2>
                <div className="flex items-center gap-3 text-sm text-zinc-400">
                  <span className="font-mono text-2xl font-semibold text-white">
                    {currencySymbol}
                    {product.price.toFixed(2)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}</span>
                </div>
              </div>

              <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            </div>

            <div className="space-y-4 pt-4 border-t border-zinc-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Quantity</span>
                <div className="inline-flex items-center border border-zinc-700 rounded-lg bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2.5 text-zinc-300 hover:text-white disabled:opacity-40"
                    disabled={qty <= 1}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-sm px-4 text-white">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    aria-label="Increase quantity"
                    className="p-2.5 text-zinc-300 hover:text-white disabled:opacity-40"
                    disabled={qty >= maxQty}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  onAddToCart(product, qty);
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-zinc-950 font-semibold py-3.5 px-6 text-sm hover:bg-zinc-200 transition-colors disabled:opacity-40"
              >
                <ShoppingBag className="w-4 h-4" />
                {product.stock > 0
                  ? `Add to Bag — ${currencySymbol}${(product.price * qty).toFixed(2)}`
                  : 'Sold Out'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
