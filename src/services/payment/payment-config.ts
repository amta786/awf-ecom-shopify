/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import dotenv from 'dotenv';

let envInitialized = false;

function ensureEnvLoaded(): void {
  if (!envInitialized && typeof process !== 'undefined') {
    const isServerless = Boolean(
      process.env.VERCEL ||
        process.env.VERCEL_ENV ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        (globalThis as any).__APEX_SERVERLESS__
    );
    if (!isServerless) {
      try {
        dotenv.config({ override: false, quiet: true });
      } catch {
        // Runtime environment variables may already be injected without a .env file
      }
    }
    envInitialized = true;
  }
}

function normalizeEnvValue(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (
    !cleaned ||
    /^(MY_|YOUR_|REPLACE_|TEST_PLACEHOLDER|PLACEHOLDER|DEMO_|XXX)/i.test(cleaned) ||
    cleaned.toLowerCase().includes('placeholder')
  ) {
    return undefined;
  }
  return cleaned;
}

export interface PaymentGatewayEnvConfig {
  razorpay: {
    keyId: string | undefined;
    keyIdSource: string | null;
    keySecret: string | undefined;
    keySecretSource: string | null;
    hasDirectApiCredentials: boolean;
  };
  stripe: {
    secretKey: string | undefined;
    secretKeySource: string | null;
  };
  paypal: {
    clientId: string | undefined;
    clientSecret: string | undefined;
  };
  sharedSecret: string | undefined;
  sharedSecretSource: string | null;
}

/**
 * Loads payment gateway credentials and shared HMAC verification secrets
 * consistently from process.env across all backend payment services.
 */
export function loadPaymentEnvConfig(): PaymentGatewayEnvConfig {
  ensureEnvLoaded();

  const sharedSecretEnv = normalizeEnvValue(process.env.PAYMENT_SHARED_SECRET);
  const sharedSecretSource = sharedSecretEnv ? 'PAYMENT_SHARED_SECRET' : null;

  const rzpKeyIdDirect = normalizeEnvValue(process.env.RAZORPAY_KEY_ID);
  const rzpKeyIdVite = normalizeEnvValue(process.env.VITE_RAZORPAY_KEY_ID);
  const keyId = rzpKeyIdDirect || rzpKeyIdVite;
  const keyIdSource = rzpKeyIdDirect
    ? 'RAZORPAY_KEY_ID'
    : rzpKeyIdVite
      ? 'VITE_RAZORPAY_KEY_ID'
      : null;

  const rzpSecretDirect = normalizeEnvValue(process.env.RAZORPAY_KEY_SECRET);
  const keySecret = rzpSecretDirect || sharedSecretEnv;
  const keySecretSource = rzpSecretDirect
    ? 'RAZORPAY_KEY_SECRET'
    : sharedSecretEnv
      ? 'PAYMENT_SHARED_SECRET'
      : null;
  const hasDirectApiCredentials = Boolean(
    keyId &&
    /^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) &&
    rzpSecretDirect
  );

  const stripeSecretDirect = normalizeEnvValue(process.env.STRIPE_SECRET_KEY);
  const stripeSecretKey = stripeSecretDirect || sharedSecretEnv;
  const stripeSecretKeySource = stripeSecretDirect
    ? 'STRIPE_SECRET_KEY'
    : sharedSecretEnv
      ? 'PAYMENT_SHARED_SECRET'
      : null;

  const paypalClientId = normalizeEnvValue(process.env.PAYPAL_CLIENT_ID);
  const paypalClientSecret =
    normalizeEnvValue(process.env.PAYPAL_CLIENT_SECRET) || sharedSecretEnv;

  return {
    razorpay: {
      keyId,
      keyIdSource,
      keySecret,
      keySecretSource,
      hasDirectApiCredentials,
    },
    stripe: {
      secretKey: stripeSecretKey,
      secretKeySource: stripeSecretKeySource,
    },
    paypal: {
      clientId: paypalClientId,
      clientSecret: paypalClientSecret,
    },
    sharedSecret: sharedSecretEnv || rzpSecretDirect,
    sharedSecretSource: sharedSecretSource || (rzpSecretDirect ? 'RAZORPAY_KEY_SECRET' : null),
  };
}
