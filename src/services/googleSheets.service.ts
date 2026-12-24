/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { parseJsonOrNull, parseJsonOrThrow } from '../utils/safeJson';

// Initialize Firebase App gracefully (prevent double-init)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');

let isSigningIn = false;
let cachedAccessToken: string | null = localStorage.getItem('google_sheets_token');

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  if (isSigningIn) {
    console.warn('Google Sign-In is already in progress.');
    return null;
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }

    cachedAccessToken = credential.accessToken;
    localStorage.setItem('google_sheets_token', cachedAccessToken);
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    const errorMsg = String(error?.message || error || '');
    const errorCode = String(error?.code || '');

    if (
      errorCode === 'auth/popup-closed-by-user' ||
      errorCode === 'auth/cancelled-popup-request' ||
      errorMsg.includes('popup-closed-by-user') ||
      errorMsg.includes('cancelled-popup-request')
    ) {
      console.warn('Google Sign-In popup was closed or cancelled by the user.');
      return null;
    }

    if (errorCode === 'auth/unauthorized-domain' || errorMsg.includes('unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Google Sign-In is not yet authorized for ${host}. Add "${host}" to Firebase Authentication > Settings > Authorized domains, or sign in with Email / Quick Login.`
      );
    }

    if (
      errorCode === 'auth/popup-blocked' ||
      errorMsg.toLowerCase().includes('popup-blocked') ||
      errorMsg.toLowerCase().includes('popup blocker') ||
      errorMsg.toLowerCase().includes('popup has been closed') ||
      errorMsg.includes('INTERNAL ASSERTION FAILED') ||
      errorMsg.includes('Pending promise was never set')
    ) {
      console.warn('Google Sign-In popup blocked or assertion failed in iframe context:', errorMsg);
      throw new Error(
        "Google Sign-In popup was blocked by your browser or frame restrictions. To complete Google Sign-In, please click 'Open in New Tab' at the top right of this preview panel to open the app in a full browser tab, or allow popups in your browser settings."
      );
    }

    console.warn('Google Sign-In error:', errorMsg);
    throw new Error(errorMsg || 'Google Sign-In failed');
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken || localStorage.getItem('google_sheets_token');
};

export const logoutGoogle = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  localStorage.removeItem('google_sheets_token');
  localStorage.removeItem('awf_store_sheet_id');
};

/**
 * Helper to handle unauthorized/expired tokens gracefully by clearing them.
 */
const handleApiStatus = (res: Response) => {
  if (res.status === 401) {
    cachedAccessToken = null;
    localStorage.removeItem('google_sheets_token');
    localStorage.removeItem('awf_store_sheet_id');
    throw new Error('Google connection expired or unauthorized. Please disconnect and reconnect to Google Sheets.');
  }
};

/**
 * Create or append order details to Google Spreadsheet
 */
export const saveOrderToSheet = async (order: any): Promise<string | null> => {
  const token = await getAccessToken();
  if (!token) {
    console.warn('Google Access Token is not available. Skipping Google Sheets export.');
    return null;
  }

  try {
    // 1. Find or Create Spreadsheet
    let spreadsheetId = localStorage.getItem('awf_store_sheet_id');
    
    if (!spreadsheetId) {
      // Search Drive for an existing "AWF Store Orders" spreadsheet
      const searchUrl = `https://www.googleapis.com/drive/v3/files?q=name='AWF Store Orders' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
      const searchRes = await fetch(searchUrl, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      handleApiStatus(searchRes);
      
      if (searchRes.ok) {
        const searchData = await parseJsonOrNull<any>(searchRes);
        if (searchData?.files && searchData.files.length > 0) {
          spreadsheetId = searchData.files[0].id;
          localStorage.setItem('awf_store_sheet_id', spreadsheetId!);
        }
      } else {
        const errText = await searchRes.text();
        console.warn(`Drive search failed: ${searchRes.status} ${errText}`);
      }
    }

    // 2. If it still doesn't exist, create a new spreadsheet
    if (!spreadsheetId) {
      console.log('Creating new Google Spreadsheet: AWF Store Orders');
      const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          properties: {
            title: 'AWF Store Orders'
          },
          sheets: [
            {
              properties: {
                title: 'Orders'
              }
            }
          ]
        })
      });

      handleApiStatus(createRes);

      if (!createRes.ok) {
        const errText = await createRes.text();
        throw new Error(`Failed to create new spreadsheet: ${createRes.status} ${errText}`);
      }

      const createData = await parseJsonOrThrow<any>(createRes, 'Failed to parse spreadsheet creation response');
      spreadsheetId = createData.spreadsheetId;
      localStorage.setItem('awf_store_sheet_id', spreadsheetId!);

      // Initialize headers
      const headers = [
        'Order ID',
        'Date',
        'Customer Name',
        'Customer Email',
        'Total Amount',
        'Payment Method',
        'Payment Status',
        'Order Status',
        'Carrier',
        'Tracking Number',
        'Items (Name x Qty)'
      ];

      const headerRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Orders!A1:K1?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          values: [headers]
        })
      });

      handleApiStatus(headerRes);
    }

    // 3. Format order row
    const itemsStr = order.items
      .map((item: any) => `${item.name} (${item.quantity})`)
      .join(', ');

    const dateStr = order.createdAt ? new Date(order.createdAt).toLocaleString() : new Date().toLocaleString();

    const rowValue = [
      order.orderId || order.id,
      dateStr,
      order.address?.name || order.shippingAddress?.name || 'Guest User',
      order.guestEmail || order.shippingAddress?.email || 'guest@gmail.com',
      order.total || order.totalAmount,
      order.paymentMethod || 'Credit Card',
      order.paymentStatus || 'paid',
      order.orderStatus || 'processing',
      order.trackingCarrier || 'Pending',
      order.trackingNumber || 'Pending',
      itemsStr
    ];

    // Append to sheet
    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Orders!A:K:append?valueInputOption=USER_ENTERED`;
    const appendRes = await fetch(appendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values: [rowValue]
      })
    });

    handleApiStatus(appendRes);

    if (!appendRes.ok) {
      const errText = await appendRes.text();
      throw new Error(`Failed to append row to Google Sheet: ${errText}`);
    }

    console.log('Successfully saved order to Google Sheets!', spreadsheetId);
    // Sync product sales & inventory, and users in background
    syncProductsToSheet(token, spreadsheetId).catch(err => console.warn('Product sheet sync failed:', err));
    syncUsersToSheet(token, spreadsheetId).catch(err => console.warn('User sheet sync failed:', err));
    return spreadsheetId;
  } catch (err) {
    console.warn('Error saving order to Google Sheets:', err);
    throw err;
  }
};

/**
 * Update order details in Google Spreadsheet
 */
export const updateOrderInSheet = async (order: any): Promise<boolean> => {
  const token = await getAccessToken();
  if (!token) {
    console.warn('Google Access Token is not available. Skipping Google Sheets update.');
    return false;
  }

  try {
    const spreadsheetId = localStorage.getItem('awf_store_sheet_id');
    if (!spreadsheetId) {
      console.warn('No spreadsheet ID found in localStorage.');
      return false;
    }

    // 1. Fetch current values of sheet
    const range = 'Orders!A:K';
    const getRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    handleApiStatus(getRes);

    if (!getRes.ok) {
      throw new Error('Failed to fetch spreadsheet rows');
    }

    const getData = await parseJsonOrThrow<any>(getRes, 'Failed to fetch spreadsheet rows');
    const rows: any[][] = getData.values || [];
    if (rows.length === 0) {
      return false;
    }

    // 2. Find row matching Order ID
    const targetId = order.orderId || order.id;
    let rowIndex = -1;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === targetId) {
        rowIndex = i;
        break;
      }
    }

    if (rowIndex === -1) {
      console.warn(`Order ID ${targetId} not found in Google Sheets.`);
      return false;
    }

    // 3. Format item names & description string
    const itemsStr = order.items
      ? order.items.map((item: any) => `${item.name} (${item.quantity})`).join(', ')
      : rows[rowIndex][10] || '';

    const dateStr = order.createdAt ? new Date(order.createdAt).toLocaleString() : rows[rowIndex][1];

    // Build the updated row matching the exact headers format
    const updatedRow = [
      targetId,
      dateStr,
      order.address?.name || order.shippingAddress?.name || rows[rowIndex][2] || 'Guest User',
      order.guestEmail || order.shippingAddress?.email || rows[rowIndex][3] || 'guest@gmail.com',
      order.total || order.totalAmount || rows[rowIndex][4],
      order.paymentMethod || rows[rowIndex][5] || 'Credit Card',
      order.paymentStatus || rows[rowIndex][6] || 'paid',
      order.orderStatus || rows[rowIndex][7] || 'processing',
      order.trackingCarrier || rows[rowIndex][8] || 'Pending',
      order.trackingNumber || rows[rowIndex][9] || 'Pending',
      itemsStr
    ];

    // 4. Update the exact row in Google Sheet
    // rowIndex is 0-indexed, so Google Sheets row number is rowIndex + 1
    const rowNumber = rowIndex + 1;
    const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Orders!A${rowNumber}:K${rowNumber}?valueInputOption=USER_ENTERED`;
    const updateRes = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values: [updatedRow]
      })
    });

    handleApiStatus(updateRes);

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(`Failed to update row in Google Sheet: ${errText}`);
    }

    console.log(`Successfully updated Order ${targetId} in Google Sheets row ${rowNumber}!`);
    // Sync product sales & inventory, and users in background
    syncProductsToSheet(token, spreadsheetId).catch(err => console.warn('Product sheet sync skipped or failed:', err?.message || err));
    syncUsersToSheet(token, spreadsheetId).catch(err => console.warn('User sheet sync skipped or failed:', err?.message || err));
    return true;
  } catch (err: any) {
    console.warn('Notice updating order in Google Sheets:', err?.message || err);
    return false;
  }
};

/**
 * Synchronize all products, stock counts, and sales metrics to a "Products" sheet tab
 */
export const syncProductsToSheet = async (token: string, spreadsheetId: string): Promise<boolean> => {
  try {
    // 1. Fetch products and orders from local server database
    const productsRes = await fetch('/api/products?limit=500');
    const ordersRes = await fetch('/api/orders?limit=1000');
    if (!productsRes.ok || !ordersRes.ok) {
      throw new Error('Failed to fetch data from database for product sheet synchronization');
    }

    const productsData = await parseJsonOrThrow<any>(productsRes, 'Failed to fetch products from database');
    const ordersData = await parseJsonOrThrow<any>(ordersRes, 'Failed to fetch orders from database');
    
    const products = productsData.items || [];
    const orders = ordersData.items || [];
    const paidOrders = orders.filter((o: any) => o.paymentStatus === 'paid');

    // Calculate sales counts and total revenue per product
    const statsMap = new Map<string, { sales: number; revenue: number }>();
    paidOrders.forEach((o: any) => {
      if (o.items && Array.isArray(o.items)) {
        o.items.forEach((item: any) => {
          const existing = statsMap.get(item.productId) || { sales: 0, revenue: 0 };
          existing.sales += Number(item.quantity || 0);
          existing.revenue += Number(item.price || 0) * Number(item.quantity || 0);
          statsMap.set(item.productId, existing);
        });
      }
    });

    // 2. Query spreadsheet metadata to check if the "Products" sheet tab already exists
    const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    handleApiStatus(metaRes);
    
    if (!metaRes.ok) {
      throw new Error('Failed to fetch spreadsheet metadata');
    }
    const metaData = await parseJsonOrThrow<any>(metaRes, 'Failed to fetch spreadsheet metadata');
    const hasProductsSheet = metaData.sheets?.some((s: any) => s.properties?.title === 'Products');

    // 3. If "Products" sheet tab does not exist, append/create it dynamically
    if (!hasProductsSheet) {
      const addSheetRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: 'Products'
                }
              }
            }
          ]
        })
      });
      
      handleApiStatus(addSheetRes);
      
      if (!addSheetRes.ok) {
        throw new Error('Failed to create Products sheet tab inside spreadsheet');
      }
    }

    // 4. Format header row and product detail rows
    const headers = [
      'Product ID',
      'Product Name',
      'Price',
      'Category',
      'Brand',
      'SKU',
      'Current Stock',
      'Total Units Sold',
      'Total Revenue'
    ];

    const values = [
      headers,
      ...products.map((prod: any) => {
        const stats = statsMap.get(prod.id) || { sales: 0, revenue: 0 };
        return [
          prod.id,
          prod.name,
          prod.price,
          prod.category,
          prod.brand,
          prod.sku,
          prod.stock,
          stats.sales,
          parseFloat(stats.revenue.toFixed(2))
        ];
      })
    ];

    // 5. Overwrite/Put values into the Products sheet
    const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Products!A1:I${values.length}?valueInputOption=USER_ENTERED`;
    const updateRes = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values
      })
    });

    handleApiStatus(updateRes);

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(`Failed to write product data to sheet: ${errText}`);
    }

    console.log('Successfully synchronized all products, stock counts, and sales metrics to Google Sheets!');
    return true;
  } catch (err: any) {
    console.warn('Sync products notice:', err?.message || err);
    return false;
  }
};

/**
 * Synchronize all registered user profiles to a "Users" sheet tab
 */
export const syncUsersToSheet = async (token: string, spreadsheetId: string): Promise<boolean> => {
  try {
    // 1. Fetch users from local server database
    const usersRes = await fetch('/api/users');
    if (!usersRes.ok) {
      throw new Error('Failed to fetch user data for sheet synchronization');
    }

    const usersData = await parseJsonOrThrow<any>(usersRes, 'Failed to fetch user data for sheet synchronization');
    const users = usersData.items || [];

    // 2. Query spreadsheet metadata to check if the "Users" sheet tab already exists
    const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    handleApiStatus(metaRes);
    
    if (!metaRes.ok) {
      throw new Error('Failed to fetch spreadsheet metadata');
    }
    const metaData = await parseJsonOrThrow<any>(metaRes, 'Failed to fetch spreadsheet metadata');
    const hasUsersSheet = metaData.sheets?.some((s: any) => s.properties?.title === 'Users');

    // 3. If "Users" sheet tab does not exist, append/create it dynamically
    if (!hasUsersSheet) {
      const addSheetRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: 'Users'
                }
              }
            }
          ]
        })
      });
      
      handleApiStatus(addSheetRes);
      
      if (!addSheetRes.ok) {
        throw new Error('Failed to create Users sheet tab inside spreadsheet');
      }
    }

    // 4. Format header row and user detail rows
    const headers = [
      'User ID',
      'Name',
      'Email',
      'Phone',
      'Role',
      'Created At',
      'Addresses Count'
    ];

    const values = [
      headers,
      ...users.map((u: any) => {
        return [
          u.id,
          u.name || 'Anonymous User',
          u.email || '',
          u.phone || 'N/A',
          u.role || 'customer',
          u.createdAt ? new Date(u.createdAt).toLocaleString() : 'N/A',
          u.addresses ? u.addresses.length : 0
        ];
      })
    ];

    // 5. Overwrite/Put values into the Users sheet
    const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Users!A1:G${values.length}?valueInputOption=USER_ENTERED`;
    const updateRes = await fetch(updateUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        values
      })
    });

    handleApiStatus(updateRes);

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(`Failed to write user data to sheet: ${errText}`);
    }

    console.log('Successfully synchronized all users to Google Sheets!');
    return true;
  } catch (err: any) {
    console.warn('Sync users notice:', err?.message || err);
    return false;
  }
};

