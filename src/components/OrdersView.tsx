import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Package, Truck, XCircle } from 'lucide-react';
import type { User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { Order, OrderStatus } from '../types';
import { db, handleFirestoreError, OperationType, sanitizeImageUrl } from '../lib/firebase';

interface OrdersViewProps {
  user: User | null;
  orders: Order[];
  currencySymbol: string;
  onBackToStore: () => void;
  onOpenLogin: () => void;
}

function StatusLabel({ status }: { status: OrderStatus }) {
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
          <Clock className="w-3.5 h-3.5" /> Pending Confirmation
        </span>
      );
    case 'confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300">
          <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
        </span>
      );
    case 'processing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300">
          <Package className="w-3.5 h-3.5" /> Preparing Shipment
        </span>
      );
    case 'shipped':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300">
          <Truck className="w-3.5 h-3.5" /> Shipped
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300">
          <XCircle className="w-3.5 h-3.5" /> Cancelled
        </span>
      );
  }
}

export function OrdersView({
  user,
  orders,
  currencySymbol,
  onBackToStore,
  onOpenLogin,
}: OrdersViewProps) {
  const [cancellingId, setCancellingId] = useState('');

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    } finally {
      setCancellingId('');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Store
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Your Orders</h1>
          <p className="text-sm text-zinc-400">
            Live fulfillment status updated directly by the store team.
          </p>
        </div>
      </div>

      {!user ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-10 text-center space-y-4">
          <p className="text-sm text-zinc-300">Sign in to view and manage your live orders.</p>
          <button
            type="button"
            onClick={onOpenLogin}
            className="rounded-xl bg-white text-zinc-950 font-semibold px-6 py-2.5 text-sm hover:bg-zinc-200"
          >
            Sign In
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-12 text-center space-y-4">
          <Package className="w-10 h-10 text-zinc-600 mx-auto" />
          <p className="text-sm text-zinc-400">You have not placed any orders yet.</p>
          <button
            type="button"
            onClick={onBackToStore}
            className="rounded-xl bg-white text-zinc-950 font-semibold px-5 py-2.5 text-sm hover:bg-zinc-200"
          >
            Browse Catalog
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="font-mono text-zinc-200">{order.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{order.paymentMethodName}</span>
                    {order.paymentReference && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">Ref: {order.paymentReference}</span>
                      </>
                    )}
                  </div>
                  <StatusLabel status={order.status} />
                </div>

                <div className="flex items-center gap-4">
                  <span className="font-mono text-lg font-bold text-white">
                    {currencySymbol}
                    {order.subtotal.toFixed(2)}
                  </span>
                  {order.status === 'pending' && (
                    <button
                      type="button"
                      disabled={cancellingId === order.id}
                      onClick={() => handleCancelOrder(order.id)}
                      className="px-3.5 py-2 rounded-lg border border-rose-500/40 text-xs font-medium text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
                    >
                      {cancellingId === order.id ? 'Cancelling...' : 'Cancel Order'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {order.items.map((item, idx) => (
                  <div
                    key={`${order.id}_${idx}`}
                    className="flex items-center gap-3 rounded-xl bg-zinc-950/70 border border-zinc-800/80 p-3"
                  >
                    {sanitizeImageUrl(item.imageUrl) && (
                      <img
                        src={sanitizeImageUrl(item.imageUrl)}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white truncate">{item.name}</p>
                      <p className="text-xs text-zinc-400 font-mono">
                        Qty {item.qty} × {currencySymbol}
                        {item.price.toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {order.adminNote && (
                <p className="text-xs text-zinc-300 bg-zinc-950/70 border border-zinc-800 rounded-lg px-3.5 py-2.5">
                  Store note: {order.adminNote}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
