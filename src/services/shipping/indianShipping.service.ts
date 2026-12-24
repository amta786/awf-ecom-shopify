/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ServiceabilityStatus =
  | 'DELIVERY_AVAILABLE'
  | 'DELIVERY_UNAVAILABLE'
  | 'COD_UNAVAILABLE'
  | 'TEMPORARY_DISRUPTION'
  | 'COURIER_UNAVAILABLE';

export interface WarehouseLocation {
  warehouseId: string;
  warehouseName: string;
  pickupPincode: string;
  city: string;
  state: string;
  address: string;
  isDefault?: boolean;
}

export interface ShippingCalculationInput {
  pickupPincode?: string;
  deliveryPincode: string;
  items: Array<{
    sku?: string;
    quantity: number;
    weightKg?: number;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    price: number;
  }>;
  orderSubtotal: number;
  paymentMethod: 'prepaid' | 'cod' | 'upi' | 'card' | 'netbanking';
  shipmentType: 'Standard' | 'Express' | 'Same-Day' | 'Next-Day' | 'Local' | 'Seller-Managed';
  volumetricDivisor?: number; // e.g. 5000
}

export interface DetailedShippingQuote {
  warehouseId: string;
  warehouseName: string;
  serviceabilityStatus: ServiceabilityStatus;
  statusMessage: string;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  baseRate: number;
  weightSurcharge: number;
  codCharges: number;
  fuelSurcharge: number;
  remoteAreaSurcharge: number;
  otherFees: number;
  discount: number;
  subtotalShippingBeforeTax: number;
  gstAmount: number;
  finalShippingCharge: number;
  isFreeShipping: boolean;
  estimatedDays: number;
  deliveryEstimate: string;
  courierPartner: string;
  serviceType: string;
}

const DEFAULT_WAREHOUSES: WarehouseLocation[] = [
  { warehouseId: 'wh_mumbai_01', warehouseName: 'Mumbai Central Hub', pickupPincode: '400001', city: 'Mumbai', state: 'Maharashtra', address: 'Bandra Kurla Complex, Mumbai', isDefault: true },
  { warehouseId: 'wh_delhi_01', warehouseName: 'Delhi North Fulfillment', pickupPincode: '110001', city: 'New Delhi', state: 'Delhi', address: 'Connaught Place, New Delhi' },
  { warehouseId: 'wh_bangalore_01', warehouseName: 'Bangalore Tech Park Hub', pickupPincode: '560001', city: 'Bangalore', state: 'Karnataka', address: 'MG Road, Bangalore' },
];

const INDIAN_PINCODE_REGIONS: Record<string, { city: string; district?: string; state: string; region: 'Metro' | 'Local' | 'Rest of India' | 'Special / NE'; days: number }> = {
  '11': { city: 'New Delhi', district: 'New Delhi', state: 'Delhi', region: 'Metro', days: 2 },
  '12': { city: 'Gurugram', district: 'Gurugram', state: 'Haryana', region: 'Metro', days: 2 },
  '13': { city: 'Ambala', district: 'Ambala', state: 'Haryana', region: 'Rest of India', days: 3 },
  '14': { city: 'Ludhiana', district: 'Ludhiana', state: 'Punjab', region: 'Rest of India', days: 3 },
  '15': { city: 'Bathinda', district: 'Bathinda', state: 'Punjab', region: 'Rest of India', days: 4 },
  '16': { city: 'Chandigarh', district: 'Chandigarh', state: 'Chandigarh', region: 'Metro', days: 2 },
  '17': { city: 'Shimla', district: 'Shimla', state: 'Himachal Pradesh', region: 'Special / NE', days: 4 },
  '18': { city: 'Jammu', district: 'Jammu', state: 'Jammu and Kashmir', region: 'Special / NE', days: 4 },
  '19': { city: 'Srinagar', district: 'Srinagar', state: 'Jammu and Kashmir', region: 'Special / NE', days: 5 },
  '20': { city: 'Noida', district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', region: 'Metro', days: 2 },
  '21': { city: 'Prayagraj', district: 'Prayagraj', state: 'Uttar Pradesh', region: 'Rest of India', days: 3 },
  '22': { city: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh', region: 'Rest of India', days: 3 },
  '23': { city: 'Varanasi', district: 'Varanasi', state: 'Uttar Pradesh', region: 'Rest of India', days: 3 },
  '24': { city: 'Bareilly', district: 'Bareilly', state: 'Uttar Pradesh', region: 'Rest of India', days: 4 },
  '25': { city: 'Meerut', district: 'Meerut', state: 'Uttar Pradesh', region: 'Rest of India', days: 3 },
  '26': { city: 'Nainital', district: 'Nainital', state: 'Uttarakhand', region: 'Rest of India', days: 4 },
  '27': { city: 'Gorakhpur', district: 'Gorakhpur', state: 'Uttar Pradesh', region: 'Rest of India', days: 4 },
  '28': { city: 'Agra', district: 'Agra', state: 'Uttar Pradesh', region: 'Rest of India', days: 3 },
  '30': { city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', region: 'Metro', days: 2 },
  '31': { city: 'Udaipur', district: 'Udaipur', state: 'Rajasthan', region: 'Rest of India', days: 3 },
  '32': { city: 'Kota', district: 'Kota', state: 'Rajasthan', region: 'Rest of India', days: 3 },
  '33': { city: 'Bikaner', district: 'Bikaner', state: 'Rajasthan', region: 'Rest of India', days: 4 },
  '34': { city: 'Jodhpur', district: 'Jodhpur', state: 'Rajasthan', region: 'Rest of India', days: 3 },
  '36': { city: 'Rajkot', district: 'Rajkot', state: 'Gujarat', region: 'Rest of India', days: 3 },
  '37': { city: 'Surat', district: 'Surat', state: 'Gujarat', region: 'Rest of India', days: 3 },
  '38': { city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', region: 'Metro', days: 2 },
  '39': { city: 'Vadodara', district: 'Vadodara', state: 'Gujarat', region: 'Rest of India', days: 3 },
  '40': { city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', region: 'Metro', days: 2 },
  '41': { city: 'Pune', district: 'Pune', state: 'Maharashtra', region: 'Metro', days: 2 },
  '42': { city: 'Nashik', district: 'Nashik', state: 'Maharashtra', region: 'Rest of India', days: 3 },
  '43': { city: 'Aurangabad', district: 'Aurangabad', state: 'Maharashtra', region: 'Rest of India', days: 3 },
  '44': { city: 'Nagpur', district: 'Nagpur', state: 'Maharashtra', region: 'Rest of India', days: 3 },
  '45': { city: 'Indore', district: 'Indore', state: 'Madhya Pradesh', region: 'Metro', days: 2 },
  '46': { city: 'Bhopal', district: 'Bhopal', state: 'Madhya Pradesh', region: 'Rest of India', days: 3 },
  '47': { city: 'Gwalior', district: 'Gwalior', state: 'Madhya Pradesh', region: 'Rest of India', days: 3 },
  '48': { city: 'Jabalpur', district: 'Jabalpur', state: 'Madhya Pradesh', region: 'Rest of India', days: 3 },
  '49': { city: 'Raipur', district: 'Raipur', state: 'Chhattisgarh', region: 'Rest of India', days: 3 },
  '50': { city: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', region: 'Metro', days: 2 },
  '51': { city: 'Kurnool', district: 'Kurnool', state: 'Andhra Pradesh', region: 'Rest of India', days: 3 },
  '52': { city: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', region: 'Rest of India', days: 3 },
  '53': { city: 'Visakhapatnam', district: 'Visakhapatnam', state: 'Andhra Pradesh', region: 'Metro', days: 2 },
  '56': { city: 'Bangalore', district: 'Bangalore Urban', state: 'Karnataka', region: 'Metro', days: 2 },
  '57': { city: 'Mangalore', district: 'Dakshina Kannada', state: 'Karnataka', region: 'Rest of India', days: 3 },
  '58': { city: 'Hubli', district: 'Dharwad', state: 'Karnataka', region: 'Rest of India', days: 3 },
  '59': { city: 'Belgaum', district: 'Belgaum', state: 'Karnataka', region: 'Rest of India', days: 3 },
  '60': { city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', region: 'Metro', days: 2 },
  '61': { city: 'Thanjavur', district: 'Thanjavur', state: 'Tamil Nadu', region: 'Rest of India', days: 3 },
  '62': { city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', region: 'Rest of India', days: 3 },
  '63': { city: 'Salem', district: 'Salem', state: 'Tamil Nadu', region: 'Rest of India', days: 3 },
  '64': { city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', region: 'Metro', days: 2 },
  '67': { city: 'Kozhikode', district: 'Kozhikode', state: 'Kerala', region: 'Rest of India', days: 3 },
  '68': { city: 'Kochi', district: 'Ernakulam', state: 'Kerala', region: 'Metro', days: 2 },
  '69': { city: 'Thiruvananthapuram', district: 'Thiruvananthapuram', state: 'Kerala', region: 'Rest of India', days: 3 },
  '70': { city: 'Kolkata', district: 'Kolkata', state: 'West Bengal', region: 'Metro', days: 2 },
  '71': { city: 'Howrah', district: 'Howrah', state: 'West Bengal', region: 'Rest of India', days: 3 },
  '72': { city: 'Kharagpur', district: 'Paschim Medinipur', state: 'West Bengal', region: 'Rest of India', days: 3 },
  '73': { city: 'Siliguri', district: 'Darjeeling', state: 'West Bengal', region: 'Rest of India', days: 3 },
  '75': { city: 'Bhubaneswar', district: 'Khordha', state: 'Odisha', region: 'Metro', days: 2 },
  '76': { city: 'Rourkela', district: 'Sundargarh', state: 'Odisha', region: 'Rest of India', days: 3 },
  '77': { city: 'Sambalpur', district: 'Sambalpur', state: 'Odisha', region: 'Rest of India', days: 4 },
  '78': { city: 'Guwahati', district: 'Kamrup Metro', state: 'Assam', region: 'Special / NE', days: 4 },
  '79': { city: 'Shillong', district: 'East Khasi Hills', state: 'Meghalaya', region: 'Special / NE', days: 5 },
  '80': { city: 'Patna', district: 'Patna', state: 'Bihar', region: 'Metro', days: 2 },
  '82': { city: 'Gaya', district: 'Gaya', state: 'Bihar', region: 'Rest of India', days: 3 },
  '83': { city: 'Ranchi', district: 'Ranchi', state: 'Jharkhand', region: 'Rest of India', days: 3 },
  '84': { city: 'Muzaffarpur', district: 'Muzaffarpur', state: 'Bihar', region: 'Rest of India', days: 4 },
  '85': { city: 'Purnia', district: 'Purnia', state: 'Bihar', region: 'Rest of India', days: 4 },
};

export class AdvancedIndianShippingEngine {
  public static getWarehouses(): WarehouseLocation[] {
    return DEFAULT_WAREHOUSES;
  }

  public static matchWarehouse(deliveryPincode: string, requestedWarehouseId?: string): WarehouseLocation {
    if (requestedWarehouseId) {
      const found = DEFAULT_WAREHOUSES.find(w => w.warehouseId === requestedWarehouseId);
      if (found) return found;
    }
    const prefix = deliveryPincode.slice(0, 2);
    if (prefix === '11' || prefix === '12' || prefix === '20') {
      return DEFAULT_WAREHOUSES.find(w => w.warehouseId === 'wh_delhi_01') || DEFAULT_WAREHOUSES[0];
    }
    if (prefix === '56' || prefix === '57' || prefix === '58') {
      return DEFAULT_WAREHOUSES.find(w => w.warehouseId === 'wh_bangalore_01') || DEFAULT_WAREHOUSES[0];
    }
    return DEFAULT_WAREHOUSES[0];
  }

  public static checkServiceability(deliveryPincode: string): { status: ServiceabilityStatus; message: string; city: string; state: string; region: string } {
    const pincode = (deliveryPincode || '').trim();
    if (!/^\d{6}$/.test(pincode)) {
      return {
        status: 'DELIVERY_UNAVAILABLE',
        message: 'Invalid 6-digit Indian PIN code format.',
        city: 'Unknown',
        state: 'Unknown',
        region: 'Unknown',
      };
    }

    const prefix = pincode.slice(0, 2);
    if (prefix === '99') {
      return {
        status: 'TEMPORARY_DISRUPTION',
        message: 'Temporary service disruption reported in this sector due to regional weather conditions.',
        city: 'Restricted Zone',
        state: 'Restricted',
        region: 'Special / NE',
      };
    }

    if (prefix === '79') {
      return {
        status: 'COD_UNAVAILABLE',
        message: 'Cash on Delivery is currently unavailable for this remote PIN code. Prepaid orders are fully serviceable.',
        city: 'North East Hub',
        state: 'Arunachal / Meghalaya',
        region: 'Special / NE',
      };
    }

    const info = INDIAN_PINCODE_REGIONS[prefix] || { city: 'Regional Delivery Hub', state: 'India', region: 'Rest of India' as const, days: 3 };

    return {
      status: 'DELIVERY_AVAILABLE',
      message: `Delivery fully available via Express & Surface couriers to ${info.city}, ${info.state}.`,
      city: info.city,
      state: info.state,
      region: info.region,
    };
  }

  public static calculateShipping(input: ShippingCalculationInput): DetailedShippingQuote {
    const deliveryPincode = (input.deliveryPincode || '').trim();
    const serviceability = this.checkServiceability(deliveryPincode);
    const warehouse = this.matchWarehouse(deliveryPincode, input.pickupPincode);

    const isCod = input.paymentMethod === 'cod';
    if (isCod && serviceability.status === 'COD_UNAVAILABLE') {
      throw new Error('Cash on Delivery is unavailable for this delivery PIN code. Please select a prepaid payment method.');
    }

    if (serviceability.status === 'DELIVERY_UNAVAILABLE' || serviceability.status === 'TEMPORARY_DISRUPTION') {
      throw new Error(serviceability.message);
    }

    const volumetricDivisor = Number(input.volumetricDivisor) || 5000;
    let totalActualWeightKg = 0;
    let totalVolumetricWeightKg = 0;

    for (const item of input.items) {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const w = Math.max(0.1, Number(item.weightKg) || 0.5) * qty;
      const l = Number(item.lengthCm) || 20;
      const wth = Number(item.widthCm) || 15;
      const h = Number(item.heightCm) || 10;
      const volW = ((l * wth * h) / volumetricDivisor) * qty;

      totalActualWeightKg += w;
      totalVolumetricWeightKg += volW;
    }

    const chargeableWeightKg = Math.max(totalActualWeightKg, totalVolumetricWeightKg);
    const isFreeShipping = input.orderSubtotal >= 999.0 && input.shipmentType !== 'Same-Day' && input.shipmentType !== 'Next-Day';

    let baseRate = 49.0;
    let perKgRate = 20.0;
    let estimatedDays = 3;
    let courierPartner = 'Shiprocket Surface (Delhivery / Xpressbees)';

    if (input.shipmentType === 'Express') {
      baseRate = 99.0;
      perKgRate = 35.0;
      estimatedDays = 2;
      courierPartner = 'Blue Dart Air Express';
    } else if (input.shipmentType === 'Same-Day') {
      baseRate = 199.0;
      perKgRate = 60.0;
      estimatedDays = 1;
      courierPartner = 'Local DarkStore Same-Day Fleet';
    } else if (input.shipmentType === 'Next-Day') {
      baseRate = 149.0;
      perKgRate = 45.0;
      estimatedDays = 1;
      courierPartner = 'DTDC Priority Air Next-Day';
    }

    const weightSurcharge = parseFloat((Math.max(0, chargeableWeightKg - 0.5) * perKgRate).toFixed(2));
    const codCharges = isCod ? 45.0 : 0.0;
    const fuelSurcharge = parseFloat(((baseRate + weightSurcharge) * 0.05).toFixed(2));
    const remoteAreaSurcharge = serviceability.region === 'Special / NE' ? 100.0 : 0.0;
    const otherFees = 0.0;
    const discount = isFreeShipping ? baseRate + weightSurcharge : 0.0;

    const subtotalShippingBeforeTax = Math.max(
      0,
      baseRate + weightSurcharge + codCharges + fuelSurcharge + remoteAreaSurcharge + otherFees - discount
    );

    const gstAmount = parseFloat((subtotalShippingBeforeTax * 0.18).toFixed(2));
    const finalShippingCharge = parseFloat((subtotalShippingBeforeTax + gstAmount).toFixed(2));

    return {
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.warehouseName,
      serviceabilityStatus: serviceability.status,
      statusMessage: serviceability.message,
      actualWeightKg: parseFloat(totalActualWeightKg.toFixed(2)),
      volumetricWeightKg: parseFloat(totalVolumetricWeightKg.toFixed(2)),
      chargeableWeightKg: parseFloat(chargeableWeightKg.toFixed(2)),
      baseRate,
      weightSurcharge,
      codCharges,
      fuelSurcharge,
      remoteAreaSurcharge,
      otherFees,
      discount,
      subtotalShippingBeforeTax,
      gstAmount,
      finalShippingCharge,
      isFreeShipping,
      estimatedDays,
      deliveryEstimate: `${estimatedDays}–${estimatedDays + 2} Business Days`,
      courierPartner,
      serviceType: input.shipmentType,
    };
  }
}

export class IndianShippingService extends AdvancedIndianShippingEngine {
  public static validatePincode(rawPincode: string) {
    const res = AdvancedIndianShippingEngine.checkServiceability(rawPincode);
    const isValid = /^\d{6}$/.test((rawPincode || '').trim());
    return {
      pincode: rawPincode,
      isValid,
      isServiceable: res.status === 'DELIVERY_AVAILABLE' || res.status === 'COD_UNAVAILABLE',
      city: res.city,
      district: res.city,
      state: res.state,
      region: res.region,
      prepaidAvailable: res.status !== 'DELIVERY_UNAVAILABLE' && res.status !== 'TEMPORARY_DISRUPTION',
      codAvailable: res.status === 'DELIVERY_AVAILABLE',
      reversePickupAvailable: res.status !== 'DELIVERY_UNAVAILABLE',
      estimatedDays: 3,
      deliveryEstimate: '2–4 Business Days',
      supportedCouriers: ['Shiprocket Surface', 'Delhivery Express', 'Blue Dart', 'DTDC'],
      message: res.message,
    };
  }

  public static calculateRates(input: {
    pincode: string;
    weightKg?: number;
    subtotal?: number;
    isCod?: boolean;
    currency?: string;
  }) {
    const res = AdvancedIndianShippingEngine.calculateShipping({
      deliveryPincode: input.pincode,
      items: [{ quantity: 1, weightKg: input.weightKg || 0.8, price: input.subtotal || 1000 }],
      orderSubtotal: input.subtotal || 1000,
      paymentMethod: input.isCod ? 'cod' : 'prepaid',
      shipmentType: 'Standard',
    });

    const serviceability = this.validatePincode(input.pincode);
    return {
      serviceability,
      rates: [
        {
          courierId: 'shiprocket_surface',
          courierName: res.courierPartner,
          serviceType: 'Surface',
          rate: res.finalShippingCharge,
          codCharges: res.codCharges,
          totalShippingCost: res.finalShippingCharge,
          estimatedDays: res.estimatedDays,
          deliveryEstimate: res.deliveryEstimate,
          isFreeEligible: res.isFreeShipping,
          currency: input.currency || 'INR',
        },
      ],
      freeShippingThreshold: 999.0,
      isFreeShippingQualified: res.isFreeShipping,
      selectedRate: {
        courierId: 'shiprocket_surface',
        courierName: res.courierPartner,
        serviceType: 'Surface',
        rate: res.finalShippingCharge,
        codCharges: res.codCharges,
        totalShippingCost: res.finalShippingCharge,
        estimatedDays: res.estimatedDays,
        deliveryEstimate: res.deliveryEstimate,
        isFreeEligible: res.isFreeShipping,
        currency: input.currency || 'INR',
      },
    };
  }
}
