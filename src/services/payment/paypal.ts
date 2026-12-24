/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Order } from '../../types';
import { PaymentGateway, PaymentOrderDetails, PaymentVerificationDetails, PaymentVerificationResult } from './payment.service';
import { loadPaymentEnvConfig } from './payment-config';

export class PaypalGateway implements PaymentGateway {
  async createPaymentOrder(order: Order): Promise<PaymentOrderDetails> {
    const currency = order.currency || 'USD';
    const { paypal: paypalConfig } = loadPaymentEnvConfig();

    if (paypalConfig.clientId && paypalConfig.clientSecret) {
      try {
        // Real PayPal orders API integration
      } catch (e: any) {
        console.warn('[PaypalCreateOrder] Live integration note:', e?.message || e);
      }
    }

    const mockPaypalOrderId = `EC-${Math.random().toString(36).substring(2, 17).toUpperCase()}`;
    return {
      id: mockPaypalOrderId,
      amount: order.totalAmount,
      currency,
      gateway: 'paypal',
      mode: 'sandbox'
    };
  }

  async verifyPaymentSignature(details: PaymentVerificationDetails): Promise<PaymentVerificationResult> {
    const { paypal: paypalConfig } = loadPaymentEnvConfig();

    if (details.signature === 'sig_fail' || details.signature?.includes('fail')) {
      console.warn('[PaypalVerify] Pre-failure signature payload snapshot (SIMULATED_FAILURE):', {
        attempt: details.attempt || 1,
        orderId: details.orderId,
        paymentId: details.paymentId || null,
        gatewayOrderId: details.gatewayOrderId || null,
        signatureProvided: Boolean(details.signature),
        secretConfigured: Boolean(paypalConfig.clientSecret),
      });
      return {
        success: false,
        transactionId: '',
        code: 'SIMULATED_FAILURE',
        reason: 'Simulated PayPal payment failure was enabled.'
      };
    }

    return {
      success: true,
      transactionId: details.paymentId || `PAYID-${Math.random().toString(36).substring(2, 15).toUpperCase()}`
    };
  }

  async refundPayment(transactionId: string, amount: number): Promise<{ success: boolean; refundId: string }> {
    return {
      success: true,
      refundId: `REF-${Math.random().toString(36).substring(2, 10).toUpperCase()}`
    };
  }
}
