/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { parseJsonSafe } from '../utils/safeJson';

interface BulkProductImportModalProps {
  isOpen: boolean;
  sellerId: string;
  onClose: () => void;
  onImportComplete: (importedCount: number) => void;
}

interface ParsedBulkRow {
  id: string;
  rowNumber: number;
  selected: boolean;
  name: string;
  priceRaw: string;
  price: number | null;
  discount: number;
  stock: number;
  category: string;
  brand: string;
  sku: string;
  description: string;
  images: string[];
  videoUrl?: string;
  tags: string[];
  shippingInfo: string;
  error?: string;
}

const TEMPLATE_HEADERS = [
  'name',
  'price',
  'discount',
  'stock',
  'category',
  'brand',
  'sku',
  'description',
  'images',
  'videoUrl',
  'tags',
  'shippingInfo'
];

const TEMPLATE_ROWS = [
  {
    name: 'Studio ANC Wireless Headphones Pro',
    price: 199.99,
    discount: 15,
    stock: 40,
    category: 'Electronics',
    brand: 'Aether Audio',
    sku: 'SKU-BULK-001',
    description: 'Active noise cancelling wireless headphones with 42-hour battery life and spatial audio.',
    images: '/images/anc-headphones.jpg',
    videoUrl: '',
    tags: 'audio, headphones, wireless',
    shippingInfo: 'Free Express Delivery (2-4 Business Days)'
  },
  {
    name: 'Ergonomic Walnut Laptop Riser',
    price: 68.5,
    discount: 10,
    stock: 25,
    category: 'Home & Office',
    brand: 'NordCraft',
    sku: 'SKU-BULK-002',
    description: 'Solid walnut desktop stand crafted for posture-friendly workspace ergonomics.',
    images: '/images/smart-watch.jpg',
    videoUrl: '',
    tags: 'desk, ergonomic, workspace',
    shippingInfo: 'Standard Insured Shipping (3-5 Business Days)'
  }
];

function normalizeHeaderKey(rawKey: string): string {
  return rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function splitListField(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  const str = String(value ?? '').trim();
  if (!str) return [];
  return str
    .split(/[,|\n;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function getMappedValue(normalizedRow: Record<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    if (alias in normalizedRow && String(normalizedRow[alias] ?? '').trim() !== '') {
      return normalizedRow[alias];
    }
  }
  return '';
}

function mapSpreadsheetRows(rawRows: Record<string, unknown>[]): ParsedBulkRow[] {
  return rawRows
    .map((rawObj, idx) => {
      const normalized: Record<string, unknown> = {};
      Object.entries(rawObj).forEach(([k, v]) => {
        normalized[normalizeHeaderKey(k)] = v;
      });

      const hasAnyValue = Object.values(normalized).some((val) => String(val ?? '').trim() !== '');
      if (!hasAnyValue) return null;

      const rowNumber = idx + 2;
      const name = String(
        getMappedValue(normalized, ['name', 'title', 'productname', 'producttitle', 'itemname', 'product'])
      ).trim();

      const priceRawVal = getMappedValue(normalized, [
        'price',
        'priceusd',
        'unitprice',
        'sellingprice',
        'mrp',
        'amount'
      ]);
      const priceRaw = String(priceRawVal ?? '').trim();
      const cleanedPrice = priceRaw.replace(/[^0-9.-]/g, '');
      const parsedPrice = cleanedPrice !== '' ? Number(cleanedPrice) : NaN;
      const validPrice = !Number.isNaN(parsedPrice) && parsedPrice >= 0 ? Number(parsedPrice.toFixed(2)) : null;

      const discountRaw = String(
        getMappedValue(normalized, ['discount', 'discountpercent', 'discountpct', 'offer'])
      ).replace(/[^0-9.-]/g, '');
      const parsedDiscount = discountRaw !== '' ? Number(discountRaw) : 0;
      const discount = Number.isNaN(parsedDiscount) ? 0 : Math.max(0, Math.min(100, parsedDiscount));

      const stockRaw = String(
        getMappedValue(normalized, ['stock', 'stockunits', 'quantity', 'qty', 'inventory', 'units'])
      ).replace(/[^0-9.-]/g, '');
      const parsedStock = stockRaw !== '' ? Number(stockRaw) : 10;
      const stock = Number.isNaN(parsedStock) ? 10 : Math.max(0, Math.round(parsedStock));

      const category =
        String(getMappedValue(normalized, ['category', 'productcategory', 'department'])).trim() || 'Electronics';
      const brand =
        String(getMappedValue(normalized, ['brand', 'manufacturer', 'vendor', 'maker'])).trim() || 'AWF Brand';
      const sku = String(getMappedValue(normalized, ['sku', 'productsku', 'itemcode', 'code'])).trim();
      const description =
        String(
          getMappedValue(normalized, ['description', 'detaileddescription', 'details', 'summary'])
        ).trim() || `${name || 'Catalog Product'} — listed by seller.`;

      const images = splitListField(
        getMappedValue(normalized, ['images', 'image', 'imageurl', 'imageurls', 'photourl', 'thumbnail'])
      );
      const videoUrl = String(getMappedValue(normalized, ['videourl', 'video', 'productvideo'])).trim() || undefined;
      const tags = splitListField(getMappedValue(normalized, ['tags', 'keywords', 'labels']));
      const shippingInfo =
        String(getMappedValue(normalized, ['shippinginfo', 'shipping', 'delivery'])).trim() ||
        'Free Express Delivery (2-4 Business Days)';

      let error: string | undefined;
      if (!name) {
        error = 'Missing product name';
      } else if (validPrice === null) {
        error = 'Invalid price';
      }

      return {
        id: `row_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        rowNumber,
        selected: !error,
        name,
        priceRaw: priceRaw || (validPrice !== null ? String(validPrice) : ''),
        price: validPrice,
        discount,
        stock,
        category,
        brand,
        sku,
        description,
        images,
        videoUrl,
        tags,
        shippingInfo,
        error
      } as ParsedBulkRow;
    })
    .filter((row): row is ParsedBulkRow => row !== null);
}

export const BulkProductImportModal: React.FC<BulkProductImportModalProps> = ({
  isOpen,
  sellerId,
  onClose,
  onImportComplete
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workbookRef = useRef<XLSX.WorkBook | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [rows, setRows] = useState<ParsedBulkRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<{ processed: number; total: number }>({ processed: 0, total: 0 });
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skippedCount: number;
    errors: Array<{ row: number; name?: string; message: string }>;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, onClose]);

  const resetState = () => {
    workbookRef.current = null;
    setFileName('');
    setSheetNames([]);
    setSelectedSheet('');
    setRows([]);
    setParseError(null);
    setImportResult(null);
    setProgress({ processed: 0, total: 0 });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const loadWorksheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) {
      setParseError(`Sheet "${sheetName}" could not be read.`);
      setRows([]);
      return;
    }

    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    const parsed = mapSpreadsheetRows(jsonRows);

    if (parsed.length === 0) {
      setParseError('No product rows were found in this file. Check that row 1 contains column headers (such as name and price).');
      setRows([]);
      return;
    }

    setParseError(null);
    setRows(parsed);
  };

  const handleFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')) {
      setParseError('Unsupported file format. Please upload a .csv, .xls, or .xlsx file.');
      return;
    }

    try {
      setImportResult(null);
      setParseError(null);
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
        setParseError('This spreadsheet does not contain any readable sheets.');
        return;
      }

      workbookRef.current = workbook;
      setFileName(file.name);
      setSheetNames(workbook.SheetNames);
      const firstSheet = workbook.SheetNames[0];
      setSelectedSheet(firstSheet);
      loadWorksheet(workbook, firstSheet);
    } catch (err: any) {
      console.error('Spreadsheet parse error:', err);
      setParseError(err?.message || 'Unable to parse spreadsheet. Please check the file formatting.');
      setRows([]);
    }
  };

  const handleSheetChange = (nextSheet: string) => {
    setSelectedSheet(nextSheet);
    setImportResult(null);
    if (workbookRef.current) {
      loadWorksheet(workbookRef.current, nextSheet);
    }
  };

  const downloadTemplate = (format: 'csv' | 'xlsx') => {
    const worksheet = XLSX.utils.json_to_sheet(TEMPLATE_ROWS, { header: TEMPLATE_HEADERS });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');
    if (format === 'csv') {
      XLSX.writeFile(workbook, 'awf_bulk_products_template.csv', { bookType: 'csv' });
    } else {
      XLSX.writeFile(workbook, 'awf_bulk_products_template.xlsx', { bookType: 'xlsx' });
    }
  };

  const validRows = useMemo(() => rows.filter((r) => !r.error), [rows]);
  const invalidRows = useMemo(() => rows.filter((r) => Boolean(r.error)), [rows]);
  const selectedValidRows = useMemo(() => rows.filter((r) => r.selected && !r.error), [rows]);

  const toggleRowSelection = (id: string) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id && !row.error ? { ...row, selected: !row.selected } : row))
    );
  };

  const toggleAllValid = () => {
    const allSelected = validRows.length > 0 && selectedValidRows.length === validRows.length;
    setRows((prev) =>
      prev.map((row) => (row.error ? row : { ...row, selected: !allSelected }))
    );
  };

  const handleRemoveRow = (id: string) => {
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const handleImportSubmit = async () => {
    if (selectedValidRows.length === 0 || isImporting) return;

    setIsImporting(true);
    setParseError(null);
    setImportResult(null);
    setProgress({ processed: 0, total: selectedValidRows.length });

    const BATCH_SIZE = 40;
    let totalImported = 0;
    let totalSkipped = 0;
    const allErrors: Array<{ row: number; name?: string; message: string }> = [];

    try {
      for (let offset = 0; offset < selectedValidRows.length; offset += BATCH_SIZE) {
        const chunk = selectedValidRows.slice(offset, offset + BATCH_SIZE);
        const payload = {
          sellerId,
          products: chunk.map((row) => ({
            rowNumber: row.rowNumber,
            name: row.name,
            price: row.price,
            discount: row.discount,
            stock: row.stock,
            category: row.category,
            brand: row.brand,
            sku: row.sku,
            description: row.description,
            images: row.images,
            videoUrl: row.videoUrl,
            tags: row.tags,
            shippingInfo: row.shippingInfo
          }))
        };

        let response: Response | null = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          response = await fetch('/api/products/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          if (response.ok || response.status < 500) break;
          await new Promise((resolve) => setTimeout(resolve, 400));
        }

        const data = response
          ? await parseJsonSafe<{
              importedCount?: number;
              skippedCount?: number;
              errors?: Array<{ row: number; name?: string; message: string }>;
              dbSync?: { synced?: boolean; error?: string | null };
              message?: string;
            }>(response, {})
          : {};

        if (!response || (!response.ok && !data.importedCount)) {
          const msg = data.message || `Server returned ${response?.status || 'network error'}`;
          chunk.forEach((row) => {
            allErrors.push({ row: row.rowNumber, name: row.name, message: msg });
          });
          totalSkipped += chunk.length;
        } else {
          totalImported += Number(data.importedCount || 0);
          totalSkipped += Number(data.skippedCount || 0);
          if (Array.isArray(data.errors)) {
            allErrors.push(...data.errors);
          }
          if (data.dbSync?.synced === false && data.dbSync?.error) {
            setParseError(`PostgreSQL sync notice: ${data.dbSync.error}`);
          }
        }

        setProgress({
          processed: Math.min(offset + chunk.length, selectedValidRows.length),
          total: selectedValidRows.length
        });
      }

      setImportResult({
        importedCount: totalImported,
        skippedCount: totalSkipped,
        errors: allErrors
      });

      if (totalImported > 0) {
        onImportComplete(totalImported);
      }
    } catch (err: any) {
      console.error('Bulk import failed:', err);
      setParseError(err?.message || 'Unexpected network error during bulk import.');
    } finally {
      setIsImporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
    >
      <div className="bg-white dark:bg-neutral-900 rounded-2xl w-full max-w-5xl shadow-2xl border border-neutral-200 dark:border-neutral-800 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center text-neutral-900 dark:text-white">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="bulk-import-title" className="text-base font-bold text-neutral-900 dark:text-white">
                Bulk Import Products from CSV or Excel
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Upload a `.csv`, `.xls`, or `.xlsx` spreadsheet to preview and publish multiple products at once.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer disabled:opacity-40"
            aria-label="Close bulk import modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Template & Format Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                Need a formatted spreadsheet template?
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Required columns: <span className="font-mono text-neutral-800 dark:text-neutral-200">name</span>,{' '}
                <span className="font-mono text-neutral-800 dark:text-neutral-200">price</span>. Optional: discount, stock, category, brand, sku, description, images, videoUrl, tags, shippingInfo.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadTemplate('csv')}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV Template
              </button>
              <button
                type="button"
                onClick={() => downloadTemplate('xlsx')}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download Excel Template
              </button>
            </div>
          </div>

          {/* Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) handleFile(dropped);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border border-dashed p-6 text-center transition cursor-pointer ${
              isDragging
                ? 'border-neutral-900 dark:border-white bg-neutral-100 dark:bg-neutral-800'
                : 'border-neutral-300 dark:border-neutral-700 hover:border-neutral-400 dark:hover:border-neutral-500 bg-white dark:bg-neutral-900'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xls,.xlsx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <Upload className="h-6 w-6 mx-auto mb-2 text-neutral-500 dark:text-neutral-400" />
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">
              {fileName ? `Loaded: ${fileName}` : 'Drop your CSV or Excel file here, or click to browse'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Supports .csv, .xls, and .xlsx files · Multiple image URLs can be comma-separated
            </p>
          </div>

          {/* Parse / Network Error */}
          {parseError && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Import Result Summary */}
          {importResult && (
            <div
              className={`p-4 rounded-xl border text-xs space-y-2 ${
                importResult.importedCount > 0
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold">
                  {importResult.importedCount > 0 ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    Imported {importResult.importedCount} product{importResult.importedCount === 1 ? '' : 's'}
                    {importResult.skippedCount > 0 ? ` · ${importResult.skippedCount} skipped` : ''}
                  </span>
                </div>
                {importResult.importedCount > 0 && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-1 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
              {importResult.errors.length > 0 && (
                <ul className="space-y-1 pl-6 list-disc text-[11px] opacity-90 max-h-24 overflow-y-auto">
                  {importResult.errors.slice(0, 10).map((err, index) => (
                    <li key={`${err.row}_${index}`}>
                      Row {err.row}
                      {err.name ? ` (${err.name})` : ''}: {err.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Parsed Rows Preview */}
          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    Preview ({rows.length} rows)
                  </span>
                  <span className="text-neutral-500 dark:text-neutral-400">
                    {selectedValidRows.length} selected ready · {invalidRows.length} with errors
                  </span>
                  {sheetNames.length > 1 && (
                    <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                      <span>Sheet:</span>
                      <select
                        value={selectedSheet}
                        onChange={(e) => handleSheetChange(e.target.value)}
                        className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-medium"
                      >
                        {sheetNames.map((sheet) => (
                          <option key={sheet} value={sheet}>
                            {sheet}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  onClick={resetState}
                  disabled={isImporting}
                  className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer disabled:opacity-40"
                >
                  Clear File
                </button>
              </div>

              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-800 border-b border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400">
                      <tr>
                        <th className="py-2.5 px-3 w-9">
                          <input
                            type="checkbox"
                            checked={validRows.length > 0 && selectedValidRows.length === validRows.length}
                            onChange={toggleAllValid}
                            aria-label="Select all valid rows"
                            className="rounded border-neutral-300 cursor-pointer"
                          />
                        </th>
                        <th className="py-2.5 px-3 font-semibold">Row</th>
                        <th className="py-2.5 px-3 font-semibold">Product Name</th>
                        <th className="py-2.5 px-3 font-semibold">Category</th>
                        <th className="py-2.5 px-3 font-semibold">Price</th>
                        <th className="py-2.5 px-3 font-semibold">Stock</th>
                        <th className="py-2.5 px-3 font-semibold">SKU</th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                        <th className="py-2.5 px-3 w-9 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {rows.map((row) => (
                        <tr
                          key={row.id}
                          className={
                            row.error
                              ? 'bg-red-50/60 dark:bg-red-950/20 text-neutral-700 dark:text-neutral-300'
                              : 'bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                          }
                        >
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              disabled={Boolean(row.error) || isImporting}
                              checked={row.selected}
                              onChange={() => toggleRowSelection(row.id)}
                              aria-label={`Select row ${row.rowNumber}`}
                              className="rounded border-neutral-300 cursor-pointer disabled:opacity-40"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono text-neutral-500">{row.rowNumber}</td>
                          <td className="py-2.5 px-3 font-medium max-w-[220px] truncate" title={row.name}>
                            {row.name || <span className="text-red-600 dark:text-red-400 italic">Missing</span>}
                          </td>
                          <td className="py-2.5 px-3 text-neutral-500 dark:text-neutral-400">{row.category}</td>
                          <td className="py-2.5 px-3 font-mono">
                            {row.price !== null ? (
                              `$${row.price.toFixed(2)}`
                            ) : (
                              <span className="text-red-600 dark:text-red-400">{row.priceRaw || 'Invalid'}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono">{row.stock}</td>
                          <td className="py-2.5 px-3 font-mono text-neutral-500">
                            {row.sku || 'Auto'}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.error ? (
                              <span className="text-red-600 dark:text-red-400 font-medium">{row.error}</span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">Ready</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              disabled={isImporting}
                              className="p-1 text-neutral-400 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer disabled:opacity-40"
                              aria-label={`Remove row ${row.rowNumber}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Batch Progress Bar */}
          {isImporting && progress.total > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
                <span>Uploading catalog rows...</span>
                <span className="font-mono">
                  {progress.processed} / {progress.total}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                <div
                  className="h-full bg-neutral-900 dark:bg-white transition-all duration-300"
                  style={{ width: `${Math.round((progress.processed / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            className="px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImportSubmit}
            disabled={selectedValidRows.length === 0 || isImporting}
            className="px-5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
          >
            {isImporting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" />
                Import {selectedValidRows.length} Product{selectedValidRows.length === 1 ? '' : 's'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
