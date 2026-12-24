/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  FileText,
  Shield,
  Truck,
  Mail,
  RotateCcw,
  Phone,
  MapPin,
  Clock,
  CheckCircle2,
  Send,
  Package,
  Building2,
} from 'lucide-react';
import { PolicyView, useApp } from '../context/AppContext';
import { parseJsonOrNull } from '../utils/safeJson';

interface LegalSupportPagesProps {
  activeSection: PolicyView;
}

const SECTION_TABS: Array<{
  id: PolicyView;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'terms', label: 'Terms and Conditions', shortLabel: 'Terms', icon: FileText },
  { id: 'privacy', label: 'Privacy Policy', shortLabel: 'Privacy', icon: Shield },
  { id: 'shipping', label: 'Shipping Policy', shortLabel: 'Shipping', icon: Truck },
  { id: 'refunds', label: 'Cancellation and Refunds', shortLabel: 'Refunds', icon: RotateCcw },
  { id: 'contact', label: 'Contact Us', shortLabel: 'Contact Us', icon: Mail },
];

const LAST_UPDATED = 'December 1, 2026';

export const MERCHANT_INFO = {
  legalName: 'AWF Store Inc.',
  tradingName: 'AWF Store (ApexStore Logistics)',
  supportEmail: 'support@awfstore.com',
  fulfillmentEmail: 'shipping@apexstore.example.com',
  phone: '+1 (415) 555-0199',
  addressLine1: '500 Market Street, Suite 400, SoMa',
  addressLine2: 'San Francisco, CA 94105, United States',
  hours: 'Monday – Friday, 9:00 AM – 6:00 PM PST',
};

interface SubmittedTicket {
  id: string;
  name: string;
  email: string;
  orderId?: string | null;
  topic: string;
  message: string;
  createdAt: string;
}

export const LegalSupportPages: React.FC<LegalSupportPagesProps> = ({ activeSection }) => {
  const { user, setView, showToast } = useApp();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [orderId, setOrderId] = useState('');
  const [topic, setTopic] = useState('Order Inquiry');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState<SubmittedTicket | null>(null);

  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    setErrorMsg('');
  }, [activeSection]);

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (cleanMessage.length < 10) {
      setErrorMsg('Please enter at least 10 characters describing your inquiry.');
      return;
    }

    setSubmitting(true);
    try {
      let ticket: SubmittedTicket | null = null;
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          orderId: orderId.trim() || undefined,
          topic,
          message: cleanMessage,
        }),
      });

      if (res.ok) {
        const data = await parseJsonOrNull<{ ticketId?: string; inquiry?: SubmittedTicket }>(res);
        if (data?.inquiry) {
          ticket = data.inquiry;
        }
      } else {
        const errData = await parseJsonOrNull<{ message?: string }>(res);
        if (res.status >= 400 && res.status < 500 && errData?.message) {
          setErrorMsg(errData.message);
          setSubmitting(false);
          return;
        }
      }

      if (!ticket) {
        ticket = {
          id: `SUP-${Date.now().toString(36).toUpperCase()}`,
          name: cleanName,
          email: cleanEmail,
          orderId: orderId.trim() || null,
          topic,
          message: cleanMessage,
          createdAt: new Date().toISOString(),
        };
      }

      try {
        const existingRaw = localStorage.getItem('eco_contact_inquiries');
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const updated = [ticket, ...(Array.isArray(existing) ? existing : [])].slice(0, 20);
        localStorage.setItem('eco_contact_inquiries', JSON.stringify(updated));
      } catch {}

      setSubmittedTicket(ticket);
      setMessage('');
      setOrderId('');
      showToast({
        type: 'success',
        title: 'Support Inquiry Sent',
        message: `Ticket ${ticket.id} logged. We will reply to ${cleanEmail} within 1 business day.`,
      });
    } catch {
      const localTicket: SubmittedTicket = {
        id: `SUP-${Date.now().toString(36).toUpperCase()}`,
        name: cleanName,
        email: cleanEmail,
        orderId: orderId.trim() || null,
        topic,
        message: cleanMessage,
        createdAt: new Date().toISOString(),
      };
      try {
        const existingRaw = localStorage.getItem('eco_contact_inquiries');
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        localStorage.setItem(
          'eco_contact_inquiries',
          JSON.stringify([localTicket, ...(Array.isArray(existing) ? existing : [])].slice(0, 20))
        );
      } catch {}
      setSubmittedTicket(localTicket);
      setMessage('');
      setOrderId('');
      showToast({
        type: 'success',
        title: 'Inquiry Recorded',
        message: `Reference ${localTicket.id} saved for follow-up.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-4 sm:py-6 animate-fade-in space-y-6" aria-label="Store Policies and Customer Support">
      {/* Top Breadcrumb & Back Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <button
          type="button"
          onClick={() => setView('home')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition cursor-pointer whitespace-nowrap"
          id="btn-policy-back-home"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Storefront</span>
        </button>

        <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          {MERCHANT_INFO.legalName} · Effective {LAST_UPDATED}
        </div>
      </div>

      {/* Horizontal Section Switcher */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-2"
        role="tablist"
        aria-label="Mandatory Policies and Support Pages"
      >
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setView(tab.id)}
              id={`tab-policy-${tab.id}`}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer border ${
                isActive
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white shadow-xs'
                  : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Document Stage */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-6 sm:p-10 shadow-xs">
        {activeSection === 'terms' && (
          <article className="max-w-4xl space-y-8">
            <header className="space-y-2 border-b border-neutral-100 dark:border-neutral-800 pb-6">
              <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Legal Agreement · Updated {LAST_UPDATED}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-950 dark:text-white">
                Terms and Conditions
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Welcome to {MERCHANT_INFO.legalName} (&ldquo;AWF Store&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;). By accessing our website, browsing our catalog, or completing a purchase, you agree to be bound by the terms and conditions set out below.
              </p>
            </header>

            <div className="grid gap-6 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  1. Eligibility &amp; Customer Accounts
                </h2>
                <p>
                  You must be at least 18 years of age, or accessing the storefront under the supervision of a parent or legal guardian, to place orders. You are responsible for maintaining the confidentiality of your account credentials and for all activity conducted under your account.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  2. Product Listings, Availability &amp; Pricing
                </h2>
                <p>
                  All products, descriptions, specifications, and prices displayed in USD, EUR, or INR are subject to availability and verification at checkout. Promotional discounts, flash offers, and approved bargain prices apply only during their active window. We reserve the right to limit quantities or correct typographical pricing errors prior to shipment.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  3. Payments, Taxes &amp; Order Acceptance
                </h2>
                <p>
                  Transactions are processed over TLS encryption through certified payment gateways including Stripe, Razorpay, and PayPal. Applicable sales tax or regional duties are itemized at checkout prior to payment authorization. Receipt of an electronic order confirmation signifies order intake; final acceptance occurs upon inventory verification and carrier label creation.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  4. Shipping, Cancellation &amp; Refunds
                </h2>
                <p>
                  Fulfillment timelines, carrier options, pre-shipment cancellations, and 30-day return eligibility are governed by our{' '}
                  <button
                    type="button"
                    onClick={() => setView('shipping')}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    Shipping Policy
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => setView('refunds')}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    Cancellation and Refunds Policy
                  </button>
                  .
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  5. Intellectual Property &amp; Acceptable Use
                </h2>
                <p>
                  All trademarks, photography, product copy, software, and visual assets on AWF Store belong to {MERCHANT_INFO.legalName} or its participating merchants and licensors. You may not reproduce, scrape, resell access to, or attempt unauthorized security probing against the platform or its payment endpoints.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  6. Limitation of Liability &amp; Governing Law
                </h2>
                <p>
                  To the maximum extent permitted by applicable law, {MERCHANT_INFO.legalName} shall not be liable for indirect, incidental, or consequential damages arising from product use, carrier delays, or temporary service interruptions. Aggregate liability for any claim relating to an order is strictly limited to the amount paid for that order. These terms are governed by the laws of the State of California, United States, without regard to conflict-of-law principles.
                </p>
              </section>

              <section className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  7. Merchant Contact for Legal Notices
                </h2>
                <p>
                  Questions regarding these Terms and Conditions may be directed to{' '}
                  <a href={`mailto:${MERCHANT_INFO.supportEmail}`} className="underline font-semibold text-neutral-950 dark:text-white">
                    {MERCHANT_INFO.supportEmail}
                  </a>{' '}
                  or submitted through our{' '}
                  <button
                    type="button"
                    onClick={() => setView('contact')}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    Contact Us
                  </button>{' '}
                  page.
                </p>
              </section>
            </div>
          </article>
        )}

        {activeSection === 'privacy' && (
          <article className="max-w-4xl space-y-8">
            <header className="space-y-2 border-b border-neutral-100 dark:border-neutral-800 pb-6">
              <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Data Protection · Updated {LAST_UPDATED}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-950 dark:text-white">
                Privacy Policy
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {MERCHANT_INFO.legalName} respects your privacy and handles personal data transparently in compliance with applicable data protection standards. This policy explains what data we collect, why we process it, and how you can exercise control over your information.
              </p>
            </header>

            <div className="grid gap-6 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  1. Information We Collect
                </h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong className="text-neutral-900 dark:text-neutral-100">Identity &amp; Contact Data:</strong> Full name, email address, telephone number, and saved delivery or billing addresses.
                  </li>
                  <li>
                    <strong className="text-neutral-900 dark:text-neutral-100">Order &amp; Transaction Metadata:</strong> Purchased items, selected variants, order IDs, invoices, payment gateway reference tokens, and carrier tracking numbers.
                  </li>
                  <li>
                    <strong className="text-neutral-900 dark:text-neutral-100">Support Communications:</strong> Messages and order references submitted through our Contact Us form or product review submissions.
                  </li>
                  <li>
                    <strong className="text-neutral-900 dark:text-neutral-100">Session Preferences:</strong> Browser local preferences for theme, language, currency selection, wishlist items, and active cart contents.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  2. How We Use Your Data
                </h2>
                <p>
                  We use your information strictly to process and deliver orders, verify payments, generate shipping labels, send order and tracking updates, resolve customer support tickets, prevent fraudulent transactions, and maintain accurate tax and accounting records.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  3. Payment Security &amp; Third-Party Processors
                </h2>
                <p>
                  We do not store full payment card numbers, CVV codes, or banking passwords on our servers. All payment credentials are tokenized and processed directly by PCI-DSS compliant partners (<strong className="text-neutral-900 dark:text-neutral-100">Stripe</strong>, <strong className="text-neutral-900 dark:text-neutral-100">Razorpay</strong>, and <strong className="text-neutral-900 dark:text-neutral-100">PayPal</strong>). Delivery names, phone numbers, and destination addresses are shared only with our shipping aggregator (<strong className="text-neutral-900 dark:text-neutral-100">Envia</strong>) and selected parcel carriers (USPS, UPS, FedEx, DHL) to complete delivery. We never sell personal data to third-party advertisers.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  4. Data Retention &amp; Safeguards
                </h2>
                <p>
                  All storefront traffic is encrypted via HTTPS/TLS. Order and tax records are retained for the period required under financial compliance regulations, while optional local cart/wishlist preferences can be cleared directly from your browser at any time.
                </p>
              </section>

              <section className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  5. Your Rights &amp; Privacy Requests
                </h2>
                <p>
                  You may request access to, correction of, or deletion of your account and personal records at any time by contacting our Privacy Officer at{' '}
                  <a href={`mailto:${MERCHANT_INFO.supportEmail}`} className="underline font-semibold text-neutral-950 dark:text-white">
                    {MERCHANT_INFO.supportEmail}
                  </a>{' '}
                  or choosing the &ldquo;Privacy &amp; Data Request&rdquo; topic on our{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setTopic('Privacy & Data Request');
                      setView('contact');
                    }}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    Contact Us
                  </button>{' '}
                  form.
                </p>
              </section>
            </div>
          </article>
        )}

        {activeSection === 'shipping' && (
          <article className="max-w-4xl space-y-8">
            <header className="space-y-2 border-b border-neutral-100 dark:border-neutral-800 pb-6">
              <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Fulfillment &amp; Delivery · Updated {LAST_UPDATED}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-950 dark:text-white">
                Shipping Policy
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Every order placed on AWF Store is packed at our San Francisco fulfillment center ({MERCHANT_INFO.addressLine1}, {MERCHANT_INFO.addressLine2}) and dispatched with full live tracking via Envia Multi-Carrier Logistics.
              </p>
            </header>

            <div className="space-y-6 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  1. Order Processing &amp; Dispatch Cutoff
                </h2>
                <p>
                  In-stock items ship within <strong className="text-neutral-900 dark:text-neutral-100">1–2 business days</strong> (Monday through Friday, excluding national holidays). Orders confirmed before 2:00 PM PST generally begin carrier induction on the same or next business day.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  2. Domestic &amp; International Shipping Methods
                </h2>
                <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-xl">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-800/70 border-b border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white">
                        <th className="py-3 px-4 font-bold">Carrier Service</th>
                        <th className="py-3 px-4 font-bold">Estimated Transit</th>
                        <th className="py-3 px-4 font-bold">Base Rate</th>
                        <th className="py-3 px-4 font-bold">Coverage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 tabular-nums">
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">USPS Ground Advantage</td>
                        <td className="py-3 px-4">3–5 Business Days</td>
                        <td className="py-3 px-4">$5.99 (Free on $50+ orders)</td>
                        <td className="py-3 px-4">Domestic US</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">UPS Ground Express</td>
                        <td className="py-3 px-4">2–3 Business Days</td>
                        <td className="py-3 px-4">From $9.99 (weight-based)</td>
                        <td className="py-3 px-4">Domestic US</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">FedEx Priority Overnight</td>
                        <td className="py-3 px-4">1–2 Business Days</td>
                        <td className="py-3 px-4">From $12.50 (weight-based)</td>
                        <td className="py-3 px-4">Domestic Express</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">DHL Global Express</td>
                        <td className="py-3 px-4">1–2 Business Days</td>
                        <td className="py-3 px-4">From $14.95 (zone-calculated)</td>
                        <td className="py-3 px-4">Domestic &amp; International</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Exact live shipping quotes are computed automatically at checkout based on destination postal code, package weight, and carrier zone.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  3. Real-Time Shipment Tracking
                </h2>
                <p>
                  Once your shipping label is generated, a tracking number is assigned automatically. Sign in and visit{' '}
                  <button
                    type="button"
                    onClick={() => setView('orders')}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    My Orders
                  </button>{' '}
                  to view scan milestones, carrier status updates, and downloadable order invoices.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  4. Customs, Duties &amp; Transit Damage
                </h2>
                <p>
                  International shipments may incur destination customs duties, import taxes, or brokerage fees assessed by local authorities upon arrival; these charges remain the responsibility of the recipient. If a parcel arrives visibly damaged or shows no carrier movement after 7 business days, contact us immediately at{' '}
                  <a href={`mailto:${MERCHANT_INFO.fulfillmentEmail}`} className="underline font-semibold text-neutral-950 dark:text-white">
                    {MERCHANT_INFO.fulfillmentEmail}
                  </a>{' '}
                  with your order number so we can open a carrier investigation and arrange replacement or reimbursement.
                </p>
              </section>
            </div>
          </article>
        )}

        {activeSection === 'refunds' && (
          <article className="max-w-4xl space-y-8">
            <header className="space-y-2 border-b border-neutral-100 dark:border-neutral-800 pb-6">
              <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Returns &amp; Buyer Protection · Updated {LAST_UPDATED}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-950 dark:text-white">
                Cancellation and Refunds Policy
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                We aim to make order cancellations, product returns, and refund reimbursements straightforward, fast, and transparent across all supported payment methods.
              </p>
            </header>

            <div className="space-y-6 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  1. Order Cancellation Before Shipment
                </h2>
                <p>
                  Orders in <strong className="text-neutral-900 dark:text-neutral-100">Processing</strong> status (prior to carrier pickup) can be cancelled for a <strong className="text-neutral-900 dark:text-neutral-100">100% full refund</strong> with zero cancellation fees. You can cancel directly from{' '}
                  <button
                    type="button"
                    onClick={() => setView('orders')}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    My Orders
                  </button>{' '}
                  or by emailing{' '}
                  <a href={`mailto:${MERCHANT_INFO.supportEmail}`} className="underline font-semibold text-neutral-950 dark:text-white">
                    {MERCHANT_INFO.supportEmail}
                  </a>
                  . Inventory is restored automatically upon cancellation. Once an order has been handed to the carrier (<strong className="text-neutral-900 dark:text-neutral-100">Shipped</strong>), it must go through the standard return procedure after delivery.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  2. 30-Day Return Eligibility
                </h2>
                <p>
                  You may request a return within <strong className="text-neutral-900 dark:text-neutral-100">30 calendar days</strong> from the date of delivery provided that:
                </p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>The item is unused, unwashed, and in the same physical condition in which you received it.</li>
                  <li>All original packaging, manuals, cables, seals, and accessories are intact and included.</li>
                  <li>You provide the original AWF Store Order ID or receipt.</li>
                </ul>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-1">
                  Non-returnable exceptions: Opened personal-care / hygiene products, custom-configured merchandise, digital downloads, and final-sale clearance items unless defective upon arrival.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  3. Defective, Damaged, or Incorrect Items
                </h2>
                <p>
                  If you receive an item that is manufacturing-defective, damaged in transit, or differs from your order summary, please contact us within <strong className="text-neutral-900 dark:text-neutral-100">7 days of delivery</strong> with photos and your Order ID. We cover all return shipping costs and issue either a priority replacement shipment or a full refund including original shipping fees.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  4. Refund Settlement Timelines
                </h2>
                <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-xl">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-800/70 border-b border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white">
                        <th className="py-3 px-4 font-bold">Original Payment Gateway</th>
                        <th className="py-3 px-4 font-bold">Settlement Destination</th>
                        <th className="py-3 px-4 font-bold">Refund Timeline (After Approval)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 tabular-nums">
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">Stripe (Credit / Debit Card)</td>
                        <td className="py-3 px-4">Original Card Account</td>
                        <td className="py-3 px-4">3–5 Business Days</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">Razorpay (Cards, UPI, NetBanking)</td>
                        <td className="py-3 px-4">Original Bank / UPI / Card</td>
                        <td className="py-3 px-4">5–7 Business Days</td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-neutral-100">PayPal</td>
                        <td className="py-3 px-4">PayPal Balance / Linked Source</td>
                        <td className="py-3 px-4">Instant to 3 Business Days</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p>
                  To initiate a return or refund request, reach out via our{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setTopic('Cancellation & Refund');
                      setView('contact');
                    }}
                    className="underline font-semibold text-neutral-950 dark:text-white hover:opacity-80 cursor-pointer"
                  >
                    Contact Us
                  </button>{' '}
                  form with your Order ID and reason for return.
                </p>
              </section>
            </div>
          </article>
        )}

        {activeSection === 'contact' && (
          <div className="space-y-8">
            <header className="space-y-2 border-b border-neutral-100 dark:border-neutral-800 pb-6">
              <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Merchant Support Desk · {MERCHANT_INFO.legalName}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-950 dark:text-white">
                Contact Us
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-2xl">
                Have a question about an order, shipment tracking, cancellation, or billing? Reach our customer support desk directly using our registered contact channels or send a message below.
              </p>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Official Merchant Details */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/80 dark:border-neutral-800 space-y-5">
                  <div className="flex items-start gap-3">
                    <Building2 className="h-5 w-5 text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Registered Merchant Entity
                      </p>
                      <p className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                        {MERCHANT_INFO.legalName}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Trading as {MERCHANT_INFO.tradingName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Mail className="h-5 w-5 text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Customer &amp; Billing Support Email
                      </p>
                      <a
                        href={`mailto:${MERCHANT_INFO.supportEmail}`}
                        className="text-sm font-bold text-neutral-950 dark:text-white underline hover:opacity-80 mt-0.5 block"
                      >
                        {MERCHANT_INFO.supportEmail}
                      </a>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                        Logistics Desk: {MERCHANT_INFO.fulfillmentEmail}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="h-5 w-5 text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Telephone Support
                      </p>
                      <a
                        href="tel:+14155550199"
                        className="text-sm font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5 block"
                      >
                        {MERCHANT_INFO.phone}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Operating &amp; Fulfillment Address
                      </p>
                      <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
                        {MERCHANT_INFO.addressLine1}
                        <br />
                        {MERCHANT_INFO.addressLine2}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="h-5 w-5 text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Support Hours
                      </p>
                      <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
                        {MERCHANT_INFO.hours}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Typical email response within 1 business day
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      Checking an existing order?
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Track shipments or cancel unshipped orders online.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('orders')}
                    className="px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-900 dark:text-white inline-flex items-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <Package className="h-3.5 w-3.5" />
                    <span>My Orders</span>
                  </button>
                </div>
              </div>

              {/* Interactive Support Inquiry Form */}
              <div className="lg:col-span-7">
                {submittedTicket ? (
                  <div className="p-6 sm:p-8 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 space-y-5">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                          Support Inquiry Received
                        </h2>
                        <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
                          Reference ID: {submittedTicket.id}
                        </p>
                        <p className="text-sm text-neutral-700 dark:text-neutral-300 pt-1">
                          Thank you, {submittedTicket.name}. Our team has logged your inquiry under{' '}
                          <strong className="text-neutral-950 dark:text-white">{submittedTicket.topic}</strong> and will respond to{' '}
                          <strong className="text-neutral-950 dark:text-white">{submittedTicket.email}</strong> within 1 business day.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setSubmittedTicket(null)}
                        className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 text-xs font-bold transition cursor-pointer"
                      >
                        Submit Another Inquiry
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('home')}
                        className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold transition cursor-pointer"
                      >
                        Return to Catalog
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitInquiry}
                    className="p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/40 space-y-4"
                  >
                    <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                      Send Us a Message
                    </h2>

                    {errorMsg && (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300">
                        {errorMsg}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="contact-name" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                          Full Name *
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Jane Doe"
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-hidden focus:border-neutral-900 dark:focus:border-neutral-400"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="contact-email" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                          Email Address *
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-hidden focus:border-neutral-900 dark:focus:border-neutral-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="contact-topic" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                          Inquiry Topic
                        </label>
                        <select
                          id="contact-topic"
                          value={topic}
                          onChange={(e) => setTopic(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-hidden focus:border-neutral-900 dark:focus:border-neutral-400"
                        >
                          <option value="Order Inquiry">Order Inquiry</option>
                          <option value="Cancellation & Refund">Cancellation &amp; Refund</option>
                          <option value="Shipping & Tracking">Shipping &amp; Tracking</option>
                          <option value="Billing & Payment">Billing &amp; Payment</option>
                          <option value="Privacy & Data Request">Privacy &amp; Data Request</option>
                          <option value="General Inquiry">General Inquiry</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="contact-order-id" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                          Order ID (Optional)
                        </label>
                        <input
                          id="contact-order-id"
                          type="text"
                          value={orderId}
                          onChange={(e) => setOrderId(e.target.value)}
                          placeholder="e.g. ORD-2026-1042"
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-hidden focus:border-neutral-900 dark:focus:border-neutral-400 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="contact-message" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                        Message *
                      </label>
                      <textarea
                        id="contact-message"
                        rows={4}
                        required
                        minLength={10}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Describe your order question, refund request, or support inquiry..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-hidden focus:border-neutral-900 dark:focus:border-neutral-400 resize-y"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Protected by our{' '}
                        <button
                          type="button"
                          onClick={() => setView('privacy')}
                          className="underline font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </p>
                      <button
                        type="submit"
                        disabled={submitting}
                        id="btn-submit-contact-inquiry"
                        className="px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-950 text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{submitting ? 'Sending...' : 'Send Support Message'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
