/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function normalizeSellerId(id?: string | null): string {
  const raw = String(id || '').trim();
  if (!raw || raw === 'seller_1') {
    return 'user_seller';
  }
  return raw;
}
