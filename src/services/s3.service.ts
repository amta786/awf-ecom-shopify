/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import fs from 'fs';
import path from 'path';

const BUNDLED_MEDIA_DIR = path.join(process.cwd(), 'datasheet', 'media');
const TMP_MEDIA_DIR = path.join('/tmp', 'datasheet', 'media');
const isServerlessMediaEnv = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    (globalThis as any).__APEX_SERVERLESS__
);
let writableMediaDir = isServerlessMediaEnv ? TMP_MEDIA_DIR : BUNDLED_MEDIA_DIR;

function isConfiguredValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (/^(MY_|YOUR_|PLACEHOLDER|REPLACE_ME)/i.test(trimmed)) return false;
  return true;
}

export function getS3Env() {
  const region = (process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1').trim() || 'us-east-1';
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.AWS_S3_BUCKET_NAME || process.env.AWS_BUCKET_NAME || '').trim();
  return { region, accessKeyId, secretAccessKey, bucketName };
}

export const isS3Configured = (): boolean => {
  const { accessKeyId, secretAccessKey, bucketName } = getS3Env();
  return (
    isConfiguredValue(accessKeyId) &&
    isConfiguredValue(secretAccessKey) &&
    isConfiguredValue(bucketName)
  );
};

export const getS3ConfigInfo = () => {
  const { region, accessKeyId, secretAccessKey, bucketName } = getS3Env();
  const hasAccessKey = isConfiguredValue(accessKeyId);
  const hasSecretKey = isConfiguredValue(secretAccessKey);
  const hasBucketName = isConfiguredValue(bucketName);
  const missingVars: string[] = [];
  if (!hasAccessKey) missingVars.push('AWS_ACCESS_KEY_ID');
  if (!hasSecretKey) missingVars.push('AWS_SECRET_ACCESS_KEY');
  if (!hasBucketName) missingVars.push('AWS_S3_BUCKET_NAME');

  return {
    configured: hasAccessKey && hasSecretKey && hasBucketName,
    bucketName: hasBucketName ? bucketName : null,
    region,
    hasAccessKey,
    hasSecretKey,
    hasBucketName,
    missingVars
  };
};

export const localMediaStore = new Map<string, { buffer: Buffer; contentType: string }>();

function ensureLocalMediaDir() {
  if (!fs.existsSync(writableMediaDir)) {
    fs.mkdirSync(writableMediaDir, { recursive: true });
  }
}

export function saveLocalMediaBuffer(mediaId: string, buffer: Buffer, contentType: string): void {
  const safeId = path.basename(mediaId);
  localMediaStore.set(safeId, { buffer, contentType });
  try {
    ensureLocalMediaDir();
    fs.writeFileSync(path.join(writableMediaDir, safeId), buffer);
    fs.writeFileSync(
      path.join(writableMediaDir, `${safeId}.meta.json`),
      JSON.stringify({ contentType, savedAt: new Date().toISOString() }),
      'utf-8'
    );
  } catch (err) {
    if (writableMediaDir !== TMP_MEDIA_DIR) {
      writableMediaDir = TMP_MEDIA_DIR;
      try {
        ensureLocalMediaDir();
        fs.writeFileSync(path.join(writableMediaDir, safeId), buffer);
        fs.writeFileSync(
          path.join(writableMediaDir, `${safeId}.meta.json`),
          JSON.stringify({ contentType, savedAt: new Date().toISOString() }),
          'utf-8'
        );
        return;
      } catch {
        // Fallback silently to in-memory store
      }
    }
    console.warn(`[Local Media] Could not persist ${safeId} to disk:`, err);
  }
}

export function getLocalMediaBuffer(mediaId: string): { buffer: Buffer; contentType: string } | undefined {
  const safeId = path.basename(mediaId);
  const cached = localMediaStore.get(safeId);
  if (cached) return cached;

  const candidateDirs = [writableMediaDir, TMP_MEDIA_DIR, BUNDLED_MEDIA_DIR];
  for (const dir of candidateDirs) {
    try {
      const filePath = path.join(dir, safeId);
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        let contentType = 'image/jpeg';
        const metaPath = path.join(dir, `${safeId}.meta.json`);
        if (fs.existsSync(metaPath)) {
          try {
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
            if (meta?.contentType) contentType = meta.contentType;
          } catch {
            // Ignore malformed meta file
          }
        }
        const entry = { buffer, contentType };
        localMediaStore.set(safeId, entry);
        return entry;
      }
    } catch (err) {
      console.warn(`[Local Media] Could not read ${safeId} from ${dir}:`, err);
    }
  }

  return undefined;
}

export function deleteLocalMediaBuffer(mediaId: string): void {
  const safeId = path.basename(mediaId);
  localMediaStore.delete(safeId);
  for (const dir of [writableMediaDir, TMP_MEDIA_DIR, BUNDLED_MEDIA_DIR]) {
    try {
      const filePath = path.join(dir, safeId);
      const metaPath = path.join(dir, `${safeId}.meta.json`);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    } catch (err) {
      console.warn(`[Local Media] Could not delete ${safeId} from ${dir}:`, err);
    }
  }
}

export async function uploadToS3(params: {
  mediaId?: string;
  fileName: string;
  fileData?: string; // Base64 string, base64url, or Data URL
  fileBuffer?: Buffer;
  encoding?: 'base64' | 'base64url';
  fileType: string;
  productId?: string;
}): Promise<{ mediaUrl: string; isS3: boolean; key: string; bucket: string; message: string }> {
  const { fileName, fileData = '', fileBuffer, encoding, fileType, productId } = params;
  const targetMediaId = params.mediaId || `med_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const pathPrefix = productId ? `products/${productId}` : 'products/uploads';
  const objectKey = `${pathPrefix}/${Date.now()}_${cleanFileName}`;

  let buffer: Buffer;
  if (fileBuffer && Buffer.isBuffer(fileBuffer)) {
    buffer = fileBuffer;
  } else if (encoding === 'base64url') {
    const standardBase64 = fileData.replace(/-/g, '+').replace(/_/g, '/');
    const padded = standardBase64 + '='.repeat((4 - (standardBase64.length % 4)) % 4);
    buffer = Buffer.from(padded, 'base64');
  } else if (fileData.startsWith('data:')) {
    const base64Content = fileData.split(',')[1] || '';
    buffer = Buffer.from(base64Content, 'base64');
  } else if (fileType === 'application/json' || fileData.trim().startsWith('{') || fileData.trim().startsWith('[')) {
    buffer = Buffer.from(fileData, 'utf-8');
  } else {
    try {
      buffer = Buffer.from(fileData, 'base64');
    } catch {
      buffer = Buffer.from(fileData, 'utf-8');
    }
  }

  const { region, accessKeyId, secretAccessKey, bucketName } = getS3Env();
  let s3FailureReason: string | undefined;

  if (isS3Configured()) {
    let activeRegion = region;
    try {
      const createClient = (reg: string) => new S3Client({
        region: reg,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });

      let s3Client = createClient(activeRegion);

      const command = new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: buffer,
        ContentType: fileType || 'image/jpeg',
      });

      try {
        await s3Client.send(command);
      } catch (uploadErr: any) {
        // Detect target region from S3 endpoint redirect error header
        const targetRegion =
          uploadErr?.$response?.headers?.['x-amz-bucket-region'] ||
          uploadErr?.BucketRegion ||
          uploadErr?.region;

        if (targetRegion && targetRegion !== activeRegion) {
          console.log(`[AWS S3] Auto-correcting bucket endpoint region from '${activeRegion}' to '${targetRegion}'...`);
          activeRegion = targetRegion;
          s3Client = createClient(activeRegion);
          await s3Client.send(command);
        } else {
          throw uploadErr;
        }
      }

      const mediaUrl = `https://${bucketName}.s3.${activeRegion}.amazonaws.com/${objectKey}`;

      return {
        mediaUrl,
        isS3: true,
        key: objectKey,
        bucket: bucketName,
        message: `Successfully uploaded ${fileName} to AWS S3 bucket (${bucketName} in ${activeRegion})`
      };
    } catch (err: any) {
      s3FailureReason = err?.message || String(err);
      console.warn('[AWS S3 Upload Warning]:', s3FailureReason);
    }
  }

  // Fallback mode when S3 credentials are missing or failing in sandbox environment
  // Persist media buffer to disk + memory cache to serve via /api/media/file/:mediaId
  if (fileType !== 'application/json') {
    saveLocalMediaBuffer(targetMediaId, buffer, fileType || 'image/jpeg');
    return {
      mediaUrl: `/api/media/file/${targetMediaId}`,
      isS3: false,
      key: objectKey,
      bucket: bucketName || 'local-media-storage',
      message: s3FailureReason
        ? `Stored locally because S3 upload failed (${s3FailureReason}).`
        : 'Stored in persistent local media storage & served via local endpoint.'
    };
  }

  const textData = fileData.startsWith('data:') ? buffer.toString('utf-8') : fileData;
  return {
    mediaUrl: `data:${fileType || 'application/json'};charset=utf-8,${encodeURIComponent(textData.slice(0, 1000))}`,
    isS3: false,
    key: objectKey,
    bucket: bucketName || 'local-media-storage',
    message: s3FailureReason
      ? `JSON stored locally because S3 upload failed (${s3FailureReason}).`
      : 'JSON stored in local preview database.'
  };
}

export async function uploadProductJsonToS3(product: any): Promise<{
  mediaUrl: string;
  isS3: boolean;
  key: string;
  bucket: string;
  message: string;
}> {
  const productId = product.id || `prod_${Date.now()}`;
  const fileName = `product_${productId}.json`;
  const fileData = JSON.stringify(product, null, 2);

  return uploadToS3({
    fileName,
    fileData,
    fileType: 'application/json',
    productId
  });
}

export async function deleteFromS3(objectKey: string): Promise<boolean> {
  if (!isS3Configured() || !objectKey) return false;
  const { region, accessKeyId, secretAccessKey, bucketName } = getS3Env();
  let activeRegion = region;
  try {
    const createClient = (reg: string) => new S3Client({
      region: reg,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    let s3Client = createClient(activeRegion);

    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    });

    try {
      await s3Client.send(command);
    } catch (delErr: any) {
      const targetRegion =
        delErr?.$response?.headers?.['x-amz-bucket-region'] ||
        delErr?.BucketRegion ||
        delErr?.region;

      if (targetRegion && targetRegion !== activeRegion) {
        s3Client = createClient(targetRegion);
        await s3Client.send(command);
      } else {
        throw delErr;
      }
    }
    return true;
  } catch (err: any) {
    console.warn('[AWS S3 Delete Note]:', err.message || err);
    return false;
  }
}

export async function listS3Objects(prefix: string = ''): Promise<{
  isS3: boolean;
  bucket: string;
  region: string;
  items: Array<{
    key: string;
    size: number;
    lastModified?: string;
    url: string;
  }>;
  message: string;
}> {
  const { region, accessKeyId, secretAccessKey, bucketName } = getS3Env();
  if (isS3Configured()) {
    let activeRegion = region;
    try {
      const createClient = (reg: string) => new S3Client({
        region: reg,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });

      let s3Client = createClient(activeRegion);
      const command = new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: prefix || undefined,
        MaxKeys: 100,
      });

      let response;
      try {
        response = await s3Client.send(command);
      } catch (listErr: any) {
        const targetRegion =
          listErr?.$response?.headers?.['x-amz-bucket-region'] ||
          listErr?.BucketRegion ||
          listErr?.region;

        if (targetRegion && targetRegion !== activeRegion) {
          activeRegion = targetRegion;
          s3Client = createClient(activeRegion);
          response = await s3Client.send(command);
        } else {
          throw listErr;
        }
      }

      const items = (response.Contents || []).map(obj => ({
        key: obj.Key || '',
        size: obj.Size || 0,
        lastModified: obj.LastModified ? obj.LastModified.toISOString() : undefined,
        url: `https://${bucketName}.s3.${activeRegion}.amazonaws.com/${obj.Key}`
      }));

      return {
        isS3: true,
        bucket: bucketName,
        region: activeRegion,
        items,
        message: `Successfully listed ${items.length} objects from S3 bucket (${bucketName} in ${activeRegion}).`
      };
    } catch (err: any) {
      console.warn('[AWS S3 List Objects Warning]:', err.message || err);
      return {
        isS3: false,
        bucket: bucketName,
        region: activeRegion,
        items: [],
        message: `AWS S3 connection warning: ${err?.message || 'Unable to list objects'}`
      };
    }
  }

  return {
    isS3: false,
    bucket: bucketName || 'local-media-storage',
    region,
    items: [],
    message: 'S3 bucket listing in local preview mode.'
  };
}

export async function getS3Object(objectKey: string): Promise<{
  isS3: boolean;
  key: string;
  content: string;
  message: string;
}> {
  const { region, accessKeyId, secretAccessKey, bucketName } = getS3Env();
  if (isS3Configured() && objectKey) {
    let activeRegion = region;
    try {
      const createClient = (reg: string) => new S3Client({
        region: reg,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });

      let s3Client = createClient(activeRegion);
      const command = new GetObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      });

      let response;
      try {
        response = await s3Client.send(command);
      } catch (getErr: any) {
        const targetRegion =
          getErr?.$response?.headers?.['x-amz-bucket-region'] ||
          getErr?.BucketRegion ||
          getErr?.region;

        if (targetRegion && targetRegion !== activeRegion) {
          activeRegion = targetRegion;
          s3Client = createClient(activeRegion);
          response = await s3Client.send(command);
        } else {
          throw getErr;
        }
      }

      const content = response.Body ? await response.Body.transformToString() : '';

      return {
        isS3: true,
        key: objectKey,
        content,
        message: `Successfully fetched object ${objectKey} from S3 bucket (${bucketName}).`
      };
    } catch (err: any) {
      console.warn('[AWS S3 Get Object Warning]:', err.message || err);
    }
  }

  return {
    isS3: false,
    key: objectKey,
    content: '',
    message: 'Could not fetch object from S3.'
  };
}
