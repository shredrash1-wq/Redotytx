import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { CartItem, PaymentMethod } from '../types';
import { db, handleFirestoreError, OperationType, sanitizeImageUrl } from '../lib/firebase';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  paymentMethods: PaymentMethod[];
  currencySymbol: string;
  user: User | null;
  onClose: () => void;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onRequireLogin: () => void;
  onOrderCreated: (orderId: string) => void;
}

export function CartDrawer({
  open,
  items,
  paymentMethods,
  currencySymbol,
  user,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onRequireLogin,
  onOrderCreated,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'success'>('bag');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrderId, setConfirmedOrderId] = useState('');

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    const active = paymentMethods.filter((m) => m.isActive);
    if (active.length > 0 && !active.some((m) => m.id === selectedPaymentId)) {
      setSelectedPaymentId(active[0].id);
    }
  }, [paymentMethods, selectedPaymentId]);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.qty, 0);
  const activePayments = paymentMethods.filter((m) => m.isActive);
  const selectedPayment = activePayments.find((m) => m.id === selectedPaymentId) || activePayments[0];

  const handleCopyAccount = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      onRequireLogin();
      return;
    }
    if (!selectedPayment) {
      setErrorMsg('No active payment method is available. Ask the store admin to enable one.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Your bag is empty.');
      return;
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSubmitting(true);
    try {
      await setDoc(doc(db, 'orders', orderId), {
        customerUid: user.uid,
        customerName: customerName.trim().slice(0, 80),
        customerEmail: customerEmail.trim().slice(0, 120),
        customerPhone: customerPhone.trim().slice(0, 30),
        shippingAddress: shippingAddress.trim().slice(0, 300),
        items: items.slice(0, 25).map((item) => ({
          productId: item.product.id,
          name: item.product.name.slice(0, 100),
          price: Number(item.product.price),
          qty: Math.max(1, Math.min(100, item.qty)),
          imageUrl: item.product.imageUrl.slice(0, 500),
          productType: item.product.productType.slice(0, 40),
        })),
        subtotal: Number(subtotal.toFixed(2)),
        paymentMethodId: selectedPayment.id,
        paymentMethodName: selectedPayment.name.slice(0, 60),
        paymentReference: paymentReference.trim().slice(0, 120),
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setConfirmedOrderId(orderId);
      onClearCart();
      setStep('success');
      onOrderCreated(orderId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
    >
      <div className="w-full max-w-lg bg-zinc-950 border-l border-zinc-800 h-full flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-white" />
            <h2 className="text-lg font-semibold text-white">
              {step === 'bag' ? 'Your Bag' : step === 'checkout' ? 'Checkout & Payment' : 'Order Placed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('bag');
              onClose();
            }}
            aria-label="Close bag"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {step === 'success' ? (
            <div className="py-10 text-center space-y-5">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-white">Order Confirmed</h3>
                <p className="text-sm text-zinc-400">
                  Reference <span className="font-mono text-zinc-200">{confirmedOrderId}</span> is now live in your order tracker.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('bag');
                  onClose();
                }}
                className="inline-flex items-center justify-center rounded-xl bg-white text-zinc-950 font-semibold px-6 py-3 text-sm hover:bg-zinc-200"
              >
                Continue Shopping
              </button>
            </div>
          ) : step === 'bag' ? (
            items.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <ShoppingBag className="w-10 h-10 text-zinc-700 mx-auto" />
                <p className="text-sm text-zinc-400">Your bag is currently empty.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {items.map((item) => {
                  const safeImg = sanitizeImageUrl(item.product.imageUrl);
                  return (
                    <div
                      key={item.product.id}
                      className="flex gap-4 p-4 rounded-xl border border-zinc-800 bg-zinc-900/60"
                    >
                      {safeImg ? (
                        <img
                          src={safeImg}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-lg object-cover shrink-0 bg-zinc-900"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-lg bg-zinc-900 border border-zinc-800 shrink-0" />
                      )}

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-white truncate">
                              {item.product.name}
                            </h3>
                            <p className="text-xs text-zinc-400">
                              {item.product.categoryName} · {item.product.productType}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.product.id)}
                            aria-label={`Remove ${item.product.name}`}
                            className="text-zinc-500 hover:text-rose-400 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <div className="inline-flex items-center border border-zinc-700 rounded-lg bg-zinc-950">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.product.id, item.qty - 1)}
                              aria-label="Decrease quantity"
                              className="p-1.5 text-zinc-300 hover:text-white"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-mono text-xs px-3 text-white">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.product.id, item.qty + 1)}
                              aria-label="Increase quantity"
                              className="p-1.5 text-zinc-300 hover:text-white"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="font-mono text-sm font-semibold text-white">
                            {currencySymbol}
                            {(item.product.price * item.qty).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-5">
              {!user && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-amber-100">
                    Sign in to place your order and track delivery live.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireLogin}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white">Shipping Details</h3>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                  />
                  <input
                    type="tel"
                    required
                    minLength={5}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                  />
                </div>
                <textarea
                  required
                  minLength={5}
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Street address, city, postal code"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                />
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white">Payment Option</h3>
                {activePayments.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    No active payment methods configured yet. Add one in the Admin Panel.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {activePayments.map((method) => {
                      const active = selectedPayment?.id === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setSelectedPaymentId(method.id)}
                          className={`text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                            active
                              ? 'border-white bg-zinc-900 text-white'
                              : 'border-zinc-800 bg-zinc-900/40 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {method.qrImageUrl || method.type === 'qr' ? (
                              <QrCode className="w-4 h-4 shrink-0 text-amber-400" />
                            ) : (
                              <CreditCard className="w-4 h-4 shrink-0 text-zinc-400" />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{method.name}</p>
                              <p className="text-xs text-zinc-400 truncate">{method.accountLabel || method.type}</p>
                            </div>
                          </div>
                          <span className="text-xs font-medium shrink-0">
                            {active ? 'Selected' : 'Select'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedPayment && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3">
                    {selectedPayment.instructions && (
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {selectedPayment.instructions}
                      </p>
                    )}

                    {selectedPayment.accountLabel && (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2">
                        <span className="font-mono text-xs text-zinc-200 truncate">
                          {selectedPayment.accountLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyAccount(selectedPayment.accountLabel)}
                          className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white shrink-0"
                        >
                          {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedId ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}

                    {sanitizeImageUrl(selectedPayment.qrImageUrl) && (
                      <div className="bg-white rounded-xl p-3 w-fit mx-auto">
                        <img
                          src={sanitizeImageUrl(selectedPayment.qrImageUrl)}
                          alt={`${selectedPayment.name} QR Code`}
                          referrerPolicy="no-referrer"
                          className="w-44 h-44 object-contain"
                        />
                      </div>
                    )}

                    {selectedPayment.type !== 'cod' && (
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">
                          Transaction / UTR Reference (Optional)
                        </label>
                        <input
                          type="text"
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder="Paste payment reference ID"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/30"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>
          )}
        </div>

        {step !== 'success' && items.length > 0 && (
          <div className="border-t border-zinc-800 p-6 space-y-4 bg-zinc-950">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400">Subtotal</span>
              <span className="font-mono text-lg font-bold text-white">
                {currencySymbol}
                {subtotal.toFixed(2)}
              </span>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full rounded-xl bg-white text-zinc-950 font-semibold py-3.5 px-6 text-sm hover:bg-zinc-200 transition-colors"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="rounded-xl border border-zinc-700 px-4 py-3.5 text-sm font-medium text-zinc-300 hover:text-white"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !user || activePayments.length === 0}
                  className="flex-1 rounded-xl bg-white text-zinc-950 font-semibold py-3.5 px-6 text-sm hover:bg-zinc-200 transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? 'Confirming...'
                    : `Place Order — ${currencySymbol}${subtotal.toFixed(2)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
