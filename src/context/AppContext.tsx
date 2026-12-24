/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { User, CartItem, Product, Coupon, Order, BargainOffer, BargainComment, ToastItem, ToastType } from '../types';
import { parseJsonOrNull } from '../utils/safeJson';
import { BUNDLED_IMAGES, makeAvatarDataUri } from '../utils/imageFallback';
import { findFallbackProductById } from '../data/fallbackCatalog';
import { setInMemoryAuthToken } from '../utils/apiBase';

export type Currency = 'USD' | 'EUR' | 'INR';
export type Language = 'en' | 'es' | 'hi' | 'ar';
export type PolicyView = 'terms' | 'privacy' | 'shipping' | 'contact' | 'refunds';
export type AppView = 'home' | 'products' | 'product-details' | 'checkout' | 'orders' | 'admin' | 'seller' | 'copilot' | PolicyView;

export const VIEW_TO_PATH: Record<PolicyView, string> = {
  terms: '/terms-and-conditions',
  privacy: '/privacy-policy',
  shipping: '/shipping-policy',
  contact: '/contact-us',
  refunds: '/cancellation-and-refunds',
};

export function resolvePolicyViewFromLocation(pathname: string, search = ''): PolicyView | null {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/terms-and-conditions' || normalized === '/terms') return 'terms';
  if (normalized === '/privacy-policy' || normalized === '/privacy') return 'privacy';
  if (normalized === '/shipping-policy' || normalized === '/shipping') return 'shipping';
  if (normalized === '/contact-us' || normalized === '/contact') return 'contact';
  if (
    normalized === '/cancellation-and-refunds' ||
    normalized === '/cancellation-refunds' ||
    normalized === '/refund-policy' ||
    normalized === '/refunds'
  ) {
    return 'refunds';
  }
  if (search) {
    const viewParam = new URLSearchParams(search).get('view')?.toLowerCase();
    if (viewParam === 'terms' || viewParam === 'privacy' || viewParam === 'shipping' || viewParam === 'contact' || viewParam === 'refunds') {
      return viewParam;
    }
  }
  return null;
}

interface AppContextType {
  user: User | null;
  cart: CartItem[];
  wishlist: string[];
  currency: Currency;
  language: Language;
  theme: 'light' | 'dark';
  currentView: AppView;
  selectedProductId: string | null;
  searchQuery: string;
  selectedCategory: string | null;
  savedForLater: CartItem[];
  
  // Toast System State & Actions
  toasts: ToastItem[];
  showToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
  registerCartPanelHandler: (handler: (tab?: 'cart' | 'wishlist') => void) => void;
  openCartPanel: (tab?: 'cart' | 'wishlist') => void;

  // Live Stream Shared State
  isSellerLive: boolean;
  setIsSellerLive: (val: boolean) => void;
  liveStreamProduct: Product | null;
  setLiveStreamProduct: (prod: Product | null) => void;
  liveStreamComments: any[];
  setLiveStreamComments: React.Dispatch<React.SetStateAction<any[]>>;
  addLiveComment: (comment: any) => void;

  // Bargain Channel Live State
  bargainOffers: BargainOffer[];
  setBargainOffers: React.Dispatch<React.SetStateAction<BargainOffer[]>>;
  addBargainOffer: (productId: string, productName: string, originalPrice: number, offeredPrice: number) => void;
  addBargainComment: (offerId: string, sender: 'customer' | 'seller' | 'system', senderName: string, text: string) => void;
  updateBargainStatus: (offerId: string, status: 'accepted' | 'rejected' | 'countered', counterPrice?: number) => void;
  
  // Product Compare State
  compareList: string[];
  toggleCompare: (productId: string) => void;
  clearCompare: () => void;
  isCompareOpen: boolean;
  setIsCompareOpen: (open: boolean) => void;
  openCompareModal: (prodId1?: string, prodId2?: string) => void;

  // Translation
  t: (key: string) => string;
  
  // Setters/Actions
  login: (user: User, token?: string) => void;
  logout: () => void;
  updateUserAddress: (address: any) => void;
  addToCart: (productId: string, variant?: Record<string, string>, quantity?: number, customPrice?: number, productObj?: Product) => void;
  removeFromCart: (productId: string, variant: Record<string, string>) => void;
  updateCartQuantity: (productId: string, variant: Record<string, string>, quantity: number) => void;
  saveForLaterItem: (productId: string, variant: Record<string, string>) => void;
  moveToCartFromLater: (productId: string, variant: Record<string, string>) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string, productObj?: Product) => void;
  setCurrency: (curr: Currency) => void;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setView: (view: AppView, productId?: string | null) => void;
  setSearchQuery: (q: string) => void;
  setSelectedCategory: (cat: string | null) => void;
  formatPrice: (price: number) => string;
}

const translations = {
  en: {
    'nav.search': 'Search premium tech, apparel & more...',
    'nav.categories': 'Categories',
    'nav.wishlist': 'Wishlist',
    'nav.cart': 'Cart',
    'nav.orders': 'My Orders',
    'nav.admin': 'Admin Portal',
    'nav.seller': 'Seller Studio',
    'nav.login': 'Sign In',
    'nav.logout': 'Sign Out',
    'home.hero.title': 'The Next Generation of Curated Living',
    'home.hero.subtitle': 'Experience artisanal craft, professional gear, and high-performance electronics seamlessly engineered for the modern home.',
    'home.hero.cta': 'Explore Catalog',
    'home.featured': 'Featured Collection',
    'home.trending': 'Trending Products',
    'home.flash': 'Flash Sale',
    'home.arrivals': 'New Arrivals',
    'home.newsletter.title': 'Join the Craft Circular',
    'home.newsletter.subtitle': 'Receive curations, restock alerts, and exclusive coupon updates straight to your inbox.',
    'home.newsletter.placeholder': 'Enter your email address',
    'home.newsletter.button': 'Subscribe',
    'product.add_to_cart': 'Add to Cart',
    'product.buy_now': 'Buy Now',
    'product.variants': 'Select Variants',
    'product.specifications': 'Specifications',
    'product.shipping': 'Shipping & Returns',
    'product.in_stock': 'In Stock',
    'product.out_of_stock': 'Out of Stock',
    'product.verified': 'Verified Purchase',
    'product.write_review': 'Write a Review',
    'cart.title': 'Shopping Cart',
    'cart.empty': 'Your shopping cart is currently empty.',
    'cart.subtotal': 'Subtotal',
    'cart.shipping': 'Shipping',
    'cart.tax': 'Est. Tax',
    'cart.discount': 'Discount',
    'cart.total': 'Total',
    'cart.coupon': 'Apply Coupon Code',
    'cart.coupon_btn': 'Apply',
    'cart.save_later': 'Save for Later',
    'cart.move_cart': 'Move to Cart',
    'cart.checkout_btn': 'Proceed to Checkout',
    'checkout.title': 'Checkout Securely',
    'checkout.shipping': 'Shipping Address',
    'checkout.billing': 'Billing Address',
    'checkout.payment': 'Payment Method',
    'checkout.pay_now': 'Authorize Payment',
    'checkout.success': 'Thank you! Your payment has been authorized.',
    'checkout.order_id': 'Order Ref',
    'checkout.tracking': 'Track Shipment'
  },
  hi: {
    'nav.search': 'प्रीमियम टेक, कपड़े और अन्य खोजें...',
    'nav.categories': 'श्रेणियाँ',
    'nav.wishlist': 'इच्छा-सूची',
    'nav.cart': 'कार्ट',
    'nav.orders': 'मेरे ऑर्डर',
    'nav.admin': 'एडमिन पोर्टल',
    'nav.seller': 'विक्रेता स्टूडियो',
    'nav.login': 'लॉग इन करें',
    'nav.logout': 'लॉग आउट',
    'home.hero.title': 'क्यूरेटेड लिविंग की अगली पीढ़ी',
    'home.hero.subtitle': 'आधुनिक घरों के लिए विशेष रूप से तैयार किए गए शानदार टेक, हस्तशिल्प और प्रीमियम कपड़ों का अनुभव करें।',
    'home.hero.cta': 'कैटलॉग देखें',
    'home.featured': 'विशेष संग्रह',
    'home.trending': 'लोकप्रिय उत्पाद',
    'home.flash': 'फ्लैश सेल',
    'home.arrivals': 'नए आगमन',
    'home.newsletter.title': 'क्राफ्ट सर्कुलर से जुड़ें',
    'home.newsletter.subtitle': 'सीधे अपने इनबॉक्स में नए उत्पाद अपडेट, छूट कूपन और विशेष समाचार प्राप्त करें।',
    'home.newsletter.placeholder': 'अपना ईमेल पता दर्ज करें',
    'home.newsletter.button': 'सदस्य बनें',
    'product.add_to_cart': 'कार्ट में जोड़ें',
    'product.buy_now': 'अभी खरीदें',
    'product.variants': 'वेरिएंट चुनें',
    'product.specifications': 'विशेष विवरण',
    'product.shipping': 'शिपिंग और वापसी',
    'product.in_stock': 'स्टॉक में उपलब्ध',
    'product.out_of_stock': 'आउट ऑफ स्टॉक',
    'product.verified': 'सत्यापित खरीद',
    'product.write_review': 'समीक्षा लिखें',
    'cart.title': 'शॉपिंग कार्ट',
    'cart.empty': 'आपका शॉपिंग कार्ट अभी खाली है।',
    'cart.subtotal': 'उपयोगिता',
    'cart.shipping': 'शिपिंग शुल्क',
    'cart.tax': 'अनुमानित टैक्स',
    'cart.discount': 'छूट',
    'cart.total': 'कुल योग',
    'cart.coupon': 'कूपन कोड लागू करें',
    'cart.coupon_btn': 'लागू करें',
    'cart.save_later': 'बाद के लिए सहेजें',
    'cart.move_cart': 'कार्ट में भेजें',
    'cart.checkout_btn': 'चेकआउट पर जाएं',
    'checkout.title': 'सुरक्षित चेकआउट',
    'checkout.shipping': 'शिपिंग पता',
    'checkout.billing': 'बिलिंग पता',
    'checkout.payment': 'भुगतान विधि',
    'checkout.pay_now': 'भुगतान अधिकृत करें',
    'checkout.success': 'धन्यवाद! आपका भुगतान अधिकृत हो गया है।',
    'checkout.order_id': 'ऑर्डर संदर्भ',
    'checkout.tracking': 'ऑर्डर ट्रैक करें'
  },
  ar: {
    'nav.search': 'ابحث عن أحدث المنتجات التقنية، والملابس...',
    'nav.categories': 'الفئات',
    'nav.wishlist': 'المفضلة',
    'nav.cart': 'عربة التسوق',
    'nav.orders': 'طلباتي',
    'nav.admin': 'لوحة المسؤول',
    'nav.seller': 'ستوديو البائع',
    'nav.login': 'تسجيل الدخول',
    'nav.logout': 'تسجيل الخروج',
    'home.hero.title': 'الجيل القادم من العيش الراقي',
    'home.hero.subtitle': 'اختبر الأجهزة المصنوعة يدويًا، والأدوات المهنية، والإلكترونيات عالية الأداء المصممة للمنازل العصرية.',
    'home.hero.cta': 'تصفح الدليل',
    'home.featured': 'المجموعة المميزة',
    'home.trending': 'المنتجات الرائجة',
    'home.flash': 'عروض خاطفة',
    'home.arrivals': 'وصل حديثاً',
    'home.newsletter.title': 'انضم إلى نشرتنا الإخبارية',
    'home.newsletter.subtitle': 'احصل على تحديثات المنتجات الحصرية، وتنبيهات إعادة التخزين والخصومات مباشرة في بريدك.',
    'home.newsletter.placeholder': 'أدخل عنوان بريدك الإلكتروني',
    'home.newsletter.button': 'اشتراك',
    'product.add_to_cart': 'أضف إلى السلة',
    'product.buy_now': 'اشترِ الآن',
    'product.variants': 'اختر الخيارات',
    'product.specifications': 'المواصفات',
    'product.shipping': 'الشحن والإرجاع',
    'product.in_stock': 'متوفر في المخزون',
    'product.out_of_stock': 'نفذت الكمية',
    'product.verified': 'عملية شراء مؤكدة',
    'product.write_review': 'كتابة تقييم',
    'cart.title': 'عربة التسوق',
    'cart.empty': 'عربة التسوق الخاصة بك فارغة حالياً.',
    'cart.subtotal': 'المجموع الفرعي',
    'cart.shipping': 'تكاليف الشحن',
    'cart.tax': 'الضريبة التقديرية',
    'cart.discount': 'الخصم',
    'cart.total': 'المجموع الإجمالي',
    'cart.coupon': 'أدخل رمز القسيمة',
    'cart.coupon_btn': 'تطبيق',
    'cart.save_later': 'حفظ لوقت لاحق',
    'cart.move_cart': 'نقل إلى السلة',
    'cart.checkout_btn': 'الذهاب للدفع',
    'checkout.title': 'الدفع الآمن',
    'checkout.shipping': 'عنوان الشحن',
    'checkout.billing': 'عنوان الدفع',
    'checkout.payment': 'طريقة الدفع',
    'checkout.pay_now': 'تأكيد الدفع والطلب',
    'checkout.success': 'نشكرك! تمت عملية الدفع والتأكيد بنجاح.',
    'checkout.order_id': 'مرجع الطلب',
    'checkout.tracking': 'تتبع الشحنة'
  },
  es: {
    'nav.search': 'Buscar tecnología, moda y más...',
    'nav.categories': 'Categorías',
    'nav.wishlist': 'Lista de Deseos',
    'nav.cart': 'Carrito',
    'nav.orders': 'Mis Pedidos',
    'nav.admin': 'Portal Admin',
    'nav.seller': 'Estudio Vendedor',
    'nav.login': 'Iniciar Sesión',
    'nav.logout': 'Cerrar Sesión',
    'home.hero.title': 'La Próxima Generación de Estilo de Vida',
    'home.hero.subtitle': 'Experimente productos artesanales, equipo profesional y electrónica de alto rendimiento diseñados para el hogar moderno.',
    'home.hero.cta': 'Explorar Catálogo',
    'home.featured': 'Colección Destacada',
    'home.trending': 'Productos Destacados',
    'home.flash': 'Ofertas Relámpago',
    'home.arrivals': 'Novedades',
    'home.newsletter.title': 'Únete a la Comunidad',
    'home.newsletter.subtitle': 'Reciba novedades, alertas de inventario y cupones exclusivos directamente en su correo.',
    'home.newsletter.placeholder': 'Ingrese su correo electrónico',
    'home.newsletter.button': 'Suscribirse',
    'product.add_to_cart': 'Añadir al Carrito',
    'product.buy_now': 'Comprar Ahora',
    'product.variants': 'Seleccionar Variantes',
    'product.specifications': 'Especificaciones',
    'product.shipping': 'Envío y Devoluciones',
    'product.in_stock': 'En Stock',
    'product.out_of_stock': 'Agotado',
    'product.verified': 'Compra Verificada',
    'product.write_review': 'Escribir Reseña',
    'cart.title': 'Carrito de Compras',
    'cart.empty': 'Su carrito de compras está vacío actualmente.',
    'cart.subtotal': 'Subtotal',
    'cart.shipping': 'Envío',
    'cart.tax': 'Impuestos Est.',
    'cart.discount': 'Descuento',
    'cart.total': 'Total',
    'cart.coupon': 'Aplicar Código de Cupón',
    'cart.coupon_btn': 'Aplicar',
    'cart.save_later': 'Guardar para Después',
    'cart.move_cart': 'Mover al Carrito',
    'cart.checkout_btn': 'Proceder al Pago',
    'checkout.title': 'Pago Seguro',
    'checkout.shipping': 'Dirección de Envío',
    'checkout.billing': 'Dirección de Facturación',
    'checkout.payment': 'Método de Pago',
    'checkout.pay_now': 'Autorizar Pago',
    'checkout.success': '¡Gracias! Su pago ha sido autorizado con éxito.',
    'checkout.order_id': 'Ref. de Pedido',
    'checkout.tracking': 'Rastrear Envío'
  }
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [savedForLater, setSavedForLater] = useState<CartItem[]>([]);
  const [currency, setCurrencyState] = useState<Currency>('USD');
  const [language, setLanguageState] = useState<Language>('en');
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const [currentView, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const policyView = resolvePolicyViewFromLocation(window.location.pathname, window.location.search);
      if (policyView) return policyView;
    }
    return 'home';
  });
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Toast System State & Handlers
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const cartPanelHandlerRef = useRef<((tab?: 'cart' | 'wishlist') => void) | null>(null);

  const registerCartPanelHandler = useCallback((handler: (tab?: 'cart' | 'wishlist') => void) => {
    cartPanelHandlerRef.current = handler;
  }, []);

  const openCartPanel = useCallback((tab: 'cart' | 'wishlist' = 'cart') => {
    if (cartPanelHandlerRef.current) {
      cartPanelHandlerRef.current(tab);
    }
  }, []);

  const showToast = useCallback((toastData: Omit<ToastItem, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newToast: ToastItem = {
      ...toastData,
      id,
      timestamp: Date.now()
    };
    setToasts((prev) => [newToast, ...prev].slice(0, 5));
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Helper to fetch product details for rich toasts
  const fetchProductInfo = useCallback(async (productId: string): Promise<Product | null> => {
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await parseJsonOrNull<Product>(res);
        if (data) return data;
      }
    } catch {
      // Ignore errors for optional toast enrichment
    }
    return findFallbackProductById(productId);
  }, []);

  // Helper for translating
  const t = useCallback((key: string): string => {
    const langSet = translations[language] || translations['en'];
    return (langSet as any)[key] || (translations['en'] as any)[key] || key;
  }, [language]);

  // Price conversion rates
  const formatPrice = useCallback((usdAmount: number): string => {
    if (currency === 'EUR') {
      const amt = usdAmount * 0.92;
      return `€${amt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    } else if (currency === 'INR') {
      const amt = usdAmount * 83.50;
      return `₹${amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `$${usdAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }, [currency]);

  // Live Stream Shared States
  const [isSellerLive, setIsSellerLive] = useState<boolean>(false);
  const [liveStreamProduct, setLiveStreamProduct] = useState<Product | null>(null);
  const [liveStreamComments, setLiveStreamComments] = useState<any[]>([
    { id: 1, name: 'Arman Mallik', text: 'Wow, is this product custom crafted?', avatar: makeAvatarDataUri('Arman Mallik') },
    { id: 2, name: 'Suhana Sen', text: 'This looks amazing! Does it come in beige color?', avatar: makeAvatarDataUri('Suhana Sen') }
  ]);

  const addLiveComment = useCallback((comment: any) => {
    setLiveStreamComments(prev => [...prev, comment]);
  }, []);

  // Bargain Channel Live States
  const [bargainOffers, setBargainOffers] = useState<BargainOffer[]>([
    {
      id: 'offer-1',
      userId: 'user-kunal',
      userName: 'Kunal G.',
      productId: 'prod-headphones',
      productName: 'SonicWave Headphones',
      originalPrice: 149,
      offeredPrice: 120,
      status: 'pending',
      createdAt: new Date().toISOString(),
      comments: [
        {
          id: 'bc-1',
          sender: 'customer',
          senderName: 'Kunal G.',
          text: 'Really love the live stream demo! Can you lower the price to ₹120?',
          timestamp: new Date(Date.now() - 300000).toISOString()
        }
      ]
    },
    {
      id: 'offer-2',
      userId: 'user-anya',
      userName: 'Anya V.',
      productId: 'prod-mug',
      productName: 'Nordic Ceramic Mug',
      originalPrice: 49,
      offeredPrice: 38,
      status: 'pending',
      createdAt: new Date().toISOString(),
      comments: [
        {
          id: 'bc-2',
          sender: 'customer',
          senderName: 'Anya V.',
          text: 'If I order three mugs right now on live, can I get them for ₹38 each?',
          timestamp: new Date(Date.now() - 150000).toISOString()
        }
      ]
    }
  ]);

  const addBargainOffer = (productId: string, productName: string, originalPrice: number, offeredPrice: number) => {
    const newOffer: BargainOffer = {
      id: `offer-${Date.now()}`,
      userId: user?.id || 'guest',
      userName: user?.name || 'Guest Explorer',
      productId,
      productName,
      originalPrice,
      offeredPrice,
      status: 'pending',
      createdAt: new Date().toISOString(),
      comments: [
        {
          id: `bc-${Date.now()}`,
          sender: 'customer',
          senderName: user?.name || 'Guest Explorer',
          text: `Proposed a bargain price of ${formatPrice(offeredPrice)} (Original: ${formatPrice(originalPrice)})`,
          timestamp: new Date().toISOString()
        }
      ]
    };
    setBargainOffers(prev => [newOffer, ...prev]);

    // Also broadcast a system comment in the general live stream comments so other viewers see it!
    addLiveComment({
      id: Date.now() + Math.random(),
      name: 'AWF Notification',
      text: `🤝 ${user?.name || 'Guest Explorer'} opened a Bargain Room for "${productName}" at ${formatPrice(offeredPrice)}!`,
      avatar: BUNDLED_IMAGES.ancHeadphones,
      isNotification: true
    });
  };

  const addBargainComment = (offerId: string, sender: 'customer' | 'seller' | 'system', senderName: string, text: string) => {
    setBargainOffers(prev => prev.map(offer => {
      if (offer.id === offerId) {
        return {
          ...offer,
          comments: [
            ...offer.comments,
            {
              id: `bc-${Date.now()}`,
              sender,
              senderName,
              text,
              timestamp: new Date().toISOString()
            }
          ]
        };
      }
      return offer;
    }));
  };

  const updateBargainStatus = (offerId: string, status: 'accepted' | 'rejected' | 'countered', counterPrice?: number) => {
    setBargainOffers(prev => prev.map(offer => {
      if (offer.id === offerId) {
        let systemMessage = '';
        if (status === 'accepted') {
          systemMessage = `Offer ACCEPTED by Seller! The promotional price of ${formatPrice(offer.offeredPrice)} is approved.`;
        } else if (status === 'rejected') {
          systemMessage = `Offer REJECTED by Seller. Keep bargaining!`;
        } else if (status === 'countered' && counterPrice) {
          systemMessage = `Seller COUNTERED with a new price of ${formatPrice(counterPrice)}.`;
        }

        const newComment = {
          id: `bc-${Date.now()}`,
          sender: 'system' as const,
          senderName: 'System Bot',
          text: systemMessage,
          timestamp: new Date().toISOString()
        };

        return {
          ...offer,
          status,
          counterPrice: counterPrice || offer.counterPrice,
          comments: [...offer.comments, newComment]
        };
      }
      return offer;
    }));
  };

  // Compare Products State
  const [compareList, setCompareList] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(false);

  const toggleCompare = useCallback((productId: string) => {
    setCompareList(prev => {
      if (prev.includes(productId)) {
        return prev.filter(id => id !== productId);
      } else {
        if (prev.length >= 4) {
          return [...prev.slice(1), productId];
        }
        return [...prev, productId];
      }
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareList([]);
  }, []);

  const openCompareModal = useCallback((prodId1?: string, prodId2?: string) => {
    if (prodId1 || prodId2) {
      setCompareList(prev => {
        const next = [...prev];
        if (prodId1 && !next.includes(prodId1)) next.push(prodId1);
        if (prodId2 && !next.includes(prodId2)) next.push(prodId2);
        return next;
      });
    }
    setIsCompareOpen(true);
  }, []);

  // Initialize state from localstorage
  useEffect(() => {
    const savedUser = localStorage.getItem('eco_user');
    const savedCart = localStorage.getItem('eco_cart');
    const savedWish = localStorage.getItem('eco_wishlist');
    const savedLater = localStorage.getItem('eco_saved_later');
    const savedCurr = localStorage.getItem('eco_currency');
    const savedLang = localStorage.getItem('eco_lang');
    const savedTheme = localStorage.getItem('eco_theme');

    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem('eco_user');
      }
    }
    if (savedCart) setCart(JSON.parse(savedCart));
    if (savedWish) setWishlist(JSON.parse(savedWish));
    if (savedLater) setSavedForLater(JSON.parse(savedLater));
    if (savedCurr) setCurrencyState(savedCurr as Currency);
    if (savedLang) setLanguageState(savedLang as Language);
    if (savedTheme) {
      setThemeState(savedTheme as 'light' | 'dark');
    }

    // Verify server-side HttpOnly session cookie on startup and clear stale profile if unauthenticated
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? parseJsonOrNull<{ authenticated?: boolean; user?: User; authToken?: string }>(res) : null))
      .then((data) => {
        if (data?.authenticated && data.user) {
          setUser(data.user);
          localStorage.setItem('eco_user', JSON.stringify(data.user));
          if (data.authToken) setInMemoryAuthToken(data.authToken);
        } else if (data && data.authenticated === false) {
          setInMemoryAuthToken(null);
          setUser(null);
          localStorage.removeItem('eco_user');
        }
      })
      .catch(() => {
        // Offline or server unreachable; retain cached non-secret display profile
      });
  }, []);

  // Set RTL direction dynamically based on Arabic language
  useEffect(() => {
    if (language === 'ar') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'ar';
    } else {
      document.documentElement.dir = 'ltr';
      document.documentElement.lang = 'en';
    }
  }, [language]);

  // Set theme body classes
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const login = useCallback((newUser: User, token?: string) => {
    if (token) {
      setInMemoryAuthToken(token);
    }
    setUser(newUser);
    localStorage.setItem('eco_user', JSON.stringify(newUser));
    setSelectedCategory(null);
    setSearchQuery('');
    setSelectedProductId(null);
    if (newUser.role === 'customer') {
      setView((prev) =>
        prev === 'seller' || prev === 'admin' || prev === 'orders' || prev === 'checkout' || prev === 'product-details'
          ? 'home'
          : prev
      );
    } else if (newUser.role === 'seller') {
      setView((prev) => (prev === 'admin' || prev === 'orders' || prev === 'checkout' ? 'seller' : prev));
    }
    window.dispatchEvent(new Event('reset-catalog-filters'));
    window.dispatchEvent(new Event('refresh-products'));
  }, []);

  const logout = useCallback(() => {
    setInMemoryAuthToken(null);
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    localStorage.removeItem('eco_user');
    setSelectedCategory(null);
    setSearchQuery('');
    setSelectedProductId(null);
    setView('home');
    window.dispatchEvent(new Event('reset-catalog-filters'));
    window.dispatchEvent(new Event('refresh-products'));
  }, []);

  const updateUserAddress = useCallback((address: any) => {
    setUser((prevUser) => {
      if (!prevUser) return prevUser;
      const updatedUser = {
        ...prevUser,
        addresses: [...(prevUser.addresses || []), address]
      };
      localStorage.setItem('eco_user', JSON.stringify(updatedUser));
      return updatedUser;
    });
  }, []);

  const setCurrency = useCallback((curr: Currency) => {
    setCurrencyState(curr);
    localStorage.setItem('eco_currency', curr);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('eco_lang', lang);
    const langNames: Record<Language, string> = {
      en: 'English',
      es: 'Spanish (Español)',
      hi: 'Hindi (हिंदी)',
      ar: 'Arabic (العربية)'
    };
    showToast({
      type: 'info',
      title: 'Language Switch',
      message: `Interface language updated to ${langNames[lang] || lang.toUpperCase()}.`
    });
  }, [showToast]);

  const setTheme = useCallback((t: 'light' | 'dark') => {
    setThemeState(t);
    localStorage.setItem('eco_theme', t);
  }, []);

  const navigateToView = useCallback((view: AppView, productId: string | null = null) => {
    setView(view);
    setSelectedProductId(productId);
    if (typeof window !== 'undefined') {
      if (view in VIEW_TO_PATH) {
        const targetPath = VIEW_TO_PATH[view as PolicyView];
        if (window.location.pathname !== targetPath || window.location.search) {
          window.history.pushState({ view }, '', targetPath);
        }
      } else {
        const currentPolicy = resolvePolicyViewFromLocation(window.location.pathname, window.location.search);
        if (currentPolicy) {
          const targetSearch = view === 'product-details' && productId ? `?product=${encodeURIComponent(productId)}` : '';
          window.history.pushState({ view, productId }, '', `/${targetSearch}`);
        }
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Cart operations
  const addToCart = async (
    productId: string, 
    variant: Record<string, string> = {}, 
    quantity: number = 1, 
    customPrice?: number,
    productObj?: Product
  ) => {
    const nextCart = [...cart];
    const existingIndex = nextCart.findIndex(
      (item) =>
        item.productId === productId &&
        JSON.stringify(item.variant) === JSON.stringify(variant)
    );

    if (existingIndex > -1) {
      nextCart[existingIndex].quantity += quantity;
      if (customPrice) {
        nextCart[existingIndex].customPrice = customPrice;
      }
    } else {
      nextCart.push({ productId, variant, quantity, customPrice });
    }

    setCart(nextCart);
    localStorage.setItem('eco_cart', JSON.stringify(nextCart));

    // Show real-time feedback toast
    let prod = productObj;
    if (!prod) {
      prod = await fetchProductInfo(productId);
    }

    const variantText = Object.entries(variant || {})
      .filter(([_, v]) => v)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');

    const title = 'Added to Cart';
    const message = prod?.name
      ? `${prod.name}${variantText ? ` (${variantText})` : ''} • Qty: ${quantity}`
      : `Item added to your shopping cart (${quantity}x).`;

    showToast({
      type: 'cart',
      title,
      message,
      image: prod?.images?.[0],
      actionLabel: 'View Cart',
      onAction: () => openCartPanel('cart')
    });
  };

  const removeFromCart = (productId: string, variant: Record<string, string>) => {
    const nextCart = cart.filter(
      (item) =>
        !(item.productId === productId && JSON.stringify(item.variant) === JSON.stringify(variant))
    );
    setCart(nextCart);
    localStorage.setItem('eco_cart', JSON.stringify(nextCart));

    showToast({
      type: 'info',
      title: 'Item Removed',
      message: 'Item removed from your cart.'
    });
  };

  const updateCartQuantity = (productId: string, variant: Record<string, string>, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId, variant);
      return;
    }

    const nextCart = cart.map((item) => {
      if (item.productId === productId && JSON.stringify(item.variant) === JSON.stringify(variant)) {
        return { ...item, quantity };
      }
      return item;
    });

    setCart(nextCart);
    localStorage.setItem('eco_cart', JSON.stringify(nextCart));
  };

  const saveForLaterItem = (productId: string, variant: Record<string, string>) => {
    const activeItem = cart.find(
      (item) => item.productId === productId && JSON.stringify(item.variant) === JSON.stringify(variant)
    );
    if (!activeItem) return;

    const nextCart = cart.filter(
      (item) => !(item.productId === productId && JSON.stringify(item.variant) === JSON.stringify(variant))
    );
    setCart(nextCart);
    localStorage.setItem('eco_cart', JSON.stringify(nextCart));

    const nextLater = [...savedForLater, activeItem];
    setSavedForLater(nextLater);
    localStorage.setItem('eco_saved_later', JSON.stringify(nextLater));

    showToast({
      type: 'info',
      title: 'Saved for Later',
      message: 'Item moved to your Saved Items list.',
      actionLabel: 'View Saved',
      onAction: () => openCartPanel('cart')
    });
  };

  const moveToCartFromLater = (productId: string, variant: Record<string, string>) => {
    const activeItem = savedForLater.find(
      (item) => item.productId === productId && JSON.stringify(item.variant) === JSON.stringify(variant)
    );
    if (!activeItem) return;

    const nextLater = savedForLater.filter(
      (item) => !(item.productId === productId && JSON.stringify(item.variant) === JSON.stringify(variant))
    );
    setSavedForLater(nextLater);
    localStorage.setItem('eco_saved_later', JSON.stringify(nextLater));

    addToCart(productId, variant, activeItem.quantity);
  };

  const clearCart = useCallback(() => {
    setCart([]);
    localStorage.removeItem('eco_cart');
    showToast({
      type: 'info',
      title: 'Cart Cleared',
      message: 'All items have been removed from your shopping cart.'
    });
  }, [showToast]);

  // Wishlist operations
  const toggleWishlist = async (productId: string, productObj?: Product) => {
    let nextWish = [...wishlist];
    const isAdding = !nextWish.includes(productId);

    if (!isAdding) {
      nextWish = nextWish.filter((id) => id !== productId);
    } else {
      nextWish.push(productId);
    }
    setWishlist(nextWish);
    localStorage.setItem('eco_wishlist', JSON.stringify(nextWish));

    let prod = productObj;
    if (!prod) {
      prod = await fetchProductInfo(productId);
    }

    if (isAdding) {
      showToast({
        type: 'wishlist',
        title: 'Saved to Wishlist',
        message: prod?.name ? `"${prod.name}" added to your wishlist.` : 'Product saved to your wishlist.',
        image: prod?.images?.[0],
        actionLabel: 'View Wishlist',
        onAction: () => openCartPanel('wishlist')
      });
    } else {
      showToast({
        type: 'info',
        title: 'Removed from Wishlist',
        message: prod?.name ? `"${prod.name}" removed from wishlist.` : 'Item removed from wishlist.'
      });
    }
  };

  const contextValue = useMemo<AppContextType>(() => ({
    user,
    cart,
    wishlist,
    savedForLater,
    currency,
    language,
    theme,
    currentView,
    selectedProductId,
    searchQuery,
    selectedCategory,
    toasts,
    showToast,
    removeToast,
    registerCartPanelHandler,
    openCartPanel,
    t,
    login,
    logout,
    updateUserAddress,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    saveForLaterItem,
    moveToCartFromLater,
    clearCart,
    toggleWishlist,
    setCurrency,
    setLanguage,
    setTheme,
    setView: navigateToView,
    setSearchQuery,
    setSelectedCategory,
    formatPrice,
    isSellerLive,
    setIsSellerLive,
    liveStreamProduct,
    setLiveStreamProduct,
    liveStreamComments,
    setLiveStreamComments,
    addLiveComment,
    bargainOffers,
    setBargainOffers,
    addBargainOffer,
    addBargainComment,
    updateBargainStatus,
    compareList,
    toggleCompare,
    clearCompare,
    isCompareOpen,
    setIsCompareOpen,
    openCompareModal
  }), [
    user,
    cart,
    wishlist,
    savedForLater,
    currency,
    language,
    theme,
    currentView,
    selectedProductId,
    searchQuery,
    selectedCategory,
    toasts,
    showToast,
    removeToast,
    registerCartPanelHandler,
    openCartPanel,
    t,
    login,
    logout,
    updateUserAddress,
    clearCart,
    setCurrency,
    setLanguage,
    setTheme,
    navigateToView,
    formatPrice,
    isSellerLive,
    liveStreamProduct,
    liveStreamComments,
    addLiveComment,
    bargainOffers,
    compareList,
    toggleCompare,
    clearCompare,
    isCompareOpen,
    openCompareModal
  ]);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
};
