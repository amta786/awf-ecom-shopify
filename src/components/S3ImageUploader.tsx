/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Upload, Image as ImageIcon, CheckCircle, AlertCircle, Trash2, Star, CloudUpload, HardDrive, ExternalLink, Loader2, RefreshCw, Database, FileText, Check, Download } from 'lucide-react';
import { ProductMedia } from '../types';
import { parseJsonOrNull, parseJsonOrThrow, parseJsonSafe } from '../utils/safeJson';
import { getFallbackImage, resolveImageUrl } from '../utils/imageFallback';

interface S3ImageUploaderProps {
  productId?: string;
  onMediaUploaded?: (mediaUrl: string, allMedia: ProductMedia[]) => void;
  onPrimaryImageSelected?: (mediaUrl: string) => void;
  initialMediaUrls?: string[];
}

export const S3ImageUploader: React.FC<S3ImageUploaderProps> = ({
  productId,
  onMediaUploaded,
  onPrimaryImageSelected,
  initialMediaUrls = []
}) => {
  const [s3Config, setS3Config] = useState<{
    configured: boolean;
    bucketName: string | null;
    region: string;
    hasAccessKey: boolean;
    hasSecretKey: boolean;
    hasBucketName?: boolean;
    missingVars?: string[];
  }>({
    configured: false,
    bucketName: null,
    region: 'us-east-1',
    hasAccessKey: false,
    hasSecretKey: false,
    hasBucketName: false,
    missingVars: []
  });
  const [checkingConfig, setCheckingConfig] = useState(true);

  const [mediaList, setMediaList] = useState<ProductMedia[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Catalog S3 Sync State
  const [isSyncingCatalog, setIsSyncingCatalog] = useState(false);
  const [isSyncingMediaTable, setIsSyncingMediaTable] = useState(false);
  const [catalogSyncResult, setCatalogSyncResult] = useState<{
    count: number;
    message: string;
    items?: Array<{ productId: string; name: string; key?: string; mediaUrl?: string }>;
  } | null>(null);

  // S3 Object Listing & Fetch/Import State
  const [s3Objects, setS3Objects] = useState<Array<{ key: string; size: number; lastModified?: string; url: string }>>([]);
  const [isFetchingS3Objects, setIsFetchingS3Objects] = useState(false);
  const [isImportingFromS3, setIsImportingFromS3] = useState(false);
  const [showObjectExplorer, setShowObjectExplorer] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFetchS3Objects = async () => {
    setIsFetchingS3Objects(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/s3/objects?prefix=products/');
      if (!res.ok) {
        const errData = await parseJsonSafe<any>(res, {});
        throw new Error(errData.message || `Server returned ${res.status}`);
      }
      const data = await parseJsonOrThrow<any>(res, 'Failed to fetch S3 objects');
      setS3Objects(data.items || []);
      setShowObjectExplorer(true);
      if (data.items && data.items.length === 0) {
        setSuccessMessage('Listed S3 objects under products/ prefix.');
      } else {
        setSuccessMessage(`Successfully fetched ${data.items.length} objects from AWS S3 bucket.`);
      }
    } catch (err: any) {
      console.error('Fetch S3 Objects Error:', err);
      setErrorMessage(`Failed to fetch objects from S3 bucket: ${err.message || 'Error occurred'}`);
    } finally {
      setIsFetchingS3Objects(false);
    }
  };

  const handleImportFromS3 = async (objectKey?: string) => {
    setIsImportingFromS3(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/s3/fetch-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: objectKey })
      });
      if (!res.ok) {
        const errData = await parseJsonSafe<any>(res, {});
        throw new Error(errData.message || `Server returned ${res.status}`);
      }
      const data = await parseJsonOrThrow<any>(res, 'Failed to import from S3');
      setSuccessMessage(data.message || `Imported ${data.count || 0} product items from S3 bucket.`);
      if (productId) {
        loadProductMedia();
      }
    } catch (err: any) {
      console.error('S3 Fetch & Import Error:', err);
      setErrorMessage(`Failed to fetch and import data from AWS S3: ${err.message || 'Error occurred'}`);
    } finally {
      setIsImportingFromS3(false);
    }
  };

  const handleSyncMediaTable = async () => {
    setIsSyncingMediaTable(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/products/sync-media', { method: 'POST' });
      if (!res.ok) {
        const errData = await parseJsonSafe<any>(res, {});
        throw new Error(errData.message || `Server returned ${res.status}`);
      }
      const data = await parseJsonOrThrow<any>(res, 'Failed to sync media table');
      setSuccessMessage(data.message || `Successfully synced product images into product_media table.`);
      if (productId) {
        loadProductMedia();
      }
    } catch (err: any) {
      console.error('product_media Table Sync Error:', err);
      setErrorMessage(`Failed to insert images into product_media table: ${err.message || 'Error occurred'}`);
    } finally {
      setIsSyncingMediaTable(false);
    }
  };

  const handleSyncProductCatalogToS3 = async () => {
    setIsSyncingCatalog(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const endpoint = productId ? `/api/products/${productId}/sync-s3` : '/api/products/sync-s3';
      const res = await fetch(endpoint, { method: 'POST' });
      if (!res.ok) {
        const errData = await parseJsonSafe<any>(res, {});
        throw new Error(errData.message || `Server returned ${res.status}`);
      }
      const data = await parseJsonOrThrow<any>(res, 'Failed to sync catalog to S3');
      if (productId) {
        setSuccessMessage(`Product data inserted into AWS S3 bucket: products/${productId}/product_${productId}.json`);
      } else {
        setCatalogSyncResult({
          count: data.count || 0,
          message: data.message || `Successfully synced ${data.count || 0} product JSON records to AWS S3 bucket.`,
          items: data.items || []
        });
        setSuccessMessage(`Catalog synced! Inserted ${data.count || 0} product JSON datasets into S3 bucket (${s3Config.bucketName || 'Amazon S3'}).`);
      }
    } catch (err: any) {
      console.error('S3 Product Sync Error:', err);
      setErrorMessage(`Failed to sync product data to Amazon S3: ${err.message || 'Error occurred'}`);
    } finally {
      setIsSyncingCatalog(false);
    }
  };

  // Fetch S3 Configuration
  const checkS3Config = async () => {
    setCheckingConfig(true);
    try {
      const res = await fetch('/api/media/s3-config', { cache: 'no-store' });
      if (res.ok) {
        const data = await parseJsonOrNull(res);
        if (data) setS3Config(data);
      }
    } catch (err) {
      console.warn('Could not fetch S3 config:', err);
    } finally {
      setCheckingConfig(false);
    }
  };

  // Fetch product_media entries for this product
  const loadProductMedia = async () => {
    if (!productId) return;
    setLoadingMedia(true);
    try {
      const res = await fetch(`/api/products/${productId}/media`);
      if (res.ok) {
        const data = await parseJsonOrNull<any>(res);
        if (data) setMediaList(data.items || []);
      }
    } catch (err) {
      console.warn('Could not fetch product media:', err);
    } finally {
      setLoadingMedia(false);
    }
  };

  useEffect(() => {
    checkS3Config();
    if (productId) {
      loadProductMedia();
    }
  }, [productId]);

  const handleFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setUploading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const uploadedItems: ProductMedia[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const lowerName = file.name.toLowerCase();
      const isImageByExt = /\.(jpe?g|png|webp|gif|bmp|heic|tiff?|svg)$/i.test(lowerName);
      const isVideoByExt = /\.(mp4|webm|mov|m4v|ogg)$/i.test(lowerName);
      const resolvedMime =
        file.type ||
        (isVideoByExt ? 'video/mp4' : lowerName.endsWith('.png') ? 'image/png' : lowerName.endsWith('.webp') ? 'image/webp' : lowerName.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg');

      // Validate file type
      if (!resolvedMime.startsWith('image/') && !resolvedMime.startsWith('video/') && !isImageByExt && !isVideoByExt) {
        setErrorMessage(`File "${file.name}" is not a supported image or video format.`);
        continue;
      }

      // Pre-check file size (limit raw files/videos to 15MB to prevent HTTP payload buffer overflow)
      const maxSizeBytes = 15 * 1024 * 1024;
      if (!resolvedMime.startsWith('image/') && file.size > maxSizeBytes) {
        setErrorMessage(`File "${file.name}" (${(file.size / (1024 * 1024)).toFixed(1)}MB) exceeds maximum allowable video/file size of 15MB. Please select a smaller file.`);
        continue;
      }

      setUploadProgress(`Uploading "${file.name}" (${(file.size / (1024 * 1024)).toFixed(1)}MB)...`);

      try {
        const prepared = await prepareUploadPayload(file, resolvedMime);

        // Safety check on payload size
        if (prepared.blob.size > 15 * 1024 * 1024) {
          throw new Error(`File payload for "${file.name}" is too large to send (${(prepared.blob.size / (1024 * 1024)).toFixed(1)}MB). Please select a smaller file.`);
        }

        const isPrimaryFlag = mediaList.length === 0 && i === 0;
        const resolvedMediaType = prepared.mimeType.startsWith('video/') ? 'video' : 'image';
        const qs = new URLSearchParams({
          fileName: file.name,
          fileType: prepared.mimeType,
          productId: productId || 'temp_product',
          isPrimary: String(isPrimaryFlag),
          mediaType: resolvedMediaType,
        }).toString();

        // Strategy 1: Raw binary upload to /api/products/media (smallest payload, bypasses JSON data-URI WAF rules)
        let res = await fetch(`/api/products/media?${qs}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
          },
          body: prepared.blob,
        });

        // Strategy 2: If binary rejected by proxy/runtime (including 400/403/404/405/415), retry with URL-safe base64url JSON
        if (!res.ok && res.status !== 413 && res.status !== 503) {
          const base64url = await blobToBase64Url(prepared.blob);
          const jsonBody = JSON.stringify({
            fileName: file.name,
            fileData: base64url,
            encoding: 'base64url',
            fileType: prepared.mimeType,
            productId: productId || 'temp_product',
            isPrimary: isPrimaryFlag,
            mediaType: resolvedMediaType,
          });

          res = await fetch('/api/products/media', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: jsonBody,
          });

          // Strategy 3: Fallback to /api/media/upload if /api/products/media returned non-OK
          if (!res.ok && res.status !== 413 && res.status !== 503) {
            res = await fetch('/api/media/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: jsonBody,
            });
          }
        }

        if (!res.ok) {
          const errData = await parseJsonSafe<any>(res, {});
          if (res.status === 413) {
            throw new Error(errData.message || 'File payload exceeds the maximum server size limit. Please choose a smaller file.');
          }
          throw new Error(errData.message || errData.error || `Server returned ${res.status}`);
        }

        const data = await parseJsonOrThrow<any>(res, 'Media upload returned invalid response');
        if (data.success && data.media) {
          uploadedItems.push(data.media);
          setSuccessMessage(
            data.uploadInfo.isS3
              ? `Successfully uploaded to AWS S3 bucket: ${data.uploadInfo.bucket}`
              : data.uploadInfo.message
          );

          if (onPrimaryImageSelected && (data.media.isPrimary || mediaList.length === 0)) {
            onPrimaryImageSelected(data.media.mediaUrl);
          }
        }
      } catch (err: any) {
        console.error(err);
        setErrorMessage(`Error uploading ${file.name}: ${err.message || 'Upload failed'}`);
      }
    }

    setUploading(false);
    setUploadProgress(null);

    // Refresh media list
    if (productId) {
      await loadProductMedia();
    } else {
      setMediaList(prev => [...prev, ...uploadedItems]);
    }

    if (onMediaUploaded && uploadedItems.length > 0) {
      const lastItem = uploadedItems[uploadedItems.length - 1];
      onMediaUploaded(lastItem.mediaUrl, [...mediaList, ...uploadedItems]);
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const blobToBase64Url = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const rawBase64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(rawBase64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''));
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(blob);
    });
  };

  const prepareUploadPayload = (file: File, resolvedMime: string): Promise<{ blob: Blob; mimeType: string }> => {
    return new Promise((resolve) => {
      const isImage = resolvedMime.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|tiff?)$/i.test(file.name);
      const isSvg = resolvedMime === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

      if (isImage && !isSvg) {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          const maxDim = 1280;
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(
              (blob) => {
                if (blob && blob.size <= 2.5 * 1024 * 1024) {
                  resolve({ blob, mimeType: 'image/jpeg' });
                } else if (blob) {
                  canvas.toBlob(
                    (smallerBlob) => {
                      resolve({ blob: smallerBlob || blob, mimeType: 'image/jpeg' });
                    },
                    'image/jpeg',
                    0.65
                  );
                } else {
                  resolve({ blob: file, mimeType: resolvedMime });
                }
              },
              'image/jpeg',
              0.8
            );
            return;
          }
          resolve({ blob: file, mimeType: resolvedMime });
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, mimeType: resolvedMime });
        };
        img.src = objectUrl;
      } else {
        resolve({ blob: file, mimeType: resolvedMime });
      }
    });
  };

  const handleSetPrimary = async (media: ProductMedia) => {
    try {
      const res = await fetch(`/api/media/${media.id}/primary`, {
        method: 'PATCH'
      });
      if (res.ok) {
        if (productId) {
          await loadProductMedia();
        } else {
          setMediaList(prev =>
            prev.map(m => ({ ...m, isPrimary: m.id === media.id }))
          );
        }
        if (onPrimaryImageSelected) {
          onPrimaryImageSelected(media.mediaUrl);
        }
        setSuccessMessage('Primary product thumbnail updated successfully.');
      }
    } catch (err) {
      console.error('Failed to set primary image:', err);
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!window.confirm('Are you sure you want to delete this media item from AWS S3 and database?')) {
      return;
    }
    try {
      const res = await fetch(`/api/media/${mediaId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        if (productId) {
          await loadProductMedia();
        } else {
          setMediaList(prev => prev.filter(m => m.id !== mediaId));
        }
        setSuccessMessage('Media removed from S3 bucket and database.');
      }
    } catch (err) {
      console.error('Failed to delete media:', err);
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
      {/* Header & AWS S3 Configuration Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h4 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <CloudUpload className="w-4 h-4 text-amber-400" />
            AWS S3 Bucket Media Storage
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Directly upload high-resolution product photos & media to AWS S3 (`product_media` table)
          </p>
        </div>

        {/* S3 Badge */}
        <div className="flex items-center gap-2">
          {checkingConfig ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Checking S3 status...
            </span>
          ) : s3Config.configured ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              <CheckCircle className="w-3.5 h-3.5" />
              S3 Bucket: <span className="font-mono text-emerald-300">{s3Config.bucketName}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-300 border border-amber-500/30">
              <HardDrive className="w-3.5 h-3.5" />
              Local Media Storage (S3 Fallback)
            </span>
          )}
          <button
            type="button"
            onClick={checkS3Config}
            className="p-1 text-slate-400 hover:text-slate-200 transition"
            title="Refresh S3 Status"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingConfig ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Info Banner if credentials need configuration */}
      {!checkingConfig && !s3Config.configured && (
        <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-medium text-amber-300">AWS S3 Configuration Status:</span>
            <p>
              Uploads currently save to PostgreSQL/local storage. To stream uploads live to your production S3 bucket, configure{' '}
              {(s3Config.missingVars && s3Config.missingVars.length > 0
                ? s3Config.missingVars
                : ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_S3_BUCKET_NAME']
              ).map((envKey, idx, arr) => (
                <React.Fragment key={envKey}>
                  <code className="bg-amber-950/60 text-amber-200 px-1 py-0.5 rounded font-mono text-[11px]">{envKey}</code>
                  {idx < arr.length - 1 ? ', ' : ' '}
                </React.Fragment>
              ))}
              in your runtime Environment Variables / Secrets (note: <code className="bg-amber-950/60 text-amber-200 px-1 py-0.5 rounded font-mono text-[11px]">.env.example</code> is not loaded at runtime).
            </p>
          </div>
        </div>
      )}

      {/* Product JSON Data, Media Table Insertion & Fetch/Import Controls for AWS S3 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                {productId ? 'Product JSON S3 Sync' : 'Catalog S3 Insertion'}
              </h5>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-mono font-medium">
                Upload to S3
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {productId 
                ? `Insert / update this product's JSON dataset directly into Amazon S3 (\`products/${productId}/product_${productId}.json\`)`
                : `Upload all product JSON datasets into AWS S3 (\`products/<id>/product_<id>.json\` & \`catalog_all_products.json\`)`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSyncProductCatalogToS3}
            disabled={isSyncingCatalog}
            className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-900/40 disabled:opacity-50"
          >
            {isSyncingCatalog ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Uploading to S3...</span>
              </>
            ) : (
              <>
                <CloudUpload className="w-4 h-4" />
                <span>{productId ? 'Insert Product JSON to S3' : 'Sync Catalog to AWS S3'}</span>
              </>
            )}
          </button>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-amber-400" />
              <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Media Table Sync
              </h5>
              <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-mono font-medium">
                product_media
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Insert image URLs and video URLs from product records into the <code className="bg-slate-900 text-slate-300 px-1 py-0.5 rounded font-mono text-[11px]">product_media</code> table.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSyncMediaTable}
            disabled={isSyncingMediaTable}
            className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-amber-950/50 disabled:opacity-50"
          >
            {isSyncingMediaTable ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Syncing Media Table...</span>
              </>
            ) : (
              <>
                <Database className="w-4 h-4" />
                <span>Sync to product_media Table</span>
              </>
            )}
          </button>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-sky-400" />
              <h5 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Fetch Data from S3
              </h5>
              <span className="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded-full font-mono font-medium">
                Fetch & Import
              </span>
            </div>
            <p className="text-xs text-slate-400">
              List S3 objects and fetch product JSON datasets from AWS S3 bucket directly into your application store.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFetchS3Objects}
              disabled={isFetchingS3Objects}
              className="flex-1 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer shadow-lg shadow-sky-950/50 disabled:opacity-50"
            >
              {isFetchingS3Objects ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Fetching...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>List Objects</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleImportFromS3()}
              disabled={isImportingFromS3}
              className="flex-1 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer shadow-lg shadow-indigo-950/50 disabled:opacity-50"
            >
              {isImportingFromS3 ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importing...</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>Import S3 Data</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* S3 Bucket Object Explorer */}
      {showObjectExplorer && (
        <div className="p-4 bg-slate-950/90 border border-sky-500/30 rounded-xl space-y-3 text-xs">
          <div className="flex items-center justify-between text-sky-400 font-bold border-b border-slate-800/80 pb-2">
            <span className="flex items-center gap-2">
              <Database className="w-4 h-4" />
              AWS S3 Bucket Object Explorer (`{s3Config.bucketName || 'Amazon S3'}`)
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-slate-400">{s3Objects.length} Objects</span>
              <button
                type="button"
                onClick={() => setShowObjectExplorer(false)}
                className="text-slate-500 hover:text-slate-300 text-xs px-1"
              >
                ×
              </button>
            </div>
          </div>

          {s3Objects.length === 0 ? (
            <p className="text-slate-400 text-center py-3 font-mono text-[11px]">
              No objects found under <code className="text-sky-300">products/</code> prefix in S3 bucket. Click "Sync Catalog to AWS S3" or upload media below to populate S3 objects!
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 font-mono text-[11px]">
              {s3Objects.map((obj) => (
                <div key={obj.key} className="flex items-center justify-between p-2 bg-slate-900/80 border border-slate-800 rounded-lg hover:border-slate-700 transition">
                  <div className="flex flex-col truncate max-w-[65%]">
                    <span className="text-slate-200 font-semibold truncate" title={obj.key}>{obj.key}</span>
                    <span className="text-[10px] text-slate-400 flex items-center gap-2 font-mono">
                      <span>{(obj.size / 1024).toFixed(1)} KB</span>
                      {obj.lastModified && <span>• {new Date(obj.lastModified).toLocaleTimeString()}</span>}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-sans">
                    <a
                      href={obj.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] flex items-center gap-1 transition"
                    >
                      <ExternalLink className="w-3 h-3 text-sky-400" /> View
                    </a>
                    {obj.key.endsWith('.json') && (
                      <button
                        type="button"
                        onClick={() => handleImportFromS3(obj.key)}
                        disabled={isImportingFromS3}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-[10px] flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3 h-3" /> Import
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Catalog Sync Results Details */}
      {catalogSyncResult && (
        <div className="p-3 bg-slate-950 border border-emerald-500/30 rounded-xl space-y-2 text-xs">
          <div className="flex items-center justify-between text-emerald-400 font-semibold">
            <span className="flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              {catalogSyncResult.message}
            </span>
            <span className="font-mono text-[11px] text-slate-400">{catalogSyncResult.count} Products Processed</span>
          </div>

          {catalogSyncResult.items && catalogSyncResult.items.length > 0 && (
            <div className="max-h-32 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-400 divide-y divide-slate-800/60 pt-1">
              {catalogSyncResult.items.map((item) => (
                <div key={item.productId} className="flex items-center justify-between py-1">
                  <span className="truncate max-w-[200px] text-slate-300">{item.name}</span>
                  <span className="text-emerald-400/90 text-[10px]">
                    {item.key || `products/${item.productId}/product_${item.productId}.json`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      {errorMessage && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center justify-between">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-red-400 hover:text-red-200">×</button>
        </div>
      )}

      {successMessage && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            {successMessage}
          </span>
          <button type="button" onClick={() => setSuccessMessage(null)} className="text-emerald-400 hover:text-emerald-200">×</button>
        </div>
      )}

      {/* Dropzone Upload Area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          handleFileSelect(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
          isDragOver
            ? 'border-amber-400 bg-amber-500/10'
            : 'border-slate-700 bg-slate-950/40 hover:border-slate-500 hover:bg-slate-900/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => handleFileSelect(e.target.files)}
        />

        <div className="flex flex-col items-center justify-center space-y-2">
          {uploading ? (
            <div className="flex flex-col items-center space-y-2 text-amber-400 py-2">
              <Loader2 className="w-8 h-8 animate-spin" />
              <p className="text-xs font-medium">{uploadProgress || 'Uploading to AWS S3...'}</p>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">
                  Click to select files or drag & drop images
                </p>
                <p className="text-xs text-slate-400">
                  PNG, JPG, WEBP, GIF or MP4 up to 20MB. Directly streams into <span className="font-mono text-slate-300">product_media</span> table.
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Uploaded Media Items Grid */}
      {loadingMedia ? (
        <div className="flex items-center justify-center py-6 text-slate-400 gap-2 text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
          <span>Fetching product media from database...</span>
        </div>
      ) : mediaList.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300 px-1">
            <span>Uploaded Media Entries ({mediaList.length})</span>
            <span className="text-slate-500 text-[11px]">Click star to set primary thumbnail</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {mediaList.map((media) => (
              <div
                key={media.id}
                className={`group relative rounded-lg overflow-hidden border bg-slate-950/80 transition ${
                  media.isPrimary ? 'border-amber-500 ring-1 ring-amber-500/50' : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Media Image Thumbnail */}
                <div className="aspect-square relative overflow-hidden bg-slate-900">
                  <img
                    src={resolveImageUrl(media.mediaUrl, { kind: 'product', label: media.fileName })}
                    alt={media.fileName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    onError={(e) => {
                      const fallback = getFallbackImage({ kind: 'product', label: media.fileName });
                      if (e.currentTarget.src !== fallback) {
                        e.currentTarget.src = fallback;
                      }
                    }}
                  />

                  {/* Primary Badge */}
                  {media.isPrimary && (
                    <span className="absolute top-2 left-2 bg-amber-500 text-slate-950 text-[10px] font-bold px-2 py-0.5 rounded shadow flex items-center gap-1">
                      <Star className="w-3 h-3 fill-slate-950" /> Primary
                    </span>
                  )}

                  {/* Overlay Action Buttons */}
                  <div className="absolute inset-0 bg-slate-950/70 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2 p-2">
                    {!media.isPrimary && (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(media)}
                        className="p-1.5 rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 transition"
                        title="Set as Primary Thumbnail"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <a
                      href={media.mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 transition"
                      title="View Full Resolution"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDeleteMedia(media.id)}
                      className="p-1.5 rounded-md bg-red-500/80 text-white hover:bg-red-600 transition"
                      title="Delete from S3 & Database"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Media File Details Footer */}
                <div className="p-2 text-[11px] space-y-0.5 bg-slate-900/90 border-t border-slate-800/60 truncate">
                  <p className="font-medium text-slate-200 truncate" title={media.fileName}>
                    {media.fileName}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate font-mono">
                    {media.id}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
