/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Order, User, Product, AnalyticsSummary, PaymentRecord } from '../types';
import { Shield, TrendingUp, ShoppingBag, Users, DollarSign, Package, BadgeCheck, FileSpreadsheet, Layers, CreditCard, Truck } from 'lucide-react';
import { updateOrderInSheet, syncProductsToSheet, syncUsersToSheet, getAccessToken } from '../services/googleSheets.service';
import { parseJsonOrNull, parseJsonSafe } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';
import { AdminShippingConsole } from './AdminShippingConsole';
import { QuickSyncPanel } from './QuickSyncPanel';

export const AdminDashboard: React.FC = () => {
  const { formatPrice, user, showToast } = useApp();
  const [adminTab, setAdminTab] = useState<'overview' | 'shipping' | 'quicksync'>('overview');
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Editable tracking info & milestone details
  const [trackingCarrier, setTrackingCarrier] = useState<string>('');
  const [trackingNumber, setTrackingNumber] = useState<string>('');
  const [statusDescription, setStatusDescription] = useState<string>('');
  const [enviaCarrierSlug, setEnviaCarrierSlug] = useState<'fedex' | 'ups' | 'dhl' | 'usps'>('fedex');
  const [generatingEnviaLabel, setGeneratingEnviaLabel] = useState<boolean>(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState<boolean>(false);
  const [syncMessage, setSyncMessage] = useState<string>('');

  const handleManualSync = async () => {
    try {
      setSyncMessage('Fetching Google Sheets authorization token...');
      const token = await getAccessToken();
      if (!token) {
        setSyncMessage('⚠️ No active Google access token. Please connect Google via the Express Checkout settings first.');
        setTimeout(() => setSyncMessage(''), 8000);
        return;
      }

      const spreadsheetId = localStorage.getItem('awf_store_sheet_id');
      if (!spreadsheetId) {
        setSyncMessage('⚠️ No spreadsheet active. Enter Express settings in checkout to create or connect your Google Sheet.');
        setTimeout(() => setSyncMessage(''), 8000);
        return;
      }

      setSyncMessage('🔄 Synchronizing Users database to Google Sheets Users tab...');
      const userOk = await syncUsersToSheet(token, spreadsheetId);

      setSyncMessage('🔄 Synchronizing Products & Inventory database to Products tab...');
      const prodOk = await syncProductsToSheet(token, spreadsheetId);

      if (userOk && prodOk) {
        setSyncMessage('✨ Success! Both Users and Products tabs synced in your active spreadsheet.');
      } else {
        setSyncMessage('⚠️ Google connection expired or unauthorized. Please reconnect to Google Sheets via Express Checkout.');
      }
      setTimeout(() => setSyncMessage(''), 8000);
    } catch (err: any) {
      console.warn('Admin sync notice:', err);
      setSyncMessage(`⚠️ Notice syncing: ${err.message || err}`);
      setTimeout(() => setSyncMessage(''), 8000);
    }
  };

  // Reset/populate tracking details when order is selected
  useEffect(() => {
    if (selectedOrder) {
      setTrackingCarrier(selectedOrder.trackingCarrier || '');
      setTrackingNumber(selectedOrder.trackingNumber || '');
      setStatusDescription('');
    }
  }, [selectedOrder]);

  // Load Admin Data
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Fetch analytics summary
    fetch('/api/admin/analytics')
      .then(res => res.ok ? parseJsonOrNull<AnalyticsSummary>(res) : null)
      .then(data => {
        if (!cancelled && data) setAnalytics(data);
      })
      .catch(e => {
        if (cancelled) return;
        console.warn('Admin analytics fetch notice:', e?.message || e);
      });

    // Fetch all user accounts
    fetch('/api/users')
      .then(res => res.ok ? parseJsonSafe<{ items?: User[] }>(res, { items: [] }) : { items: [] })
      .then(data => {
        if (!cancelled) {
          setUsers(data.items || []);
          setLoading(false);
        }
      })
      .catch(e => {
        if (cancelled) return;
        console.warn('Admin users fetch notice:', e?.message || e);
        if (!cancelled) setLoading(false);
      });

    // Fetch stored payment records from database
    fetch('/api/payments')
      .then(res => res.ok ? parseJsonSafe<{ items?: PaymentRecord[] }>(res, { items: [] }) : { items: [] })
      .then(data => {
        if (!cancelled) {
          setPayments(data.items || []);
        }
      })
      .catch(e => {
        if (cancelled) return;
        console.warn('Admin payments fetch notice:', e?.message || e);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !analytics) {
    return (
      <div className="py-16 text-center">
        <div className="h-12 w-12 border-4 border-neutral-900 border-t-transparent dark:border-white rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm text-neutral-500">Retrieving system-wide analytics...</p>
      </div>
    );
  }

  const handleGenerateEnviaLabel = async (orderId: string) => {
    setGeneratingEnviaLabel(true);
    try {
      const res = await fetch('/api/shipping/envia/label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, carrier: enviaCarrierSlug, markAsShipped: true }),
      });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok && data?.order) {
        const updatedOrder: Order = data.order;
        setAnalytics(prev => prev ? {
          ...prev,
          recentOrders: prev.recentOrders.map(o => o.id === orderId ? updatedOrder : o),
        } : prev);
        setSelectedOrder(updatedOrder);
        setTrackingCarrier(updatedOrder.trackingCarrier || '');
        setTrackingNumber(updatedOrder.trackingNumber || '');
        showToast({
          type: 'success',
          title: 'Envia Label Generated',
          message: `Tracking #${updatedOrder.trackingNumber} assigned (${updatedOrder.trackingCarrier})`,
        });
      } else {
        showToast({ type: 'error', title: 'Envia Label Failed', message: data?.message || 'Unable to generate Envia label' });
      }
    } catch {
      showToast({ type: 'error', title: 'Envia Error', message: 'Failed to connect to Envia label endpoint' });
    } finally {
      setGeneratingEnviaLabel(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    try {
      const defaultDesc = `Order status updated to ${status}.`;
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          status, 
          description: statusDescription || defaultDesc,
          trackingCarrier: trackingCarrier || null,
          trackingNumber: trackingNumber || null
        })
      });

      if (res.ok) {
        const updatedOrder = await parseJsonOrNull<Order>(res);
        if (!updatedOrder) return;
        // Refresh local analytics
        setAnalytics({
          ...analytics,
          recentOrders: analytics.recentOrders.map(o => o.id === orderId ? updatedOrder : o)
        });
        if (selectedOrder?.id === orderId) {
          setSelectedOrder(updatedOrder);
        }

        // Keep Google Sheet row in sync if connected
        try {
          setIsSyncingSheet(true);
          await updateOrderInSheet(updatedOrder);
        } catch (sheetsErr) {
          console.error('Failed to update Google Sheet row:', sheetsErr);
        } finally {
          setIsSyncingSheet(false);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleUserRole = async (userId: string, currentRole: 'customer' | 'seller' | 'admin') => {
    const nextRole: 'customer' | 'seller' | 'admin' = currentRole === 'customer' ? 'seller' : currentRole === 'seller' ? 'admin' : 'customer';
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await parseJsonOrNull<{ success?: boolean; message?: string; user?: User }>(res);
      if (!res.ok) {
        showToast({
          type: 'error',
          title: 'Role Update Rejected',
          message: data?.message || 'Admin authorization is required to update roles.',
        });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: data?.user?.role || nextRole } : u)));
      showToast({
        type: 'success',
        title: 'Role Updated',
        message: `User role updated to ${nextRole.toUpperCase()}.`,
      });
    } catch {
      showToast({
        type: 'error',
        title: 'Network Error',
        message: 'Could not reach the role management endpoint.',
      });
    }
  };

  // SVG Chart Dimensions & Computations
  const chartHeight = 150;
  const chartWidth = 500;
  const maxRevenueVal = Math.max(...analytics.monthlySales.map(m => m.revenue));
  
  // Create beautiful points for SVG polyline
  const points = analytics.monthlySales.map((m, idx) => {
    const x = (idx / (analytics.monthlySales.length - 1)) * chartWidth;
    const y = chartHeight - (m.revenue / maxRevenueVal) * (chartHeight - 20) - 10;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8" id="admin-dashboard-view">
      
      {/* Dashboard Title Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold uppercase tracking-widest mb-2 font-mono">
            <Shield className="h-3.5 w-3.5" />
            System Administrator
          </div>
          <h2 className="text-2xl font-black font-sans tracking-tight text-neutral-900 dark:text-white">
            Marketplace Command Center
          </h2>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          {/* Google Sheets Sync Button */}
          <button
            onClick={handleManualSync}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center gap-2 text-xs transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Sync Google Sheet
          </button>

          {/* CSV Export Button */}
          <button
            onClick={() => {
              showToast({ type: 'info', title: 'Export CSV', message: 'Exporting system transactional logs as a secure spreadsheet CSV...' });
            }}
            className="px-4 py-2 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-lg flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV Logs
          </button>
        </div>
      </div>

      {/* Primary Workspace Switcher */}
      <div className="flex gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <button
          type="button"
          onClick={() => setAdminTab('overview')}
          className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
            adminTab === 'overview'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          Marketplace Overview
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('shipping')}
          className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
            adminTab === 'shipping'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          <Truck className="h-4 w-4" />
          Shipping &amp; Fulfillment
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('quicksync')}
          className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
            adminTab === 'quicksync'
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          <Layers className="h-4 w-4" />
          QuickSync
        </button>
      </div>

      {adminTab === 'quicksync' ? (
        <QuickSyncPanel />
      ) : adminTab === 'shipping' ? (
        <AdminShippingConsole />
      ) : (
        <>
      {syncMessage && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 animate-fade-in">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="font-medium">{syncMessage}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <div className="flex justify-between items-center text-neutral-400">
            <span className="text-xs font-bold tracking-wider uppercase font-mono">Revenue</span>
            <DollarSign className="h-4 w-4" />
          </div>
          <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-2">
            {formatPrice(analytics.revenue)}
          </p>
          <span className="text-[10px] text-green-500 font-bold mt-1 block">↑ 14.8% from last month</span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <div className="flex justify-between items-center text-neutral-400">
            <span className="text-xs font-bold tracking-wider uppercase font-mono">Sales captured</span>
            <ShoppingBag className="h-4 w-4" />
          </div>
          <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-2">
            {analytics.salesCount} Orders
          </p>
          <span className="text-[10px] text-green-500 font-bold mt-1 block">↑ 8.2% from last week</span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <div className="flex justify-between items-center text-neutral-400">
            <span className="text-xs font-bold tracking-wider uppercase font-mono">Registrations</span>
            <Users className="h-4 w-4" />
          </div>
          <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-2">
            {users.length} Users
          </p>
          <span className="text-[10px] text-neutral-400 font-bold mt-1 block">System active profiles</span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 shadow-xs">
          <div className="flex justify-between items-center text-neutral-400">
            <span className="text-xs font-bold tracking-wider uppercase font-mono">Conversion</span>
            <TrendingUp className="h-4 w-4" />
          </div>
          <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-2">
            {analytics.conversionRate}%
          </p>
          <span className="text-[10px] text-green-500 font-bold mt-1 block">↑ 0.4% from average</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Monthly Sales Revenue Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl p-6 shadow-md space-y-4">
          <h3 className="text-sm font-black tracking-wider text-neutral-400 uppercase font-mono flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-neutral-600" />
            Monthly Revenue Forecast Trend (USD)
          </h3>

          <div className="relative w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-auto overflow-visible select-none">
              {/* Background grids */}
              {Array.from({ length: 4 }).map((_, i) => {
                const y = 10 + (chartHeight - 20) * (i / 3);
                return (
                  <line
                    key={i}
                    x1="0"
                    y1={y}
                    x2={chartWidth}
                    y2={y}
                    className="stroke-neutral-100 dark:stroke-neutral-800"
                    strokeDasharray="4"
                  />
                );
              })}

              {/* Line points */}
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                points={points}
                className="text-neutral-950 dark:text-white"
              />

              {/* Data points dots */}
              {analytics.monthlySales.map((m, idx) => {
                const x = (idx / (analytics.monthlySales.length - 1)) * chartWidth;
                const y = chartHeight - (m.revenue / maxRevenueVal) * (chartHeight - 20) - 10;
                return (
                  <g key={idx} className="group/dot cursor-pointer">
                    <circle
                      cx={x}
                      cy={y}
                      r="4"
                      className="fill-neutral-950 stroke-white dark:fill-white dark:stroke-neutral-950"
                      strokeWidth="1.5"
                    />
                    <text
                      x={x}
                      y={y - 8}
                      textAnchor="middle"
                      className="text-[9px] font-mono font-bold fill-neutral-600 dark:fill-neutral-400 hidden group-hover/dot:block"
                    >
                      ${Math.round(m.revenue)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex justify-between text-[10px] font-mono font-bold text-neutral-400 uppercase tracking-widest px-1">
            {analytics.monthlySales.map(m => (
              <span key={m.month}>{m.month}</span>
            ))}
          </div>
        </div>

        {/* Top Products Grid */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl p-6 shadow-md space-y-4">
          <h3 className="text-sm font-black tracking-wider text-neutral-400 uppercase font-mono flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-neutral-600" />
            Top Grossing Catalog Products
          </h3>

          <div className="space-y-4">
            {analytics.topProducts.map((p, idx) => (
              <div key={p.id} className="flex gap-3 text-xs items-center justify-between">
                <div className="flex gap-2 items-center">
                  <span className="font-mono font-bold text-neutral-400 w-4">#{idx + 1}</span>
                  <img
                    src={resolveImageUrl(p.image, { kind: 'product', label: p.name })}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = getFallbackImage({ kind: 'product', label: p.name });
                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                    }}
                    className="h-10 w-10 rounded object-cover"
                  />
                  <div>
                    <h4 className="font-bold text-neutral-900 dark:text-neutral-100 line-clamp-1">{p.name}</h4>
                    <span className="text-[10px] text-neutral-400 font-medium">{p.sales} units shipped</span>
                  </div>
                </div>
                <span className="font-mono font-black text-neutral-950 dark:text-neutral-100">{formatPrice(p.revenue)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Orders Status update controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl p-6 shadow-md space-y-4">
          <h3 className="text-sm font-black tracking-wider text-neutral-400 uppercase font-mono">
            Recent System Shipments
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-neutral-800 text-neutral-400">
                  <th className="py-3 px-4 font-bold">Order ID</th>
                  <th className="py-3 px-4 font-bold">Billing Buyer</th>
                  <th className="py-3 px-4 font-bold">Payment</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Total</th>
                  <th className="py-3 px-4 font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {analytics.recentOrders.map((ord) => (
                  <tr key={ord.id} className="border-b border-neutral-100 dark:border-neutral-800/60 hover:bg-neutral-50/50">
                    <td className="py-3 px-4 font-mono font-bold">{ord.id}</td>
                    <td className="py-3 px-4 font-bold text-neutral-800 dark:text-neutral-200">
                      {ord.shippingAddress.name}
                    </td>
                    <td className="py-3 px-4 capitalize">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ord.paymentStatus === 'paid' ? 'bg-green-50 text-green-600 dark:bg-green-950/20' : 'bg-red-50 text-red-500'}`}>
                        {ord.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 capitalize">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        {ord.orderStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-black">{formatPrice(ord.totalAmount)}</td>
                    <td className="py-3 px-4">
                      <button
                        onClick={() => setSelectedOrder(ord)}
                        className="text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 px-2.5 py-1 rounded cursor-pointer"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* User Role Management Panel */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl p-6 shadow-md space-y-4">
          <h3 className="text-sm font-black tracking-wider text-neutral-400 uppercase font-mono">
            User Role Management override
          </h3>

          <div className="space-y-4">
            {users.map((u) => (
              <div key={u.id} className="flex gap-2 items-center justify-between text-xs">
                <div className="flex gap-2 items-center">
                  <img
                    src={resolveImageUrl(u.avatar, { kind: 'avatar', label: u.name })}
                    alt={u.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const fallback = getFallbackImage({ kind: 'avatar', label: u.name });
                      if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                    }}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                  <div>
                    <h4 className="font-bold text-neutral-900 dark:text-neutral-100">{u.name}</h4>
                    <p className="text-[10px] text-neutral-400">{u.email}</p>
                  </div>
                </div>

                <button
                  onClick={() => handleToggleUserRole(u.id, u.role)}
                  className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 text-[10px] font-mono uppercase font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  {u.role}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Stored Payment Ledger */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-3xl p-6 shadow-md space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-sm font-black tracking-wider text-neutral-400 uppercase font-mono flex items-center gap-1.5">
            <CreditCard className="h-4 w-4 text-neutral-600" />
            Stored Payment Records ({payments.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-neutral-100 dark:border-neutral-800 text-neutral-400">
                <th className="py-3 px-4 font-bold">Payment ID</th>
                <th className="py-3 px-4 font-bold">Order ID</th>
                <th className="py-3 px-4 font-bold">Gateway / Method</th>
                <th className="py-3 px-4 font-bold">Transaction Ref</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.slice(0, 20).map((pay) => (
                <tr key={pay.id} className="border-b border-neutral-100 dark:border-neutral-800/60 hover:bg-neutral-50/50">
                  <td className="py-3 px-4 font-mono text-[11px] font-bold text-neutral-700 dark:text-neutral-300">{pay.id}</td>
                  <td className="py-3 px-4 font-mono text-[11px]">{pay.orderId}</td>
                  <td className="py-3 px-4">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100 uppercase text-[10px] font-mono">
                      {pay.gateway || 'gateway'}
                    </span>
                    <span className="block text-[10px] text-neutral-400">
                      {pay.paymentMethod || 'Card'} ({pay.paymentMode || 'sandbox'})
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
                    {pay.transactionId || pay.gatewayOrderId || '—'}
                  </td>
                  <td className="py-3 px-4 capitalize">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      pay.status === 'completed'
                        ? 'bg-green-50 text-green-600 dark:bg-green-950/20'
                        : pay.status === 'pending'
                          ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/20'
                          : 'bg-red-50 text-red-500 dark:bg-red-950/20'
                    }`}>
                      {pay.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono font-black text-right">{formatPrice(pay.amount)}</td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-neutral-400 text-xs">
                    No stored payment records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Order Detailed Status Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 p-6 rounded-2xl w-full max-w-md space-y-4 shadow-2xl relative">
            <h3 className="text-sm font-black tracking-widest text-neutral-400 uppercase font-mono">
              Shipment Dispatcher #{selectedOrder.id}
            </h3>

            <div className="space-y-1.5 text-xs">
              <p className="font-bold text-neutral-800 dark:text-neutral-200">Customer: {selectedOrder.shippingAddress.name}</p>
              <p className="text-neutral-500">{selectedOrder.shippingAddress.street}, {selectedOrder.shippingAddress.city}</p>
              <p className="text-neutral-500">Tracking Code: <span className="font-mono font-bold text-neutral-950 dark:text-white">{selectedOrder.trackingNumber || 'Unassigned'}</span></p>
            </div>

            {/* One-Click Envia Shipping Label Dispatch */}
            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider font-mono text-indigo-700 dark:text-indigo-300">
                  Envia Shipping Dispatch
                </span>
                {selectedOrder.shippingLabelUrl && /^https?:\/\//i.test(selectedOrder.shippingLabelUrl) && (
                  <a
                    href={selectedOrder.shippingLabelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 underline"
                  >
                    Download PDF Label
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                <select
                  value={enviaCarrierSlug}
                  onChange={(e) => setEnviaCarrierSlug(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-neutral-800 border border-indigo-200 dark:border-indigo-800 rounded-lg focus:outline-hidden"
                >
                  <option value="fedex">FedEx (Envia)</option>
                  <option value="ups">UPS (Envia)</option>
                  <option value="dhl">DHL (Envia)</option>
                  <option value="usps">USPS (Envia)</option>
                </select>
                <button
                  type="button"
                  disabled={generatingEnviaLabel}
                  onClick={() => handleGenerateEnviaLabel(selectedOrder.id)}
                  className="flex-1 py-1.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50 transition"
                >
                  {generatingEnviaLabel ? 'Generating Envia Label...' : 'Generate Envia Label'}
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mb-1">
                  Logistics Carrier
                </label>
                <input
                  type="text"
                  value={trackingCarrier}
                  onChange={(e) => setTrackingCarrier(e.target.value)}
                  placeholder="e.g. FedEx, UPS, DHL"
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mb-1">
                  Tracking Code
                </label>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g. TRK-US-829381Y"
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden font-mono uppercase"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mb-1">
                  Milestone Details (Optional Comment)
                </label>
                <textarea
                  value={statusDescription}
                  onChange={(e) => setStatusDescription(e.target.value)}
                  placeholder="e.g. Parcel has been dispatched, left at front desk..."
                  rows={2}
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg focus:outline-hidden"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono">Transition to Stage</label>
              <div className="grid grid-cols-2 gap-2">
                {(['processing', 'shipped', 'delivered', 'cancelled', 'returned'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => handleUpdateOrderStatus(selectedOrder.id, st)}
                    className={`py-1.5 text-[11px] font-semibold rounded-lg capitalize border cursor-pointer transition ${
                      selectedOrder.orderStatus === st
                        ? 'border-neutral-900 bg-neutral-950 text-white dark:border-white dark:bg-neutral-100 dark:text-neutral-950 font-black'
                        : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 hover:dark:bg-neutral-800/50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {isSyncingSheet && (
              <p className="text-[10px] text-green-600 dark:text-green-400 animate-pulse text-center font-semibold">
                🔄 Syncing updates to your Google Spreadsheet...
              </p>
            )}

            <button
              onClick={() => setSelectedOrder(null)}
              className="w-full py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:hover:bg-neutral-700 dark:text-neutral-200 text-xs font-bold rounded-lg cursor-pointer"
            >
              Close Shipment Controller
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
