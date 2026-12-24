/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Order } from '../../types';

export interface PaymentOrderDetails {
  id: string;
  amount: number;
  currency: string;
  gateway: 'stripe' | 'razorpay' | 'paypal';
  clientSecret?: string;
  mode?: 'live' | 'sandbox';
  publicKeyId?: string;
}

export interface PaymentVerificationDetails {
  orderId: string;
  paymentId: string;
  signature?: string;
  razorpayOrderId?: string;
  gatewayOrderId?: string;
  attempt?: number;
}

export interface PaymentVerificationResult {
  success: boolean;
  transactionId: string;
  reason?: string;
  code?: 'SIMULATED_FAILURE' | 'SIGNATURE_MISMATCH' | 'MISSING_PARAMETERS' | 'GATEWAY_ERROR';
}

export interface PaymentGateway {
  createPaymentOrder(order: Order): Promise<PaymentOrderDetails>;
  verifyPaymentSignature(details: PaymentVerificationDetails): Promise<PaymentVerificationResult>;
  refundPayment(transactionId: string, amount: number): Promise<{ success: boolean; refundId: string }>;
}

export class PaymentService {
  private static gateways: Record<string, PaymentGateway> = {};

  public static registerGateway(name: 'stripe' | 'razorpay' | 'paypal', gateway: PaymentGateway) {
    this.gateways[name] = gateway;
  }

  public static async createOrder(
    gatewayName: 'stripe' | 'razorpay' | 'paypal',
    order: Order
  ): Promise<PaymentOrderDetails> {
    const gateway = this.gateways[gatewayName];
    if (!gateway) {
      throw new Error(`Payment gateway ${gatewayName} is not registered`);
    }
    return await gateway.createPaymentOrder(order);
  }

  public static async verifyPayment(
    gatewayName: 'stripe' | 'razorpay' | 'paypal',
    details: PaymentVerificationDetails
  ): Promise<PaymentVerificationResult> {
    const gateway = this.gateways[gatewayName];
    if (!gateway) {
      throw new Error(`Payment gateway ${gatewayName} is not registered`);
    }
    return await gateway.verifyPaymentSignature(details);
  }

  public static async refund(
    gatewayName: 'stripe' | 'razorpay' | 'paypal',
    transactionId: string,
    amount: number
  ): Promise<{ success: boolean; refundId: string }> {
    const gateway = this.gateways[gatewayName];
    if (!gateway) {
      throw new Error(`Payment gateway ${gatewayName} is not registered`);
    }
    return await gateway.refundPayment(transactionId, amount);
  }
}
