/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  Truck,
  PackageCheck,
  AlertTriangle,
  RotateCcw,
  Clock,
  MapPin,
  Sliders,
  Warehouse,
  KeyRound,
  History,
  Upload,
  Plus,
  RefreshCw,
  Tag,
  Check,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { parseJsonSafe } from '../utils/safeJson';

type ConsoleTab = 'overview' | 'pincodes' | 'rates' | 'rules' | 'warehouses' | 'audit';

export const AdminShippingConsole: React.FC = () => {
  const { user, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<ConsoleTab>('overview');
  const [loading, setLoading] = useState<boolean>(true);

  // Dashboard data
  const [analytics, setAnalytics] = useState<any>({
    totalShipments: 0,
    pendingShipments: 0,
    inTransitShipments: 0,
    deliveredShipments: 0,
    failedDeliveries: 0,
    rtoShipments: 0,
    courierCosts: [],
  });
  const [shipments, setShipments] = useState<any[]>([]);
  const [pincodes, setPincodes] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [rates, setRates] = useState<any[]>([]);
  const [weightSlabs, setWeightSlabs] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [couriers, setCouriers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Overview Shipment Modal / Drawer State
  const [selectedShipment, setSelectedShipment] = useState<any | null>(null);
  const [newShipmentForm, setNewShipmentForm] = useState({
    orderId: '',
    deliveryPincode: '110001',
    courierCode: 'SHIPROCKET',
    serviceType: 'STANDARD',
    actualWeightKg: '2.0',
    volumetricWeightKg: '3.0',
    shippingCost: '110',
  });
  const [ndrReason, setNdrReason] = useState('Customer unavailable at doorstep');

  // PIN code search & import
  const [pinFilter, setPinFilter] = useState('');
  const [singlePinForm, setSinglePinForm] = useState({
    pincode: '',
    city: '',
    district: '',
    state: '',
    region: 'Metro',
    zoneCode: 'METRO',
    serviceable: true,
    prepaidAvailable: true,
    codAvailable: true,
    reversePickupAvailable: true,
    estimatedDaysMin: 2,
    estimatedDaysMax: 4,
    isRemoteArea: false,
  });
  const [csvImportText, setCsvImportText] = useState(
    'pincode,city,district,state,region,serviceable,prepaidAvailable,codAvailable,estimatedDaysMin,estimatedDaysMax\n411001,Pune,Pune,Maharashtra,Metro,true,true,true,2,3\n682001,Kochi,Ernakulam,Kerala,Metro,true,true,true,2,4'
  );

  // Rates / Zones / Slabs forms
  const [bulkAdjustPct, setBulkAdjustPct] = useState('0');
  const [bulkThreshold, setBulkThreshold] = useState('999');
  const [editingRateId, setEditingRateId] = useState<string | null>(null);
  const [rateForm, setRateForm] = useState({
    rateName: '',
    zoneCode: 'NATIONAL',
    methodCode: 'STANDARD',
    baseRate: 49,
    perAdditionalKgRate: 20,
    codHandlingCharge: 45,
    fuelSurchargePercent: 5,
    remoteAreaSurcharge: 100,
    freeShippingThreshold: 999,
    gstPercent: 18,
    volumetricDivisor: 5000,
  });
  const [zoneForm, setZoneForm] = useState({
    zoneCode: '',
    zoneName: '',
    zoneType: 'NATIONAL',
    description: '',
  });
  const [slabForm, setSlabForm] = useState({
    slabLabel: '0.5 - 2.0 kg',
    minWeightKg: 0.5,
    maxWeightKg: 2.0,
    slabRate: 69,
    roundingStepKg: 0.5,
  });

  // Free shipping rules form
  const [ruleForm, setRuleForm] = useState({
    ruleName: '',
    ruleType: 'CART_THRESHOLD',
    discountType: 'FREE_SHIPPING',
    discountValue: 100,
    minCartValue: 999,
    appliesAfterDiscounts: true,
    prepaidOnly: false,
    promoCode: '',
    targetCategories: '',
    targetPincodes: '',
    membershipTiers: '',
    priority: 5,
  });

  // Warehouse & Courier config forms
  const [warehouseForm, setWarehouseForm] = useState({
    warehouseId: '',
    warehouseName: '',
    pickupPincode: '500001',
    city: '',
    state: '',
    address: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
  });
  const [courierDrafts, setCourierDrafts] = useState<Record<string, any>>({});

  const actorHeaders = {
    'Content-Type': 'application/json',
    'x-actor-id': user?.id || 'admin',
  };

  const fetchAllShippingData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        analyticsRes,
        shipmentsRes,
        pincodesRes,
        zonesRes,
        ratesRes,
        slabsRes,
        rulesRes,
        whRes,
        couriersRes,
        auditRes,
      ] = await Promise.all([
        fetch('/api/admin/shipping/analytics'),
        fetch('/api/shipments'),
        fetch('/api/admin/shipping/pincodes'),
        fetch('/api/admin/shipping/zones'),
        fetch('/api/admin/shipping/rates'),
        fetch('/api/admin/shipping/weight-slabs'),
        fetch('/api/admin/shipping/rules'),
        fetch('/api/admin/shipping/warehouses'),
        fetch('/api/admin/shipping/couriers'),
        fetch('/api/admin/shipping/audit-logs'),
      ]);

      const [aData, sData, pData, zData, rData, slData, ruData, wData, cData, auData] = await Promise.all([
        analyticsRes.ok ? parseJsonSafe<any>(analyticsRes, {}) : {},
        shipmentsRes.ok ? parseJsonSafe<any[]>(shipmentsRes, []) : [],
        pincodesRes.ok ? parseJsonSafe<any[]>(pincodesRes, []) : [],
        zonesRes.ok ? parseJsonSafe<any[]>(zonesRes, []) : [],
        ratesRes.ok ? parseJsonSafe<any[]>(ratesRes, []) : [],
        slabsRes.ok ? parseJsonSafe<any[]>(slabsRes, []) : [],
        rulesRes.ok ? parseJsonSafe<any[]>(rulesRes, []) : [],
        whRes.ok ? parseJsonSafe<any[]>(whRes, []) : [],
        couriersRes.ok ? parseJsonSafe<any[]>(couriersRes, []) : [],
        auditRes.ok ? parseJsonSafe<any[]>(auditRes, []) : [],
      ]);

      if (aData) setAnalytics(aData);
      setShipments(Array.isArray(sData) ? sData : []);
      setPincodes(Array.isArray(pData) ? pData : []);
      setZones(Array.isArray(zData) ? zData : []);
      setRates(Array.isArray(rData) ? rData : []);
      setWeightSlabs(Array.isArray(slData) ? slData : []);
      setRules(Array.isArray(ruData) ? ruData : []);
      setWarehouses(Array.isArray(wData) ? wData : []);
      const courierList = Array.isArray(cData) ? cData : [];
      setCouriers(courierList);
      setCourierDrafts((prev) => {
        const next: Record<string, any> = { ...prev };
        for (const c of courierList) {
          next[c.courierCode] = {
            ...c,
            apiKey: '',
            apiSecret: '',
            webhookSecret: '',
            ...(prev[c.courierCode] || {}),
          };
        }
        return next;
      });
      setAuditLogs(Array.isArray(auData) ? auData : []);
    } catch (err: any) {
      showToast({ type: 'error', title: 'Shipping Console', message: err?.message || 'Failed to load shipping configuration' });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchAllShippingData();
  }, [fetchAllShippingData]);

  // --- Shipment Actions ---
  const handleCreateShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShipmentForm.orderId.trim()) return;
    const res = await fetch('/api/shipments/create', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify({
        orderId: newShipmentForm.orderId.trim(),
        deliveryPincode: newShipmentForm.deliveryPincode.trim(),
        courierCode: newShipmentForm.courierCode,
        serviceType: newShipmentForm.serviceType,
        actualWeightKg: Number(newShipmentForm.actualWeightKg) || 1,
        volumetricWeightKg: Number(newShipmentForm.volumetricWeightKg) || 1,
        chargeableWeightKg: Math.max(Number(newShipmentForm.actualWeightKg) || 1, Number(newShipmentForm.volumetricWeightKg) || 1),
        shippingCost: Number(newShipmentForm.shippingCost) || 49,
      }),
    });
    const data = await parseJsonSafe<any>(res, {});
    if (res.ok && data?.shipmentId) {
      showToast({ type: 'success', title: 'Shipment Created', message: `AWB ${data.awbNumber} manifested.` });
      setNewShipmentForm((prev) => ({ ...prev, orderId: '' }));
      fetchAllShippingData();
    } else {
      showToast({ type: 'error', title: 'Shipment Error', message: data?.message || 'Unable to manifest shipment.' });
    }
  };

  const handleShipmentAction = async (
    shipmentId: string,
    action: 'schedule-pickup' | 'cancel' | 'ndr-reattempt' | 'ndr-rto' | 'reverse-pickup' | 'webhook-transit' | 'webhook-delivered'
  ) => {
    let res: Response;
    if (action === 'schedule-pickup') {
      res = await fetch(`/api/shipments/${shipmentId}/schedule-pickup`, {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify({ pickupWindow: 'Tomorrow 10:00 - 14:00' }),
      });
    } else if (action === 'cancel') {
      res = await fetch(`/api/shipments/${shipmentId}/cancel`, {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify({ reason: 'Cancelled via Shipping Console' }),
      });
    } else if (action === 'ndr-reattempt' || action === 'ndr-rto') {
      res = await fetch(`/api/shipments/${shipmentId}/ndr`, {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify({
          action: action === 'ndr-rto' ? 'RTO' : 'REATTEMPT',
          reason: ndrReason || 'Recipient unreachable',
        }),
      });
    } else if (action === 'reverse-pickup') {
      res = await fetch(`/api/shipments/${shipmentId}/reverse-pickup`, {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify({ reason: 'Customer return approved' }),
      });
    } else {
      const target = shipments.find((s) => s.shipmentId === shipmentId);
      const status = action === 'webhook-delivered' ? 'DELIVERED' : 'IN_TRANSIT';
      res = await fetch(`/api/webhooks/shipping/${(target?.courierPartner || 'shiprocket').toLowerCase()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipmentId,
          status,
          location: status === 'DELIVERED' ? target?.deliveryPincode : 'Mumbai Linehaul Hub',
          description: status === 'DELIVERED' ? 'Delivered to recipient' : 'Dispatched from regional sort facility',
        }),
      });
    }

    const data = await parseJsonSafe<any>(res, {});
    if (res.ok) {
      showToast({ type: 'success', title: 'Shipment Updated', message: `Action ${action} completed.` });
      await fetchAllShippingData();
      if (selectedShipment?.shipmentId === shipmentId) {
        const refreshed = await fetch(`/api/shipments/${shipmentId}`).then((r) => (r.ok ? r.json() : null));
        if (refreshed) setSelectedShipment(refreshed);
      }
    } else {
      showToast({ type: 'error', title: 'Action Failed', message: data?.message || 'Unable to update shipment' });
    }
  };

  // --- PIN Code Management & Excel/CSV Import ---
  const handleUpsertSinglePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/shipping/pincodes/import', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify({ pincodes: [singlePinForm] }),
    });
    const data = await parseJsonSafe<any>(res, {});
    if (res.ok && data?.importedCount > 0) {
      showToast({ type: 'success', title: 'PIN Code Saved', message: `PIN ${singlePinForm.pincode} updated.` });
      setSinglePinForm((prev) => ({ ...prev, pincode: '', city: '', district: '', state: '' }));
      fetchAllShippingData();
    } else {
      showToast({ type: 'error', title: 'Invalid PIN Code', message: 'Enter a valid 6-digit Indian PIN code.' });
    }
  };

  const handleImportCsvText = async () => {
    const res = await fetch('/api/admin/shipping/pincodes/import', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify({ csvContent: csvImportText }),
    });
    const data = await parseJsonSafe<any>(res, {});
    if (res.ok) {
      showToast({ type: 'success', title: 'Bulk Import Complete', message: `Imported ${data?.importedCount || 0} PIN codes.` });
      fetchAllShippingData();
    } else {
      showToast({ type: 'error', title: 'Import Failed', message: data?.message || 'CSV import failed.' });
    }
  };

  const handleExcelOrCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, { defval: '' });
      const mapped = rows
        .map((r) => {
          const pin = String(r.pincode || r.Pincode || r.PIN || r.pin || '').trim();
          if (!/^[1-9][0-9]{5}$/.test(pin)) return null;
          return {
            pincode: pin,
            city: String(r.city || r.City || 'City').trim(),
            district: String(r.district || r.District || r.city || 'District').trim(),
            state: String(r.state || r.State || 'India').trim(),
            region: String(r.region || r.Region || 'Rest of India').trim(),
            zoneCode: String(r.zoneCode || r.Zone || 'NATIONAL').trim().toUpperCase(),
            serviceable: String(r.serviceable ?? 'true').toLowerCase() !== 'false',
            prepaidAvailable: String(r.prepaidAvailable ?? 'true').toLowerCase() !== 'false',
            codAvailable: String(r.codAvailable ?? 'true').toLowerCase() !== 'false',
            estimatedDaysMin: Number(r.estimatedDaysMin || 2),
            estimatedDaysMax: Number(r.estimatedDaysMax || 4),
          };
        })
        .filter(Boolean);

      if (mapped.length === 0) {
        showToast({ type: 'warning', title: 'No Valid PIN Rows', message: 'Spreadsheet must include a valid 6-digit pincode column.' });
        return;
      }

      const res = await fetch('/api/admin/shipping/pincodes/import', {
        method: 'POST',
        headers: actorHeaders,
        body: JSON.stringify({ pincodes: mapped }),
      });
      const data = await parseJsonSafe<any>(res, {});
      if (res.ok) {
        showToast({ type: 'success', title: 'File Imported', message: `Imported ${data?.importedCount || mapped.length} PIN codes from ${file.name}.` });
        fetchAllShippingData();
      }
    } catch (err: any) {
      showToast({ type: 'error', title: 'File Parse Error', message: err?.message || 'Unable to parse CSV/Excel file.' });
    } finally {
      e.target.value = '';
    }
  };

  // --- Rates, Zones & Slabs ---
  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingRateId ? `/api/admin/shipping/rates/${editingRateId}` : '/api/admin/shipping/rates';
    const method = editingRateId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: actorHeaders,
      body: JSON.stringify(rateForm),
    });
    if (res.ok) {
      showToast({ type: 'success', title: 'Rate Saved', message: editingRateId ? 'Rate card updated.' : 'New shipping rate created.' });
      setEditingRateId(null);
      setRateForm({
        rateName: '',
        zoneCode: 'NATIONAL',
        methodCode: 'STANDARD',
        baseRate: 49,
        perAdditionalKgRate: 20,
        codHandlingCharge: 45,
        fuelSurchargePercent: 5,
        remoteAreaSurcharge: 100,
        freeShippingThreshold: 999,
        gstPercent: 18,
        volumetricDivisor: 5000,
      });
      fetchAllShippingData();
    }
  };

  const handleBulkRateUpdate = async () => {
    const res = await fetch('/api/admin/shipping/rates/bulk-update', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify({
        percentageAdjustment: Number(bulkAdjustPct) || 0,
        freeShippingThreshold: Number(bulkThreshold) || 999,
      }),
    });
    const data = await parseJsonSafe<any>(res, {});
    if (res.ok) {
      showToast({ type: 'success', title: 'Bulk Update Applied', message: `Updated ${data?.updatedCount || rates.length} rate cards.` });
      fetchAllShippingData();
    }
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/shipping/zones', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify(zoneForm),
    });
    if (res.ok) {
      showToast({ type: 'success', title: 'Zone Saved', message: `Zone ${zoneForm.zoneCode.toUpperCase()} saved.` });
      setZoneForm({ zoneCode: '', zoneName: '', zoneType: 'NATIONAL', description: '' });
      fetchAllShippingData();
    }
  };

  const handleSaveSlab = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/shipping/weight-slabs', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify(slabForm),
    });
    if (res.ok) {
      showToast({ type: 'success', title: 'Weight Slab Added', message: `${slabForm.slabLabel} added.` });
      fetchAllShippingData();
    }
  };

  // --- Rules ---
  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...ruleForm,
      targetCategories: ruleForm.targetCategories ? ruleForm.targetCategories.split(',').map((s) => s.trim()).filter(Boolean) : [],
      targetPincodes: ruleForm.targetPincodes ? ruleForm.targetPincodes.split(',').map((s) => s.trim()).filter(Boolean) : [],
      membershipTiers: ruleForm.membershipTiers ? ruleForm.membershipTiers.split(',').map((s) => s.trim()).filter(Boolean) : [],
      promoCode: ruleForm.promoCode.trim() || null,
    };
    const res = await fetch('/api/admin/shipping/rules', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast({ type: 'success', title: 'Rule Created', message: `${ruleForm.ruleName} is now active.` });
      setRuleForm((prev) => ({ ...prev, ruleName: '', promoCode: '' }));
      fetchAllShippingData();
    }
  };

  const handleToggleRule = async (rule: any) => {
    const res = await fetch(`/api/admin/shipping/rules/${rule.id}`, {
      method: 'PUT',
      headers: actorHeaders,
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    if (res.ok) fetchAllShippingData();
  };

  // --- Warehouses & Couriers ---
  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/shipping/warehouses', {
      method: 'POST',
      headers: actorHeaders,
      body: JSON.stringify(warehouseForm),
    });
    if (res.ok) {
      showToast({ type: 'success', title: 'Warehouse Saved', message: `${warehouseForm.warehouseName} configured.` });
      setWarehouseForm({
        warehouseId: '',
        warehouseName: '',
        pickupPincode: '500001',
        city: '',
        state: '',
        address: '',
        contactName: '',
        contactPhone: '',
        contactEmail: '',
      });
      fetchAllShippingData();
    }
  };

  const handleSaveCourier = async (courierCode: string) => {
    const draft = courierDrafts[courierCode];
    if (!draft) return;
    const payload: any = {
      courierName: draft.courierName,
      apiBaseUrl: draft.apiBaseUrl,
      volumetricDivisor: Number(draft.volumetricDivisor) || 5000,
      priorityRank: Number(draft.priorityRank) || 10,
      isEnabled: Boolean(draft.isEnabled),
      supportsCod: Boolean(draft.supportsCod),
      supportsReversePickup: Boolean(draft.supportsReversePickup),
    };
    if (draft.apiKey?.trim()) payload.apiKey = draft.apiKey.trim();
    if (draft.apiSecret?.trim()) payload.apiSecret = draft.apiSecret.trim();
    if (draft.webhookSecret?.trim()) payload.webhookSecret = draft.webhookSecret.trim();

    const res = await fetch(`/api/admin/shipping/couriers/${courierCode}`, {
      method: 'PUT',
      headers: actorHeaders,
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast({
        type: 'success',
        title: 'Courier Updated',
        message: `${draft.courierName} settings saved (API credentials encrypted via AES-256-GCM).`,
      });
      setCourierDrafts((prev) => ({
        ...prev,
        [courierCode]: { ...prev[courierCode], apiKey: '', apiSecret: '', webhookSecret: '' },
      }));
      fetchAllShippingData();
    }
  };

  const filteredPincodes = pincodes.filter((p) => {
    if (!pinFilter.trim()) return true;
    const q = pinFilter.toLowerCase();
    return (
      p.pincode.includes(q) ||
      String(p.city || '').toLowerCase().includes(q) ||
      String(p.state || '').toLowerCase().includes(q) ||
      String(p.zoneCode || '').toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ id: ConsoleTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview & Shipments', icon: Truck },
    { id: 'pincodes', label: 'PIN Codes & Import', icon: MapPin },
    { id: 'rates', label: 'Rates, Zones & Slabs', icon: Sliders },
    { id: 'rules', label: 'Free Shipping Rules', icon: Tag },
    { id: 'warehouses', label: 'Warehouses & Couriers', icon: Warehouse },
    { id: 'audit', label: 'Audit Logs', icon: History },
  ];

  return (
    <div className="space-y-6" id="admin-shipping-console">
      {/* Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={fetchAllShippingData}
          className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* TAB 1: OVERVIEW & SHIPMENTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 tabular-nums">
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between text-neutral-500 text-xs font-semibold">
                <span>Total</span>
                <Truck className="h-4 w-4" />
              </div>
              <p className="text-2xl font-black font-mono mt-2 text-neutral-900 dark:text-white">{analytics.totalShipments}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between text-neutral-500 text-xs font-semibold">
                <span>Pending</span>
                <Clock className="h-4 w-4" />
              </div>
              <p className="text-2xl font-black font-mono mt-2 text-amber-600 dark:text-amber-400">{analytics.pendingShipments}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between text-neutral-500 text-xs font-semibold">
                <span>In-Transit</span>
                <Truck className="h-4 w-4" />
              </div>
              <p className="text-2xl font-black font-mono mt-2 text-blue-600 dark:text-blue-400">{analytics.inTransitShipments}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between text-neutral-500 text-xs font-semibold">
                <span>Delivered</span>
                <PackageCheck className="h-4 w-4" />
              </div>
              <p className="text-2xl font-black font-mono mt-2 text-emerald-600 dark:text-emerald-400">{analytics.deliveredShipments}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between text-neutral-500 text-xs font-semibold">
                <span>Failed</span>
                <AlertTriangle className="h-4 w-4" />
              </div>
              <p className="text-2xl font-black font-mono mt-2 text-red-600 dark:text-red-400">{analytics.failedDeliveries}</p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between text-neutral-500 text-xs font-semibold">
                <span>RTO</span>
                <RotateCcw className="h-4 w-4" />
              </div>
              <p className="text-2xl font-black font-mono mt-2 text-neutral-900 dark:text-white">{analytics.rtoShipments}</p>
            </div>
          </div>

          {/* Courier Costs & Manifest Form */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
              <h3 className="text-xs font-black uppercase tracking-wider font-mono text-neutral-500">Courier-Wise Freight Spend</h3>
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2 font-semibold">Courier</th>
                    <th className="py-2 text-right font-semibold">Count</th>
                    <th className="py-2 text-right font-semibold">Spend (INR)</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics.courierCosts || []).map((row: any) => (
                    <tr key={row.courier} className="border-b border-neutral-100 dark:border-neutral-800/60">
                      <td className="py-2 font-bold text-neutral-900 dark:text-white">{row.courier}</td>
                      <td className="py-2 text-right font-mono">{row.shipments}</td>
                      <td className="py-2 text-right font-mono font-bold">₹{Number(row.totalCost || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                  {(analytics.courierCosts || []).length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-4 text-center text-neutral-400">
                        No shipment costs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleCreateShipment}
              className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4"
            >
              <h3 className="text-xs font-black uppercase tracking-wider font-mono text-neutral-500">
                Create Idempotent Shipment &amp; AWB
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={newShipmentForm.orderId}
                  onChange={(e) => setNewShipmentForm({ ...newShipmentForm, orderId: e.target.value })}
                  placeholder="Order ID (e.g. ORD-9012)"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={newShipmentForm.deliveryPincode}
                  onChange={(e) => setNewShipmentForm({ ...newShipmentForm, deliveryPincode: e.target.value })}
                  placeholder="Delivery PIN"
                  className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <select
                  value={newShipmentForm.courierCode}
                  onChange={(e) => setNewShipmentForm({ ...newShipmentForm, courierCode: e.target.value })}
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                >
                  <option value="SHIPROCKET">Shiprocket</option>
                  <option value="DELHIVERY">Delhivery</option>
                  <option value="BLUEDART">Blue Dart</option>
                  <option value="ECOM_EXPRESS">Ecom Express</option>
                  <option value="MANUAL">Manual / Seller</option>
                </select>
                <select
                  value={newShipmentForm.serviceType}
                  onChange={(e) => setNewShipmentForm({ ...newShipmentForm, serviceType: e.target.value })}
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                >
                  <option value="STANDARD">STANDARD</option>
                  <option value="EXPRESS">EXPRESS</option>
                  <option value="NEXT_DAY">NEXT_DAY</option>
                  <option value="SAME_DAY">SAME_DAY</option>
                </select>
                <input
                  type="number"
                  step="0.1"
                  value={newShipmentForm.actualWeightKg}
                  onChange={(e) => setNewShipmentForm({ ...newShipmentForm, actualWeightKg: e.target.value })}
                  placeholder="Actual kg"
                  className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="number"
                  step="0.01"
                  value={newShipmentForm.shippingCost}
                  onChange={(e) => setNewShipmentForm({ ...newShipmentForm, shippingCost: e.target.value })}
                  placeholder="Freight INR"
                  className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Manifest Shipment &amp; Generate AWB
              </button>
            </form>
          </div>

          {/* Live Shipments Table */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider font-mono text-neutral-500">
              Active Shipments ({shipments.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2.5 px-3 font-semibold">AWB / Order</th>
                    <th className="py-2.5 px-3 font-semibold">Courier &amp; Lane</th>
                    <th className="py-2.5 px-3 font-semibold">Billable Wt</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Freight</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Lifecycle Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shipments.map((s) => (
                    <tr key={s.shipmentId} className="border-b border-neutral-100 dark:border-neutral-800/60">
                      <td className="py-2.5 px-3">
                        <span className="font-mono font-bold text-neutral-900 dark:text-white block">{s.awbNumber}</span>
                        <span className="text-[11px] font-mono text-neutral-400">Order: {s.orderId}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-neutral-800 dark:text-neutral-200">{s.courierPartner}</span>
                        <span className="text-neutral-400"> · </span>
                        <span className="font-mono text-[11px] text-neutral-500">
                          {s.pickupPincode} → {s.deliveryPincode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono">{s.chargeableWeightKg} kg</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-neutral-800 dark:text-neutral-200">{s.shipmentStatus}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">₹{Number(s.shippingCost || 0).toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleShipmentAction(s.shipmentId, 'schedule-pickup')}
                          className="px-2 py-1 border border-neutral-200 dark:border-neutral-700 rounded text-[11px] font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          Pickup
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShipmentAction(s.shipmentId, 'webhook-transit')}
                          className="px-2 py-1 border border-neutral-200 dark:border-neutral-700 rounded text-[11px] font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          In-Transit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShipmentAction(s.shipmentId, 'webhook-delivered')}
                          className="px-2 py-1 border border-neutral-200 dark:border-neutral-700 rounded text-[11px] font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          Deliver
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedShipment(s)}
                          className="px-2 py-1 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 rounded text-[11px] font-bold cursor-pointer"
                        >
                          Manage / NDR
                        </button>
                      </td>
                    </tr>
                  ))}
                  {shipments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-neutral-400">
                        No shipments created yet. Place a COD/Indian checkout order or manifest one above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PIN CODES & CSV/EXCEL IMPORT */}
      {activeTab === 'pincodes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Single PIN Editor */}
            <form
              onSubmit={handleUpsertSinglePin}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 text-xs"
            >
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Add / Update Serviceable PIN Code</h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={singlePinForm.pincode}
                  onChange={(e) => setSinglePinForm({ ...singlePinForm, pincode: e.target.value })}
                  placeholder="6-digit PIN (e.g. 682001)"
                  className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={singlePinForm.city}
                  onChange={(e) => setSinglePinForm({ ...singlePinForm, city: e.target.value })}
                  placeholder="City"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  value={singlePinForm.district}
                  onChange={(e) => setSinglePinForm({ ...singlePinForm, district: e.target.value })}
                  placeholder="District"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={singlePinForm.state}
                  onChange={(e) => setSinglePinForm({ ...singlePinForm, state: e.target.value })}
                  placeholder="State"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <select
                  value={singlePinForm.zoneCode}
                  onChange={(e) => setSinglePinForm({ ...singlePinForm, zoneCode: e.target.value })}
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                >
                  <option value="LOCAL">LOCAL</option>
                  <option value="METRO">METRO</option>
                  <option value="NATIONAL">NATIONAL</option>
                  <option value="SPECIAL_NE">SPECIAL_NE</option>
                </select>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={singlePinForm.serviceable}
                      onChange={(e) => setSinglePinForm({ ...singlePinForm, serviceable: e.target.checked })}
                    />
                    Serviceable
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={singlePinForm.codAvailable}
                      onChange={(e) => setSinglePinForm({ ...singlePinForm, codAvailable: e.target.checked })}
                    />
                    COD
                  </label>
                </div>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
              >
                Save PIN Rule
              </button>
            </form>

            {/* CSV / Excel Bulk Importer */}
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">CSV / Excel PIN Code Import</h3>
                <label className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Upload .csv / .xlsx
                  <input type="file" accept=".csv,.xlsx,.xls" onChange={handleExcelOrCsvFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                rows={4}
                value={csvImportText}
                onChange={(e) => setCsvImportText(e.target.value)}
                className="w-full p-2.5 font-mono text-[11px] bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              />
              <button
                type="button"
                onClick={handleImportCsvText}
                className="px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
              >
                Import CSV Rows
              </button>
            </div>
          </div>

          {/* PIN Directory Table */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-black uppercase tracking-wider font-mono text-neutral-500">
                PIN Serviceability Matrix ({filteredPincodes.length})
              </h3>
              <input
                type="text"
                value={pinFilter}
                onChange={(e) => setPinFilter(e.target.value)}
                placeholder="Filter by PIN, city, state, zone..."
                className="px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg w-64"
              />
            </div>

            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2 px-3">PIN</th>
                    <th className="py-2 px-3">City / District / State</th>
                    <th className="py-2 px-3">Zone</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">COD / Prepaid / Reverse</th>
                    <th className="py-2 px-3 text-right">ETA</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPincodes.map((p) => (
                    <tr key={p.pincode} className="border-b border-neutral-100 dark:border-neutral-800/60">
                      <td className="py-2 px-3 font-mono font-bold text-neutral-900 dark:text-white">{p.pincode}</td>
                      <td className="py-2 px-3">
                        {p.city}, {p.district}, {p.state}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">{p.zoneCode}</td>
                      <td className="py-2 px-3 font-mono text-[11px] font-bold">
                        {p.serviceStatus}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-neutral-500">
                        COD: {p.codAvailable ? 'Yes' : 'No'} · Prepaid: {p.prepaidAvailable ? 'Yes' : 'No'} · Rev:{' '}
                        {p.reversePickupAvailable ? 'Yes' : 'No'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {p.estimatedDaysMin}–{p.estimatedDaysMax}d
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RATES, ZONES & WEIGHT SLABS */}
      {activeTab === 'rates' && (
        <div className="space-y-6">
          {/* Bulk Rate Update */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 flex flex-wrap items-end gap-4 text-xs">
            <div>
              <label className="block font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Bulk Rate Adjustment (%)</label>
              <input
                type="number"
                step="0.5"
                value={bulkAdjustPct}
                onChange={(e) => setBulkAdjustPct(e.target.value)}
                className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg w-36"
              />
            </div>
            <div>
              <label className="block font-semibold text-neutral-600 dark:text-neutral-400 mb-1">Global Free Shipping Threshold (INR)</label>
              <input
                type="number"
                value={bulkThreshold}
                onChange={(e) => setBulkThreshold(e.target.value)}
                className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg w-44"
              />
            </div>
            <button
              type="button"
              onClick={handleBulkRateUpdate}
              className="px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
            >
              Apply Bulk Rate Update
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Rate Form */}
            <form
              onSubmit={handleSaveRate}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 text-xs"
            >
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">
                {editingRateId ? 'Edit Rate Card' : 'Create Rate Card'}
              </h3>
              <input
                type="text"
                required
                value={rateForm.rateName}
                onChange={(e) => setRateForm({ ...rateForm, rateName: e.target.value })}
                placeholder="Rate Card Name"
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={rateForm.zoneCode}
                  onChange={(e) => setRateForm({ ...rateForm, zoneCode: e.target.value })}
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                >
                  <option value="LOCAL">LOCAL</option>
                  <option value="METRO">METRO</option>
                  <option value="NATIONAL">NATIONAL</option>
                  <option value="SPECIAL_NE">SPECIAL_NE</option>
                </select>
                <select
                  value={rateForm.methodCode}
                  onChange={(e) => setRateForm({ ...rateForm, methodCode: e.target.value })}
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                >
                  <option value="STANDARD">STANDARD</option>
                  <option value="EXPRESS">EXPRESS</option>
                  <option value="NEXT_DAY">NEXT_DAY</option>
                  <option value="SAME_DAY">SAME_DAY</option>
                </select>
                <div>
                  <label className="text-[10px] text-neutral-400">Base Rate (₹)</label>
                  <input
                    type="number"
                    value={rateForm.baseRate}
                    onChange={(e) => setRateForm({ ...rateForm, baseRate: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Addl / kg (₹)</label>
                  <input
                    type="number"
                    value={rateForm.perAdditionalKgRate}
                    onChange={(e) => setRateForm({ ...rateForm, perAdditionalKgRate: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">COD Fee (₹)</label>
                  <input
                    type="number"
                    value={rateForm.codHandlingCharge}
                    onChange={(e) => setRateForm({ ...rateForm, codHandlingCharge: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Fuel Surcharge (%)</label>
                  <input
                    type="number"
                    value={rateForm.fuelSurchargePercent}
                    onChange={(e) => setRateForm({ ...rateForm, fuelSurchargePercent: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">GST (%)</label>
                  <input
                    type="number"
                    value={rateForm.gstPercent}
                    onChange={(e) => setRateForm({ ...rateForm, gstPercent: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400">Volumetric Divisor</label>
                  <input
                    type="number"
                    value={rateForm.volumetricDivisor}
                    onChange={(e) => setRateForm({ ...rateForm, volumetricDivisor: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  {editingRateId ? 'Update Rate' : 'Create Rate'}
                </button>
                {editingRateId && (
                  <button
                    type="button"
                    onClick={() => setEditingRateId(null)}
                    className="px-3 py-2 border border-neutral-200 dark:border-neutral-700 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Rate Cards List */}
            <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider font-mono text-neutral-500">Configured Rate Cards</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                      <th className="py-2">Name / Zone</th>
                      <th className="py-2">Method</th>
                      <th className="py-2">Base / Addl kg</th>
                      <th className="py-2">COD / Fuel / GST</th>
                      <th className="py-2 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rates.map((r) => (
                      <tr key={r.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                        <td className="py-2">
                          <span className="font-bold block text-neutral-900 dark:text-white">{r.rateName}</span>
                          <span className="font-mono text-[10px] text-neutral-400">
                            {r.zoneCode} · Divisor {r.volumetricDivisor} · Free ≥ ₹{r.freeShippingThreshold}
                          </span>
                        </td>
                        <td className="py-2 font-mono">{r.methodCode}</td>
                        <td className="py-2 font-mono">
                          ₹{r.baseRate} + ₹{r.perAdditionalKgRate}/kg
                        </td>
                        <td className="py-2 font-mono text-[11px]">
                          ₹{r.codHandlingCharge} · {r.fuelSurchargePercent}% · {r.gstPercent}%
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRateId(r.id);
                              setRateForm({
                                rateName: r.rateName,
                                zoneCode: r.zoneCode,
                                methodCode: r.methodCode,
                                baseRate: r.baseRate,
                                perAdditionalKgRate: r.perAdditionalKgRate,
                                codHandlingCharge: r.codHandlingCharge,
                                fuelSurchargePercent: r.fuelSurchargePercent,
                                remoteAreaSurcharge: r.remoteAreaSurcharge,
                                freeShippingThreshold: r.freeShippingThreshold,
                                gstPercent: r.gstPercent,
                                volumetricDivisor: r.volumetricDivisor,
                              });
                            }}
                            className="px-2.5 py-1 border border-neutral-200 dark:border-neutral-700 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Zones + Weight Slabs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Shipping Zones</h3>
              <form onSubmit={handleSaveZone} className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={zoneForm.zoneCode}
                  onChange={(e) => setZoneForm({ ...zoneForm, zoneCode: e.target.value })}
                  placeholder="Zone Code"
                  className="px-2.5 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={zoneForm.zoneName}
                  onChange={(e) => setZoneForm({ ...zoneForm, zoneName: e.target.value })}
                  placeholder="Zone Name"
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Save Zone
                </button>
              </form>
              <div className="space-y-1.5">
                {zones.map((z) => (
                  <div key={z.id} className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800/60">
                    <div>
                      <span className="font-mono font-bold text-neutral-900 dark:text-white">{z.zoneCode}</span>
                      <span className="text-neutral-400"> · </span>
                      <span>{z.zoneName}</span>
                    </div>
                    <span className="text-[11px] font-mono text-neutral-400">{z.zoneType}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Weight Slabs &amp; Rounding Rules</h3>
              <form onSubmit={handleSaveSlab} className="grid grid-cols-4 gap-2">
                <input
                  type="text"
                  required
                  value={slabForm.slabLabel}
                  onChange={(e) => setSlabForm({ ...slabForm, slabLabel: e.target.value })}
                  placeholder="Label"
                  className="col-span-2 px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="number"
                  step="0.1"
                  value={slabForm.roundingStepKg}
                  onChange={(e) => setSlabForm({ ...slabForm, roundingStepKg: Number(e.target.value) })}
                  placeholder="Step kg"
                  className="px-2.5 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Add Slab
                </button>
              </form>
              <div className="space-y-1.5 tabular-nums">
                {weightSlabs.map((sl) => (
                  <div key={sl.id} className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800/60">
                    <span className="font-bold text-neutral-900 dark:text-white">{sl.slabLabel}</span>
                    <span className="font-mono text-neutral-500">
                      {sl.minWeightKg}–{sl.maxWeightKg} kg · Step {sl.roundingStepKg} kg · ₹{sl.slabRate}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FREE SHIPPING RULES */}
      {activeTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
          <form
            onSubmit={handleCreateRule}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Add Free Shipping / Discount Rule</h3>
            <input
              type="text"
              required
              value={ruleForm.ruleName}
              onChange={(e) => setRuleForm({ ...ruleForm, ruleName: e.target.value })}
              placeholder="Rule Name (e.g. Free Above ₹999)"
              className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={ruleForm.ruleType}
                onChange={(e) => setRuleForm({ ...ruleForm, ruleType: e.target.value })}
                className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              >
                <option value="CART_THRESHOLD">CART_THRESHOLD</option>
                <option value="PREPAID_ONLY">PREPAID_ONLY</option>
                <option value="PROMOTIONAL">PROMOTIONAL</option>
                <option value="MEMBERSHIP">MEMBERSHIP</option>
                <option value="PINCODE_ZONE">PINCODE_ZONE</option>
                <option value="SELECTED_PRODUCTS">SELECTED_PRODUCTS</option>
                <option value="SELECTED_CATEGORIES">SELECTED_CATEGORIES</option>
              </select>
              <input
                type="number"
                value={ruleForm.minCartValue}
                onChange={(e) => setRuleForm({ ...ruleForm, minCartValue: Number(e.target.value) })}
                placeholder="Min Cart ₹"
                className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={ruleForm.promoCode}
              onChange={(e) => setRuleForm({ ...ruleForm, promoCode: e.target.value })}
              placeholder="Promo Code (Optional, e.g. FREESHIP)"
              className="w-full px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
            />
            <input
              type="text"
              value={ruleForm.targetCategories}
              onChange={(e) => setRuleForm({ ...ruleForm, targetCategories: e.target.value })}
              placeholder="Categories comma-separated (optional)"
              className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
            />
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleForm.appliesAfterDiscounts}
                  onChange={(e) => setRuleForm({ ...ruleForm, appliesAfterDiscounts: e.target.checked })}
                />
                Post-Discount Subtotal
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleForm.prepaidOnly}
                  onChange={(e) => setRuleForm({ ...ruleForm, prepaidOnly: e.target.checked })}
                />
                Prepaid Only
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
            >
              Save Shipping Rule
            </button>
          </form>

          <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3">
            <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Active &amp; Scheduled Rules</h3>
            <div className="space-y-2.5">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-neutral-900 dark:text-white">{r.ruleName}</span>
                      <span className="text-neutral-400">·</span>
                      <span className="font-mono text-[11px] text-neutral-500">{r.ruleType}</span>
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                      Min Cart: ₹{r.minCartValue} · {r.appliesAfterDiscounts ? 'Post-discount threshold' : 'Pre-discount'} ·{' '}
                      {r.prepaidOnly ? 'Prepaid Only' : 'Prepaid & COD'}
                      {r.promoCode ? ` · Code: ${r.promoCode}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleRule(r)}
                    className={`px-3 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      r.isActive
                        ? 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400'
                        : 'border-neutral-300 text-neutral-500 dark:border-neutral-700'
                    }`}
                  >
                    {r.isActive ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: WAREHOUSES & COURIER SETTINGS */}
      {activeTab === 'warehouses' && (
        <div className="space-y-6 text-xs">
          {/* Warehouses */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveWarehouse}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Add / Update Warehouse Hub</h3>
              <input
                type="text"
                required
                value={warehouseForm.warehouseName}
                onChange={(e) => setWarehouseForm({ ...warehouseForm, warehouseName: e.target.value })}
                placeholder="Warehouse Name"
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={warehouseForm.pickupPincode}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, pickupPincode: e.target.value })}
                  placeholder="Pickup PIN"
                  className="px-3 py-2 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={warehouseForm.city}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, city: e.target.value })}
                  placeholder="City"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={warehouseForm.state}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, state: e.target.value })}
                  placeholder="State"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
              </div>
              <input
                type="text"
                required
                value={warehouseForm.address}
                onChange={(e) => setWarehouseForm({ ...warehouseForm, address: e.target.value })}
                placeholder="Full Address"
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={warehouseForm.contactName}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, contactName: e.target.value })}
                  placeholder="Manager Name"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
                <input
                  type="text"
                  value={warehouseForm.contactPhone}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, contactPhone: e.target.value })}
                  placeholder="Phone"
                  className="px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
              >
                Save Warehouse
              </button>
            </form>

            <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-3">
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500">Seller Fulfillment Warehouses</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {warehouses.map((w) => (
                  <div key={w.warehouseId} className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-900 dark:text-white">{w.warehouseName}</span>
                      <span className="font-mono font-bold text-neutral-700 dark:text-neutral-300">PIN {w.pickupPincode}</span>
                    </div>
                    <p className="text-neutral-500">{w.address}</p>
                    <p className="text-[11px] text-neutral-400">
                      {w.city}, {w.state} · {w.contactName} ({w.contactPhone})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Couriers & Encrypted Credentials */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black uppercase tracking-wider font-mono text-neutral-500 flex items-center gap-1.5">
                <KeyRound className="h-4 w-4" />
                Courier Partner API Settings (AES-256-GCM Write-Only Credentials)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {couriers.map((c) => {
                const draft = courierDrafts[c.courierCode] || c;
                return (
                  <div key={c.courierCode} className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-sm text-neutral-900 dark:text-white">{c.courierName}</span>
                        <span className="text-neutral-400"> · </span>
                        <span className="font-mono text-[11px] text-neutral-500">{c.courierCode}</span>
                      </div>
                      <span className="text-[11px] font-mono text-neutral-500">
                        {c.hasCredentials ? 'Credentials Encrypted' : 'Fallback Rules Mode'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-neutral-400">Volumetric Divisor</label>
                        <input
                          type="number"
                          value={draft.volumetricDivisor ?? 5000}
                          onChange={(e) =>
                            setCourierDrafts((prev) => ({
                              ...prev,
                              [c.courierCode]: { ...draft, volumetricDivisor: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-neutral-400">Priority Rank</label>
                        <input
                          type="number"
                          value={draft.priorityRank ?? 1}
                          onChange={(e) =>
                            setCourierDrafts((prev) => ({
                              ...prev,
                              [c.courierCode]: { ...draft, priorityRank: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 font-mono bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="password"
                        value={draft.apiKey || ''}
                        onChange={(e) =>
                          setCourierDrafts((prev) => ({ ...prev, [c.courierCode]: { ...draft, apiKey: e.target.value } }))
                        }
                        placeholder="New API Key"
                        className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                      />
                      <input
                        type="password"
                        value={draft.apiSecret || ''}
                        onChange={(e) =>
                          setCourierDrafts((prev) => ({ ...prev, [c.courierCode]: { ...draft, apiSecret: e.target.value } }))
                        }
                        placeholder="New Secret"
                        className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                      />
                      <input
                        type="password"
                        value={draft.webhookSecret || ''}
                        onChange={(e) =>
                          setCourierDrafts((prev) => ({ ...prev, [c.courierCode]: { ...draft, webhookSecret: e.target.value } }))
                        }
                        placeholder="Webhook HMAC"
                        className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.isEnabled)}
                            onChange={(e) =>
                              setCourierDrafts((prev) => ({ ...prev, [c.courierCode]: { ...draft, isEnabled: e.target.checked } }))
                            }
                          />
                          Enabled
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.supportsCod)}
                            onChange={(e) =>
                              setCourierDrafts((prev) => ({ ...prev, [c.courierCode]: { ...draft, supportsCod: e.target.checked } }))
                            }
                          />
                          COD
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.supportsReversePickup)}
                            onChange={(e) =>
                              setCourierDrafts((prev) => ({
                                ...prev,
                                [c.courierCode]: { ...draft, supportsReversePickup: e.target.checked },
                              }))
                            }
                          />
                          Reverse
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveCourier(c.courierCode)}
                        className="px-3 py-1.5 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer inline-flex items-center gap-1"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider font-mono text-neutral-500">
            Shipping Configuration Audit Log ({auditLogs.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Entity</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Actor</th>
                  <th className="py-2 px-3">Summary</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-neutral-100 dark:border-neutral-800/60">
                    <td className="py-2 px-3 font-mono text-[11px] text-neutral-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold">
                      {log.entityType} · {log.entityId}
                    </td>
                    <td className="py-2 px-3 font-mono">{log.action}</td>
                    <td className="py-2 px-3 text-neutral-600 dark:text-neutral-400">
                      {log.actorId} ({log.actorRole})
                    </td>
                    <td className="py-2 px-3">{log.notes}</td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-neutral-400">
                      Configuration updates made above will be logged chronologically here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SHIPMENT DETAIL / NDR / RTO / REVERSE PICKUP MODAL */}
      {selectedShipment && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 w-full max-w-lg space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <span className="font-mono font-bold text-sm text-neutral-900 dark:text-white block">
                  {selectedShipment.awbNumber}
                </span>
                <span className="text-[11px] text-neutral-500">
                  Order {selectedShipment.orderId} · {selectedShipment.courierPartner} · {selectedShipment.shipmentStatus}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShipment(null)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="font-semibold text-neutral-600 dark:text-neutral-400 block">NDR / RTO / Return Reason</label>
              <input
                type="text"
                value={ndrReason}
                onChange={(e) => setNdrReason(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleShipmentAction(selectedShipment.shipmentId, 'ndr-reattempt')}
                  className="py-2 px-2 border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-bold rounded-lg cursor-pointer"
                >
                  NDR Reattempt
                </button>
                <button
                  type="button"
                  onClick={() => handleShipmentAction(selectedShipment.shipmentId, 'ndr-rto')}
                  className="py-2 px-2 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold rounded-lg cursor-pointer"
                >
                  Initiate RTO
                </button>
                <button
                  type="button"
                  onClick={() => handleShipmentAction(selectedShipment.shipmentId, 'reverse-pickup')}
                  className="py-2 px-2 border border-neutral-300 dark:border-neutral-700 font-bold rounded-lg cursor-pointer"
                >
                  Reverse Pickup
                </button>
                <button
                  type="button"
                  onClick={() => handleShipmentAction(selectedShipment.shipmentId, 'cancel')}
                  className="py-2 px-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  Cancel AWB
                </button>
              </div>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 space-y-2 max-h-48 overflow-y-auto">
              <span className="font-bold text-neutral-700 dark:text-neutral-300 block">Tracking Events Timeline</span>
              {(selectedShipment.events || []).map((ev: any, idx: number) => (
                <div key={idx} className="flex justify-between gap-2 text-[11px] border-b border-neutral-100 dark:border-neutral-800/60 pb-1.5">
                  <div>
                    <span className="font-bold">{ev.status}</span>
                    <span className="text-neutral-500"> — {ev.description}</span>
                  </div>
                  <span className="font-mono text-neutral-400 shrink-0">
                    {ev.location} · {new Date(ev.eventTimestamp).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
