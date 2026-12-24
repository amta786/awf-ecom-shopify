/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { User } from '../types';
import { makeAvatarDataUri } from '../utils/imageFallback';

const LOCAL_USERS_CACHE_KEY = 'awf_users_cache_v1';

interface CachedUserRecord extends User {
  password?: string;
}

export const DEMO_USERS: CachedUserRecord[] = [
  {
    id: 'user_admin',
    name: 'Admin User',
    email: 'admin@ecommerce.com',
    password: 'admin123',
    role: 'admin',
    avatar: makeAvatarDataUri('Admin User'),
    phone: '+1 (555) 019-2831',
    addresses: [
      {
        id: 'addr_admin_hq',
        name: 'HQ Operations Office',
        street: '100 Innovation Way, Suite 400',
        city: 'San Francisco',
        state: 'CA',
        postalCode: '94107',
        country: 'United States',
        phone: '+1 (555) 019-2831',
        type: 'shipping',
      },
    ],
    createdAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'user_seller',
    name: 'AWF Merchant Co.',
    email: 'seller@ecommerce.com',
    password: 'seller123',
    role: 'seller',
    avatar: makeAvatarDataUri('AWF Merchant Co.'),
    phone: '+1 (555) 041-9988',
    addresses: [
      {
        id: 'addr_seller_wh',
        name: 'East Coast Distribution Center',
        street: '450 Logistics Blvd',
        city: 'Newark',
        state: 'NJ',
        postalCode: '07101',
        country: 'United States',
        phone: '+1 (555) 041-9988',
        type: 'shipping',
      },
    ],
    createdAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'user_customer',
    name: 'Jane Doe',
    email: 'customer@ecommerce.com',
    password: 'customer123',
    role: 'customer',
    avatar: makeAvatarDataUri('Jane Doe'),
    phone: '+1 (555) 123-4567',
    addresses: [
      {
        id: 'addr_customer_home',
        name: 'Jane Doe (Home)',
        street: '742 Evergreen Terrace',
        city: 'Springfield',
        state: 'IL',
        postalCode: '62704',
        country: 'United States',
        phone: '+1 (555) 123-4567',
        type: 'shipping',
      },
    ],
    createdAt: '2026-07-01T00:00:00.000Z',
  },
];

function loadCachedUsers(): CachedUserRecord[] {
  const merged = new Map<string, CachedUserRecord>();
  for (const demo of DEMO_USERS) {
    merged.set(demo.email.toLowerCase(), { ...demo });
  }
  try {
    const raw = localStorage.getItem(LOCAL_USERS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.email === 'string') {
            merged.set(item.email.trim().toLowerCase(), item);
          }
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return Array.from(merged.values());
}

function saveCachedUsers(users: CachedUserRecord[]): void {
  try {
    localStorage.setItem(LOCAL_USERS_CACHE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage errors
  }
}

function stripPassword(record: CachedUserRecord): User {
  const { password: _, ...safeUser } = record;
  return safeUser;
}

export function cacheAuthUser(user: User): void {
  if (!user || !user.email) return;
  const normalized = user.email.trim().toLowerCase();
  const list = loadCachedUsers();
  const safeUser = stripPassword(user as CachedUserRecord);
  const idx = list.findIndex((u) => u.email.trim().toLowerCase() === normalized);
  const merged: CachedUserRecord = {
    ...safeUser,
    email: normalized,
  };
  if (idx === -1) {
    list.push(merged);
  } else {
    const existing = stripPassword(list[idx]);
    list[idx] = { ...existing, ...merged };
  }
  saveCachedUsers(list.map((entry) => stripPassword(entry)));
}

export function fallbackEmailLogin(email: string, password: string): User | null {
  const normalizedEmail = email.trim().toLowerCase();
  const demoMatch = DEMO_USERS.find((d) => d.email.toLowerCase() === normalizedEmail);
  if (!demoMatch || demoMatch.password !== password) return null;
  return stripPassword(demoMatch);
}

export function fallbackRegister(params: {
  name: string;
  email: string;
  password: string;
  role?: 'customer' | 'seller';
}): User {
  const trimmedName = params.name.trim();
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!trimmedName || !normalizedEmail || !params.password) {
    throw new Error('Name, email, and password are required.');
  }

  const list = loadCachedUsers();
  if (list.some((u) => u.email.trim().toLowerCase() === normalizedEmail)) {
    throw new Error('Email already registered');
  }

  const safeRole: 'customer' | 'seller' = params.role === 'seller' ? 'seller' : 'customer';
  const newUser: User = {
    id: `user_${Math.random().toString(36).substring(2, 11)}`,
    name: trimmedName,
    email: normalizedEmail,
    role: safeRole,
    avatar: makeAvatarDataUri(trimmedName),
    addresses: [],
    createdAt: new Date().toISOString(),
  };

  list.push(newUser);
  saveCachedUsers(list.map((entry) => stripPassword(entry)));
  return newUser;
}

export function fallbackGoogleLogin(params: {
  email: string;
  name?: string;
  googleId?: string;
}): User {
  const normalizedEmail = params.email.trim().toLowerCase();
  const list = loadCachedUsers();
  const existing = list.find((u) => u.email.trim().toLowerCase() === normalizedEmail);
  if (existing) {
    return stripPassword(existing);
  }

  const newUser: User = {
    id: `user_${Math.random().toString(36).substring(2, 11)}`,
    name: params.name || 'Google Customer',
    email: normalizedEmail,
    role: 'customer',
    avatar: makeAvatarDataUri(params.name || 'Google Customer'),
    addresses: [],
    createdAt: new Date().toISOString(),
  };

  list.push(newUser);
  saveCachedUsers(list.map((entry) => stripPassword(entry)));
  return newUser;
}

export function fallbackOtpVerify(phone: string, otp: string): User {
  if (!phone || !phone.trim()) {
    throw new Error('Phone number is required');
  }
  if (!otp || otp.trim() !== '123456') {
    throw new Error('Invalid OTP code. For testing, please use 123456.');
  }
  const cleanPhone = phone.replace(/\D/g, '');
  if (!cleanPhone) {
    throw new Error('Invalid phone number format');
  }

  const email = `user_${cleanPhone}@otp-login.com`;
  const list = loadCachedUsers();
  const existing = list.find((u) => u.email.trim().toLowerCase() === email);
  if (existing) {
    return stripPassword(existing);
  }

  const newUser: User = {
    id: `user_${Math.random().toString(36).substring(2, 11)}`,
    name: `User ${phone}`,
    email,
    phone,
    role: 'customer',
    avatar: makeAvatarDataUri(`User ${phone}`),
    addresses: [],
    createdAt: new Date().toISOString(),
  };

  list.push(newUser);
  saveCachedUsers(list.map((entry) => stripPassword(entry)));
  return newUser;
}
