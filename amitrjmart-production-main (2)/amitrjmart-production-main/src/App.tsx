import { StoreControlEditor, useStoreControls } from "./components/StoreControls";
import React, { useEffect, useMemo, useRef, useState } from "react";
// ABOUT SOCIAL LINKS UI: 2026-08-14-about-social-links-v26
// DIRECT PWA INSTALL + FAVICON READINESS FIX: 2026-08-14-install-favicon-v28
import {
// SEO + FAVICON + MAP LOCATION UI: 2026-08-13-seo-favicon-map-v25
// GONI RATE UI: 2026-08-13-goni-rate-all-categories-v16
// CUSTOMER PRICE CONSISTENCY UI: 2026-08-13-storefront-checkout-price-consistency-v19
// HOME PRODUCT CAROUSEL UI: 2026-08-13-home-product-carousel-v20
// INFINITE FULLSCREEN CAROUSEL UI: 2026-08-13-infinite-fullscreen-carousel-v21
// FULLSCREEN SLIDER FIRST UI: 2026-08-13-fullscreen-slider-then-product-v22
// DOUBLE FULLSCREEN SLIDER + ADMIN ROWS + BROWSER INSTALL UI: 2026-08-13-double-slider-admin-install-v23
// HIGH-REFRESH COMPOSITOR CAROUSEL: 2026-08-13-high-refresh-carousel-v24
// FULLSCREEN PHOTO-SIZE + LIVE PRICE UI: 2026-08-24-fullscreen-photo-price-v29
// CHECKOUT LOGIN + ORDER-FIRST UPI: 2026-08-30-checkout-login-order-first-v38
// PRODUCT PHOTO FEATURE REMOVED: 2026-08-31-v44
// NAVIGATION NON-OVERLAP FIX: 2026-08-31-v45
// SUPREME MINIMUM DELIVERY ORDER: 2026-08-31-v46
// FEATURED VOICE PRODUCT FINDER: 2026-09-02-v48
// CONTINUOUS FEATURED VOICE LISTENING: 2026-09-02-v49
// CENTER-FOCUS FEATURED CAROUSEL UI: 2026-09-05-v53
// FEATURED CAROUSEL PERFORMANCE + IMAGE PRELOAD: 2026-09-06-v54
// PRODUCT CARD PORTRAIT IMAGE FIT: 2026-09-06-v55
// HOME CALL BUTTON: 2026-09-06-v59
// BLANK SCREEN HOOK ORDER FIX: 2026-09-06-v60
// TALLY DESCRIPTION PRICE AUDIT + AUTHORITY: 2026-09-07-v61
// FEATURED GRADIENT MOTION + ACTIVE-CARD-ONLY VISIBILITY: 2026-09-08-v66
// DESKTOP FEATURED VOICE + FULL-VIEWPORT CAROUSEL: 2026-09-07-v62
// CATEGORY TITLES BOTTOM PLACEMENT: 2026-09-08-v67
// FEATURED PRODUCT AUTO-SPEAK + RICE GONI + YOUTUBE PROMO: 2026-09-09-v85
// RICE GONI ADMIN SELECTOR + VISIBILITY FIX: 2026-09-12-v99
// RICE GONI FULL-LINE TYPOGRAPHY: 2026-09-12-v98
// RICE GONI BOLD PRICE + PER-KG UI: 2026-09-12-v97
// RJ-STYLE FEATURED PROMO CARD UI: 2026-09-10-v93
// FEATURED GREEN-YELLOW GRADIENT + HIDE NON-ACTIVE IMAGES: 2026-09-08-v65
// SAFE GOOGLE AUTH + REVIEW MAKER + FIXED NAV: 2026-08-30-v41
// BLANK HOME RECOVERY: v44 removes the entire photo-search feature
// FOUR-LANE ALL-UP TV CAROUSEL: 2026-08-24-four-lane-all-up-v36
  Activity,
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Edit2,
  FileText,
  FileCode,
  HelpCircle,
  History,
  Home,
  KeyRound,
  LogOut,
  MapPin,
  Mic,
  Minus,
  PackageCheck,
  PhoneCall,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  Truck,
  UserRound,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  api,
  type AdminOrderReport,
  type InvoiceSettings,
  type CheckoutPolicySettings,
  type TallyPriceInspectionResult,
  type TallyPriceAuditResult,
} from "./api";
import OptimizedImage from "./components/OptimizedImage";
import { ChangeLog, Order, Product, TallyConnectivity, TallySyncLog, User } from "./types";

type AppTab = "store" | "cart" | "orders" | "admin" | "tally" | "help" | "about";
type CartStage = "review" | "checkout";
type PaymentChoice = "UPI" | "Card";

type CheckoutDraft = {
  items: any[];
  paymentMethod: PaymentChoice;
  sessionId: string;
  checkoutRequestId: string;
  deliveryAddress: string;
  deliveryArea: string;
  customerPhone: string;
  policyAccepted: boolean;
  policyVersion: string;
  deliveryWithinFiveKmConfirmed: boolean;
};

type PublicThankYouReceipt = {
  orderNumber: string;
  totalAmount: number;
  deliveryFee: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: OrderFlowStatus;
  expectedDelivery: string;
  createdAt: string;
  itemCount: number;
  items: Array<{ name: string; quantity: number }>;
};
type ProductSortOption = "default" | "priceHigh" | "priceLow" | "popular" | "lessPopular";
type AdminSortOption = "default" | "updatedNewest" | "updatedOldest" | "stockHigh" | "stockLow" | "priceHigh" | "priceLow";
type TallyPricingBatch = "A" | "B" | "C";

const defaultTallyPricingBatch = (group: unknown): TallyPricingBatch => {
  const text = String(group || "").trim().toLowerCase();
  if (
    text.includes("dal") ||
    text.includes("rice") ||
    text.includes("khatol") ||
    text.includes("kathor") ||
    text.includes("dry") ||
    text.includes("fruit") ||
    text.includes("દાળ") ||
    text.includes("ચોખા") ||
    text.includes("ખટોળ") ||
    text.includes("કઠોળ") ||
    text.includes("दाल") ||
    text.includes("चावल") ||
    text.includes("खटोल") ||
    text.includes("कठोर")
  ) {
    return "B";
  }
  return "A";
};

const normalizeTallyPricingBatch = (
  value: unknown,
  fallback: TallyPricingBatch = "A"
): TallyPricingBatch => {
  const clean = String(value || "").trim().toUpperCase();
  return clean === "A" || clean === "B" || clean === "C"
    ? clean as TallyPricingBatch
    : fallback;
};

const mergeTallyPricingBatchMap = (
  groups: string[],
  ...maps: Array<Record<string, unknown> | null | undefined>
): Record<string, TallyPricingBatch> => {
  const output: Record<string, TallyPricingBatch> = {};
  for (const group of groups) {
    let stored: unknown = undefined;
    for (const map of maps) {
      if (!map) continue;
      const match = Object.entries(map).find(
        ([name]) => name.toLocaleLowerCase("en-IN") === group.toLocaleLowerCase("en-IN")
      );
      if (match) {
        stored = match[1];
        break;
      }
    }
    output[group] = normalizeTallyPricingBatch(
      stored,
      defaultTallyPricingBatch(group)
    );
  }
  return output;
};

type OrderFlowStatus = "placed" | "taken" | "shipped" | "received";

type AdminOrderAlertSummary = {
  id: string;
  orderNumber: string;
  customerName: string;
  totalAmount: number;
  paymentMethod: string;
  deliveryArea?: string;
  createdAt: string;
  itemCount: number;
  orderStatus: OrderFlowStatus;
  adminSeenAt?: string;
  notificationSnoozedUntil?: string;
  isUnseen: boolean;
  waitingMinutes: number;
};

const ADMIN_ORDER_RINGTONE_PATH = "/admin-order-ringtone.mp3";
const ADMIN_ORDER_ALERT_POLL_MS = 5000;
const ADMIN_ORDER_ALERT_REMINDER_MS = 30000;
const ADMIN_ORDER_ALERT_RECENT_LIMIT = 25;
const ADMIN_ORDER_SNOOZE_MINUTES = 5;

const ORDER_FLOW: Array<{
  status: OrderFlowStatus;
  label: string;
  description: string;
}> = [
  {
    status: "placed",
    label: "Order placed",
    description: "The store has received your order.",
  },
  {
    status: "taken",
    label: "Order taken",
    description: "Store staff accepted and started preparing it.",
  },
  {
    status: "shipped",
    label: "Order shipped",
    description: "Your order is out for delivery.",
  },
  {
    status: "received",
    label: "Order received",
    description: "The order was delivered successfully.",
  },
];

const normalizeOrderFlowStatus = (value: unknown): OrderFlowStatus => {
  const clean = String(value || "").trim().toLowerCase();
  return ORDER_FLOW.some((item) => item.status === clean)
    ? clean as OrderFlowStatus
    : "placed";
};

const getOrderStatusIndex = (value: unknown) =>
  ORDER_FLOW.findIndex((item) => item.status === normalizeOrderFlowStatus(value));

const getOrderStatusLabel = (value: unknown) =>
  ORDER_FLOW.find((item) => item.status === normalizeOrderFlowStatus(value))?.label ||
  "Order placed";

const getOrderStatusTimestamp = (order: any, status: OrderFlowStatus) => {
  if (status === "placed") return order?.createdAt || "";
  if (status === "taken") return order?.takenAt || "";
  if (status === "shipped") return order?.shippedAt || "";
  return order?.receivedAt || "";
};

const MAX_CLIENT_SEARCH_CHARS = 120;
const MAX_CLIENT_REGEX_TEXT_CHARS = 5000;
const safeClientText = (value: unknown, max = MAX_CLIENT_REGEX_TEXT_CHARS) => {
  const text = String(value ?? "");
  return text.length > max ? text.slice(0, max) : text;
};

type LanguageCode = "gu" | "hi" | "en";

const languageOptions: {
  code: LanguageCode;
  top: string;
  bottom: string;
  speechLang: string;
  speechText: string;
}[] = [
  {
    code: "gu",
    top: "ગુજરાતી",
    bottom: "Gujarati default",
    speechLang: "gu-IN",
    speechText: "અમિત આર જે માર્ટમાં આપનું સ્વાગત છે. ગુજરાતી ભાષા પસંદ કરવા માટે ચાલુ રાખો દબાવો.",
  },
  {
    code: "hi",
    top: "हिंदी",
    bottom: "Hindi",
    speechLang: "hi-IN",
    speechText: "अमित आर जे मार्ट में आपका स्वागत है। हिंदी भाषा चुनने के लिए जारी रखें दबाएं।",
  },
  {
    code: "en",
    top: "English",
    bottom: "Optional",
    speechLang: "en-IN",
    speechText: "Welcome to Amit RJ Mart. Press continue to shop in English.",
  },
];

const appText: Record<LanguageCode, Record<string, string>> = {
  gu: {
    chooseTitle: "ખરીદી માટે તમારી ભાષા પસંદ કરો",
    chooseSubtitle: "ભાષા સાંભળવા માટે સ્પીકર દબાવો, પછી તમારી ભાષા પસંદ કરો.",
    continue: "આગળ વધો",
    needHelp: "મદદ જોઈએ? લૉગિન કરો અથવા નવું એકાઉન્ટ બનાવો",
    freshDelivery: "તમારા વિસ્તારમાં તાજા સામાનની ડિલિવરી",
    whatNeed: "આજે ઘર માટે શું જોઈએ?",
    speakItem: "જે વસ્તુ જોઈએ તેનું નામ બોલો",
    searchPlaceholder: "દૂધ, ચોખા, તેલ શોધો...",
    buyAgain: "ફરીથી ખરીદો",
    itemsAvailable: "વસ્તુ ઉપલબ્ધ",
    seeAll: "બધું જુઓ",
    all: "બધા",
    loadingStock: "સ્ટોરમાંથી તાજો સ્ટોક લોડ થઈ રહ્યો છે...",
    noItemFound: "કોઈ વસ્તુ મળી નથી",
    noItemText: "બીજા નામથી શોધો અથવા બધી કેટેગરી જુઓ.",
    stock: "સ્ટોક",
    left: "બાકી",
    add: "ઉમેરો",
    noStock: "સ્ટોક નથી",
    home: "હોમ",
    search: "શોધ",
    cart: "કાર્ટ",
    orders: "ઓર્ડર",
    help: "મદદ",
    emptyCart: "તમારી કાર્ટ ખાલી છે",
    addGroceries: "હોમ સ્ક્રીનમાંથી વસ્તુઓ ઉમેરો.",
    browseItems: "વસ્તુઓ જુઓ",
    similarItem: "કોઈ વસ્તુ ઉપલબ્ધ ન હોય તો ડિલિવરી પહેલાં સમાન વિકલ્પ બતાવવામાં આવશે.",
    items: "વસ્તુઓ",
    delivery: "ડિલિવરી",
    total: "કુલ",
    continueCheckout: "સરનામું અને પેમેન્ટ પસંદ કરો",
    deliveryAddress: "ડિલિવરી સરનામું",
    addressLine: "પૂર્ણ સરનામું લખો—ઘર અથવા ફ્લેટ નંબર, વિસ્તાર અને નજીકનું નિશાન.",
    choosePayment: "ચુકવણીનો વિકલ્પ પસંદ કરો",
    options: "વિકલ્પ",
    payByUPI: "UPIથી ચૂકવણી કરો",
    payCash: "ડિલિવરી વખતે કાર્ડથી ચૂકવણી કરો",
    cardDemo: "કાર્ડ ડેમો",
    arrives: "પહોંચશે",
    deliverySpeed: "ડિલિવરી ઝડપ",
    standard: "સામાન્ય",
    express: "ઝડપી",
    pay: "ચુકવવાનું",
    orderRead: "ઓર્ડર કરતાં પહેલાં તમારી સંપૂર્ણ માહિતી ફરી બતાવવામાં આવશે.",
    placingOrder: "તમારો ઓર્ડર મોકલાઈ રહ્યો છે...",
    placeOrder: "ઓર્ડર કરો",
    loginRequired: "ઓર્ડર પહેલાં લૉગિન જરૂરી છે",
    orderPlaced: "તમારો ઓર્ડર થઈ ગયો",
    expectedDelivery: "અપેક્ષિત ડિલિવરી",
    orderReceived: "ઓર્ડર મળ્યો",
    storeChecking: "સ્ટોર તમારી વસ્તુઓની ઉપલબ્ધતા ચકાસી રહ્યો છે",
    packing: "તમારો ઓર્ડર પેક થઈ રહ્યો છે",
    staffChecked: "સ્ટાફે વસ્તુઓ ચકાસી લીધી છે",
    outForDelivery: "તમારો ઓર્ડર ડિલિવરી માટે નીકળી ગયો છે",
    callRider: "જરૂર પડે તો ડિલિવરી સાથીને કોલ કરો",
    orderNumber: "ઓર્ડર નંબર",
    tallyStatus: "Tally સ્થિતિ",
    posted: "પોસ્ટ થયું",
    queued: "કતારમાં",
    trackOrder: "ઓર્ડર ટ્રેક કરો",
    buyAgainLater: "પછી ફરી ખરીદો",
    loginToSeeOrders: "ઓર્ડર જોવા લૉગિન કરો",
    orderTrackingText: "લૉગિન કર્યા પછી તમારા ઓર્ડરની સ્થિતિ અહીં દેખાશે.",
    noOrdersYet: "હજુ સુધી ઓર્ડર નથી",
    firstOrderText: "હોમ પેજ પરથી વસ્તુઓ પસંદ કરીને તમારો પહેલો ઓર્ડર કરો.",
    hearProduct: "કિંમત અને સ્ટોક સાંભળો",
    todayDelivery: "24–48 કલાકમાં ડિલિવરી",
    pack: "પેક",
    stockLimitReached: "ઉપલબ્ધ સ્ટોકની મર્યાદા પૂરી થઈ",
    addToCart: "કાર્ટમાં ઉમેરો",
    loginTitle: "ચાલુ રાખવા લૉગિન કરો",
    createAccount: "એકાઉન્ટ બનાવો",
    saveCart: "કાર્ટ સાચવો, ઓર્ડર કરો અને ડિલિવરીની સ્થિતિ જુઓ.",
    yourName: "તમારું નામ",
    email: "ઈમેલ",
    password: "પાસવર્ડ",
    login: "લૉગિન",
    register: "રજિસ્ટર",
    newCustomer: "પહેલી વાર આવ્યા છો? નવું એકાઉન્ટ બનાવો",
    alreadyAccount: "પહેલેથી એકાઉન્ટ છે? લૉગિન કરો",
    supremeLogin: "સુપ્રીમ એડમિન લૉગિન",
    changeLanguage: "ભાષા બદલો",
  },
  hi: {
    chooseTitle: "खरीदारी के लिए अपनी भाषा चुनें",
    chooseSubtitle: "भाषा सुनने के लिए स्पीकर दबाएँ, फिर अपनी भाषा चुनें।",
    continue: "आगे बढ़ें",
    needHelp: "मदद चाहिए? लॉगिन करें या नया खाता बनाएँ",
    freshDelivery: "आपके इलाके में ताज़ा सामान की डिलीवरी",
    whatNeed: "आज घर के लिए क्या चाहिए?",
    speakItem: "जिस सामान की ज़रूरत है, उसका नाम बोलें",
    searchPlaceholder: "दूध, चावल, तेल खोजें...",
    buyAgain: "फिर से खरीदें",
    itemsAvailable: "आइटम उपलब्ध",
    seeAll: "सब देखें",
    all: "सभी",
    loadingStock: "स्टोर से ताज़ा स्टॉक लोड हो रहा है...",
    noItemFound: "कोई सामान नहीं मिला",
    noItemText: "दूसरे नाम से खोजें या सभी श्रेणियाँ देखें।",
    stock: "स्टॉक",
    left: "बचा",
    add: "जोड़ें",
    noStock: "स्टॉक नहीं",
    home: "होम",
    search: "खोज",
    cart: "कार्ट",
    orders: "ऑर्डर",
    help: "मदद",
    emptyCart: "आपकी कार्ट खाली है",
    addGroceries: "होम स्क्रीन से सामान जोड़ें.",
    browseItems: "आइटम देखें",
    similarItem: "कोई सामान उपलब्ध न हो, तो डिलीवरी से पहले उससे मिलता-जुलता विकल्प दिखाया जाएगा।",
    items: "आइटम",
    delivery: "डिलीवरी",
    total: "कुल",
    continueCheckout: "पता और भुगतान चुनें",
    deliveryAddress: "डिलीवरी पता",
    addressLine: "पूरा पता लिखें—घर या फ्लैट नंबर, इलाका और नज़दीकी पहचान।",
    choosePayment: "भुगतान का तरीका चुनें",
    options: "विकल्प",
    payByUPI: "UPI से भुगतान करें",
    payCash: "डिलीवरी पर कार्ड से भुगतान",
    cardDemo: "कार्ड डेमो",
    arrives: "पहुंचेगा",
    deliverySpeed: "डिलीवरी स्पीड",
    standard: "स्टैंडर्ड",
    express: "एक्सप्रेस",
    pay: "पेमेंट",
    orderRead: "ऑर्डर करने से पहले आपकी पूरी जानकारी एक बार फिर दिखाई जाएगी।",
    placingOrder: "आपका ऑर्डर भेजा जा रहा है...",
    placeOrder: "ऑर्डर करें",
    loginRequired: "ऑर्डर से पहले लॉगिन जरूरी है",
    orderPlaced: "आपका ऑर्डर हो गया",
    expectedDelivery: "अनुमानित डिलीवरी",
    orderReceived: "ऑर्डर मिला",
    storeChecking: "स्टोर आपके सामान की उपलब्धता जाँच रहा है",
    packing: "आपका ऑर्डर पैक हो रहा है",
    staffChecked: "स्टाफ ने सामान जाँच लिया है",
    outForDelivery: "आपका ऑर्डर डिलीवरी के लिए निकल चुका है",
    callRider: "ज़रूरत होने पर डिलीवरी साथी को कॉल करें",
    orderNumber: "ऑर्डर नंबर",
    tallyStatus: "Tally स्थिति",
    posted: "पोस्ट किया गया",
    queued: "कतार में",
    trackOrder: "ऑर्डर ट्रैक करें",
    buyAgainLater: "बाद में फिर खरीदें",
    loginToSeeOrders: "ऑर्डर देखने के लिए लॉगिन करें",
    orderTrackingText: "लॉगिन करने के बाद आपके ऑर्डर की स्थिति यहाँ दिखाई देगी।",
    noOrdersYet: "अभी कोई ऑर्डर नहीं",
    firstOrderText: "होम पेज से सामान चुनकर अपना पहला ऑर्डर करें।",
    hearProduct: "कीमत और स्टॉक सुनें",
    todayDelivery: "24–48 घंटे में डिलीवरी",
    pack: "पैक",
    stockLimitReached: "उपलब्ध स्टॉक की सीमा पूरी हो गई",
    addToCart: "कार्ट में जोड़ें",
    loginTitle: "जारी रखने के लिए लॉगिन करें",
    createAccount: "खाता बनाएं",
    saveCart: "कार्ट सुरक्षित रखें, ऑर्डर करें और डिलीवरी की स्थिति देखें।",
    yourName: "आपका नाम",
    email: "ईमेल",
    password: "पासवर्ड",
    login: "लॉगिन",
    register: "रजिस्टर",
    newCustomer: "पहली बार आए हैं? नया खाता बनाएँ",
    alreadyAccount: "पहले से खाता है? लॉगिन करें",
    supremeLogin: "सुप्रीम एडमिन लॉगिन",
    changeLanguage: "भाषा बदलें",
  },
  en: {
    chooseTitle: "Choose your shopping language",
    chooseSubtitle: "Tap speaker to listen before selecting.",
    continue: "Continue",
    needHelp: "Need help? Login / Register",
    freshDelivery: "Fresh delivery near you",
    whatNeed: "What do you need today?",
    speakItem: "Speak item name",
    searchPlaceholder: "Search milk, rice, oil...",
    buyAgain: "Buy again",
    itemsAvailable: "items available",
    seeAll: "See all",
    all: "All",
    loadingStock: "Loading fresh stock from store...",
    noItemFound: "No item found",
    noItemText: "Try another name or choose All category.",
    stock: "Stock",
    left: "left",
    add: "Add",
    noStock: "No stock",
    home: "Home",
    search: "Search",
    cart: "Cart",
    orders: "Orders",
    help: "Help",
    emptyCart: "Your cart is empty",
    addGroceries: "Add groceries from the home screen.",
    browseItems: "Browse items",
    similarItem: "If any item is not available, store will show similar item before delivery.",
    items: "Items",
    delivery: "Delivery",
    total: "Total",
    continueCheckout: "Continue to checkout",
    deliveryAddress: "Address section",
    addressLine: "Add house number or landmark.",
    choosePayment: "Choose payment",
    options: "options",
    payByUPI: "Pay by UPI",
    payCash: "Pay by Card",
    cardDemo: "Card demo",
    arrives: "Arrives",
    deliverySpeed: "Delivery speed",
    standard: "Standard",
    express: "Express",
    pay: "Pay",
    orderRead: "Order will be read aloud before final placing.",
    placingOrder: "Placing order...",
    placeOrder: "Place order",
    loginRequired: "Login required before placing order",
    orderPlaced: "Order placed",
    expectedDelivery: "Expected delivery",
    orderReceived: "Order received",
    storeChecking: "Store is checking items",
    packing: "Packing",
    staffChecked: "Photos checked by staff",
    outForDelivery: "Out for delivery",
    callRider: "Call rider if needed",
    orderNumber: "Order number",
    tallyStatus: "Tally status",
    posted: "Posted",
    queued: "Queued",
    trackOrder: "Track order",
    buyAgainLater: "Buy again later",
    loginToSeeOrders: "Login to see orders",
    orderTrackingText: "Your order tracking will appear here after login.",
    noOrdersYet: "No orders yet",
    firstOrderText: "Place your first grocery order from home.",
    hearProduct: "Hear product details before adding.",
    todayDelivery: "24–48 hr delivery",
    pack: "pack",
    stockLimitReached: "Stock limit reached",
    addToCart: "Add to cart",
    loginTitle: "Login to continue",
    createAccount: "Create account",
    saveCart: "Save cart, place order and track delivery.",
    yourName: "Your name",
    email: "Email",
    password: "Password",
    login: "Login",
    register: "Register",
    newCustomer: "New customer? Create account",
    alreadyAccount: "Already have account? Login",
    supremeLogin: "Supreme admin login",
    changeLanguage: "Language",
  },
};

const categoryText: Record<LanguageCode, Record<string, string>> = {
  gu: {
    "All": "All",
    "Khatol Group": "ખટોળ ગ્રુપ",
    "Dal Group": "દાળ ગ્રુપ",
    "Oil Group": "તેલ ગ્રુપ",
    "Rice Group": "ચોખા ગ્રુપ",
    "Aata Group": "આટા ગ્રુપ",
    "Other": "અન્ય",
    "Staples": "મુખ્ય કરિયાણું",
    "Dairy & Eggs": "ડેરી અને ઇંડા",
    "Fruits & Veg": "ફળ અને શાકભાજી",
    "Oil & Spices": "તેલ અને મસાલા",
    "Beverages": "પીણાં",
    "Dry Fruits & Snacks": "ડ્રાય ફ્રૂટ અને નાસ્તો",
    "Bakery": "બેકરી",
  },
  hi: {
    "All": "All",
    "Khatol Group": "खटोल ग्रुप",
    "Dal Group": "दाल ग्रुप",
    "Oil Group": "तेल ग्रुप",
    "Rice Group": "चावल ग्रुप",
    "Aata Group": "आटा ग्रुप",
    "Other": "अन्य",
    "Staples": "मुख्य किराना",
    "Dairy & Eggs": "डेयरी और अंडे",
    "Fruits & Veg": "फल और सब्ज़ियाँ",
    "Oil & Spices": "तेल और मसाले",
    "Beverages": "पेय",
    "Dry Fruits & Snacks": "ड्राई फ्रूट और स्नैक्स",
    "Bakery": "बेकरी",
  },
  en: {},
};



type FullSiteTranslationLanguage = Exclude<LanguageCode, "en">;

const fullSiteTranslations: Record<FullSiteTranslationLanguage, Record<string, string>> = {
  "hi": {
    "About": "हमारे बारे में",
    "Admin": "एडमिन",
    "Supreme": "सुप्रीम",
    "Help": "मदद",
    "Orders": "ऑर्डर",
    "Products": "प्रोडक्ट",
    "Home": "होम",
    "Search": "खोज",
    "Cart": "कार्ट",
    "Company": "कंपनी",
    "Contact": "संपर्क",
    "Edit": "संपादित करें",
    "Delete": "हटाएँ",
    "Daily": "दैनिक",
    "daily": "दैनिक",
    "weekly": "साप्ताहिक",
    "yearly": "वार्षिक",
    "Filter": "फ़िल्टर",
    "Fast": "तेज़",
    "Notice": "सूचना",
    "Smart Saving": "स्मार्ट सेविंग",
    "Low stock": "कम स्टॉक",
    "No thanks": "नहीं, धन्यवाद",
    "View cart →": "कार्ट देखें →",
    "Login": "लॉगिन",
    "Logout": "लॉगआउट",
    "Register": "रजिस्टर",
    "All": "सभी",
    "Posted": "पोस्ट किया गया",
    "Queued": "कतार में",
    "Email": "ईमेल",
    "Password": "पासवर्ड",
    "Price": "कीमत",
    "Stock": "स्टॉक",
    "Unit": "इकाई",
    "Description": "विवरण",
    "Title": "शीर्षक",
    "Voucher": "वाउचर",
    "Refresh": "रिफ्रेश करें",
    "Open login": "लॉगिन खोलें",
    "Back home": "होम पर वापस जाएँ",
    "Change language": "भाषा बदलें",
    "Login / Register": "लॉगिन / रजिस्टर",
    "Store manager": "स्टोर मैनेजर",
    "Catalog control": "कैटलॉग नियंत्रण",
    "Add, edit and sync Tally product stock.": "प्रोडक्ट जोड़ें, संपादित करें और Tally स्टॉक सिंक करें।",
    "Add item": "आइटम जोड़ें",
    "Category button images": "श्रेणी बटन की तस्वीरें",
    "Add thumbnail image for each homepage category button. You can use ImageKit Public ID or a direct image path/URL.": "हर होमपेज श्रेणी बटन के लिए थंबनेल जोड़ें। आप ImageKit Public ID या सीधा इमेज पाथ/URL उपयोग कर सकते हैं।",
    "Save images": "तस्वीरें सेव करें",
    "Saving...": "सेव हो रहा है...",
    "Search product, Tally name, item code...": "प्रोडक्ट, Tally नाम या आइटम कोड खोजें...",
    "All categories": "सभी श्रेणियाँ",
    "Default sorting": "डिफ़ॉल्ट क्रम",
    "Date updated: newest": "अपडेट तारीख: नया पहले",
    "Date updated: oldest": "अपडेट तारीख: पुराना पहले",
    "Stock: high to low": "स्टॉक: अधिक से कम",
    "Stock: low to high": "स्टॉक: कम से अधिक",
    "Price: high to low": "कीमत: अधिक से कम",
    "Price: low to high": "कीमत: कम से अधिक",
    "No product found": "कोई प्रोडक्ट नहीं मिला",
    "Change search or filters to see products.": "प्रोडक्ट देखने के लिए खोज या फ़िल्टर बदलें।",
    "Thumbnail added": "थंबनेल जोड़ा गया",
    "HD image added": "HD तस्वीर जोड़ी गई",
    "Tally given name": "Tally द्वारा दिया नाम",
    "Tally item code": "Tally आइटम कोड",
    "Tally/Product name": "Tally/प्रोडक्ट नाम",
    "Client product name optional — this replaces Tally name on website": "ग्राहक प्रोडक्ट नाम वैकल्पिक — यह वेबसाइट पर Tally नाम की जगह दिखेगा",
    "Product image path/URL e.g. /product-images/oil-1l.jpg": "प्रोडक्ट इमेज पाथ/URL, जैसे /product-images/oil-1l.jpg",
    "HD detail image optional e.g. /product-images/oil-1l-hd.webp": "HD विवरण तस्वीर वैकल्पिक, जैसे /product-images/oil-1l-hd.webp",
    "ImageKit Public ID e.g. products/oil/fortune-sunflower-oil-1l": "ImageKit Public ID, जैसे products/oil/fortune-sunflower-oil-1l",
    "Image alt text e.g. Fortune Sunflower Oil 1L pouch": "इमेज वैकल्पिक टेक्स्ट, जैसे Fortune Sunflower Oil 1L pouch",
    "Pack sizes in grams e.g. 100, 250, 500, 1000": "ग्राम में पैक आकार, जैसे 100, 250, 500, 1000",
    "Cost / purchase price": "लागत / खरीद कीमत",
    "Final selling price in suggestion": "सुझाव में अंतिम बिक्री कीमत",
    "Total discount distributed to cart": "कार्ट में बाँटी जाने वाली कुल छूट",
    "Discount per cart product": "हर कार्ट प्रोडक्ट पर छूट",
    "Max cart products discounted": "छूट पाने वाले अधिकतम कार्ट प्रोडक्ट",
    "Minimum profit after cart discount": "कार्ट छूट के बाद न्यूनतम लाभ",
    "Absolute minimum final price": "पूर्ण न्यूनतम अंतिम कीमत",
    "Priority: higher shows first": "प्राथमिकता: अधिक संख्या पहले दिखेगी",
    "Show in cart and checkout": "कार्ट और चेकआउट दोनों में दिखाएँ",
    "Show only in cart review": "केवल कार्ट समीक्षा में दिखाएँ",
    "Show only in checkout": "केवल चेकआउट में दिखाएँ",
    "Require all entered trigger keywords/product IDs": "दिए गए सभी ट्रिगर कीवर्ड/प्रोडक्ट ID आवश्यक",
    "Show when any entered trigger matches": "किसी भी ट्रिगर के मेल पर दिखाएँ",
    "Minimum cart product lines": "कार्ट में न्यूनतम प्रोडक्ट पंक्तियाँ",
    "Minimum cart value": "न्यूनतम कार्ट मूल्य",
    "Show when cart contains names/keywords e.g. sugar, tea, bread": "कार्ट में नाम/कीवर्ड होने पर दिखाएँ, जैसे sugar, tea, bread",
    "Optional exact related product IDs, comma separated": "संबंधित सटीक प्रोडक्ट ID वैकल्पिक, कॉमा से अलग",
    "Suggestion start date and time": "सुझाव शुरू होने की तारीख और समय",
    "Suggestion end date and time": "सुझाव समाप्त होने की तारीख और समय",
    "Show this product in Smart Saving suggestions": "इस प्रोडक्ट को Smart Saving सुझावों में दिखाएँ",
    "Stock edited here becomes Supreme/Admin stock and will be shown on home product cards. For fastest loading with premium quality: use a small WebP thumbnail for cards and an HD WebP/AVIF image for product detail.": "यहाँ बदला स्टॉक Supreme/Admin स्टॉक बनेगा और होम प्रोडक्ट कार्ड पर दिखेगा। तेज़ और उच्च गुणवत्ता के लिए कार्ड में छोटा WebP थंबनेल और विवरण में HD WebP/AVIF उपयोग करें।",
    "Admin access required": "एडमिन पहुँच आवश्यक",
    "Login with the admin account to manage stock, rates, orders and items.": "स्टॉक, दर, ऑर्डर और आइटम प्रबंधित करने के लिए एडमिन खाते से लॉगिन करें।",
    "Filter admin products by category": "एडमिन प्रोडक्ट को श्रेणी से फ़िल्टर करें",
    "Sort admin products": "एडमिन प्रोडक्ट क्रमबद्ध करें",
    "Refresh catalog": "कैटलॉग रिफ्रेश करें",
    "No Tally categories yet": "अभी कोई Tally श्रेणी नहीं",
    "Ask Supreme to save Tally codes first, then add category thumbnails here.": "पहले Supreme से Tally कोड सेव करवाएँ, फिर यहाँ श्रेणी थंबनेल जोड़ें।",
    "Checking safe savings...": "सुरक्षित बचत जाँची जा रही है...",
    "Store-controlled rule. Customer behaviour is collected only for reports; it never changes price or activates offers automatically.": "यह नियम स्टोर द्वारा नियंत्रित है। ग्राहक व्यवहार केवल रिपोर्ट के लिए एकत्र होता है; यह कीमत नहीं बदलता और ऑफर स्वतः चालू नहीं करता।",
    "Smart Saving discount": "Smart Saving छूट",
    "Supreme access required": "Supreme पहुँच आवश्यक",
    "Login with the supreme account to view Tally, reports, ads and notifications.": "Tally, रिपोर्ट, विज्ञापन और सूचनाएँ देखने के लिए Supreme खाते से लॉगिन करें।",
    "Tally connected": "Tally जुड़ा है",
    "Tally offline": "Tally ऑफलाइन है",
    "Disconnect": "डिस्कनेक्ट करें",
    "Connect": "कनेक्ट करें",
    "Total sales": "कुल बिक्री",
    "Total orders": "कुल ऑर्डर",
    "Avg order": "औसत ऑर्डर",
    "Customer data page": "ग्राहक डेटा पेज",
    "Daily revenue": "दैनिक आय",
    "Weekly revenue": "साप्ताहिक आय",
    "Monthly revenue": "मासिक आय",
    "Profit / order": "प्रति ऑर्डर लाभ",
    "Customer lifetime value": "ग्राहक जीवनकाल मूल्य",
    "Peak order time": "सबसे अधिक ऑर्डर का समय",
    "Best category": "सर्वश्रेष्ठ श्रेणी",
    "Estimated profit": "अनुमानित लाभ",
    "Show all customer details": "सभी ग्राहक विवरण दिखाएँ",
    "Hide all customer details": "सभी ग्राहक विवरण छिपाएँ",
    "Export Excel": "Excel निर्यात करें",
    "Import Excel / CSV": "Excel / CSV आयात करें",
    "Importing...": "आयात हो रहा है...",
    "All customer numbers, emails, address & events": "सभी ग्राहक नंबर, ईमेल, पता और गतिविधियाँ",
    "Refresh customers": "ग्राहक रिफ्रेश करें",
    "Loading...": "लोड हो रहा है...",
    "Total customers": "कुल ग्राहक",
    "Total events": "कुल गतिविधियाँ",
    "Top selling products": "सबसे अधिक बिकने वाले प्रोडक्ट",
    "Most profitable products": "सबसे अधिक लाभ वाले प्रोडક્ટ",
    "Fast-moving stock": "तेज़ी से बिकने वाला स्टॉक",
    "Slow-moving stock": "धीरे बिकने वाला स्टॉक",
    "Searched but not purchased": "खोजा गया लेकिन खरीदा नहीं",
    "Cart abandoned products": "कार्ट में छोड़े गए प्रोडક્ટ",
    "Repeat customers": "दोबारा खरीदने वाले ग्राहक",
    "Best delivery areas": "सर्वश्रेष्ठ डिलीवरी क्षेत्र",
    "Best category: Rice, Dal, Oil, Masala": "सर्वश्रेष्ठ श्रेणी: चावल, दाल, तेल, मसाला",
    "Which discount gives real sales": "कौन-सी छूट वास्तविक बिक्री देती है",
    "Dead stock": "न बिकने वाला स्टॉक",
    "Expiry risk products": "समाप्ति जोखिम वाले प्रोडक्ट",
    "No sales yet.": "अभी कोई बिक्री नहीं।",
    "No profit data yet.": "अभी लाभ डेटा नहीं है।",
    "No fast-moving stock yet.": "अभी तेज़ बिकने वाला स्टॉक नहीं है।",
    "No slow stock data yet.": "अभी धीमे स्टॉक का डेटा नहीं है।",
    "Tracking starts after this update.": "इस अपडेट के बाद ट्रैकिंग शुरू होगी।",
    "Tracking starts after customers leave cart.": "ग्राहक के कार्ट छोड़ने के बाद ट्रैकिंग शुरू होगी।",
    "No repeat customers yet.": "अभी दोबारा खरीदने वाले ग्राहक नहीं हैं।",
    "No area data yet.": "अभी क्षेत्र डेटा नहीं है।",
    "No category sales yet.": "अभी श्रेणी बिक्री नहीं है।",
    "No discount sales yet.": "अभी छूट बिक्री नहीं है।",
    "No dead stock found.": "कोई डेड स्टॉक नहीं मिला।",
    "No expiry risk found.": "कोई समाप्ति जोखिम नहीं मिला।",
    "No customer details found.": "कोई ग्राहक विवरण नहीं मिला।",
    "No events yet.": "अभी कोई गतिविधि नहीं।",
    "Tally product list codes": "Tally प्रोडक्ट सूची कोड",
    "Save list": "सूची सेव करें",
    "Example: ##3, ##4": "उदाहरण: ##3, ##4",
    "Secure sync Tally now": "Tally को सुरक्षित रूप से अभी सिंक करें",
    "Syncing...": "सिंक हो रहा है...",
    "High sales items": "अधिक बिक्री वाले आइटम",
    "Low sales items": "कम बिक्री वाले आइटम",
    "Sales by time": "समय के अनुसार बिक्री",
    "Sales by region": "क्षेत्र के अनुसार बिक्री",
    "Home page ad": "होम पेज विज्ञापन",
    "Cancel edit": "संपादन रद्द करें",
    "Save ad": "विज्ञापन सेव करें",
    "Update ad": "विज्ञापन अपडेट करें",
    "Ad title": "विज्ञापन शीर्षक",
    "Ad subtitle": "विज्ञापन उपशीर्षक",
    "Optional link": "वैकल्पिक लिंक",
    "Active on homepage": "होमपेज पर सक्रिय",
    "Hidden from homepage": "होमपेज से छिपा हुआ",
    "Active": "सक्रिय",
    "Off": "बंद",
    "Hide": "छिपाएँ",
    "Show": "दिखाएँ",
    "No home page ads yet.": "अभी कोई होम पेज विज्ञापन नहीं है।",
    "Send notification": "सूचना भेजें",
    "Message to customers or one account": "ग्राहकों या एक खाते के लिए संदेश",
    "Website marquee + device notification": "वेबसाइट पट्टी + डिवाइस सूचना",
    "WhatsApp to all login numbers": "सभी लॉगिन नंबरों पर WhatsApp",
    "SMS queue": "SMS कतार",
    "All accounts": "सभी खाते",
    "Customers only": "केवल ग्राहक",
    "Admins only": "केवल एडमिन",
    "Single email": "एक ईमेल",
    "email or login number / WhatsApp number": "ईमेल या लॉगिन नंबर / WhatsApp नंबर",
    "Website notification appears on homepage marquee and customer device notification after permission. WhatsApp sends to saved login numbers automatically when WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set; otherwise it is safely queued.": "वेबसाइट सूचना होमपेज पट्टी पर दिखती है और अनुमति के बाद ग्राहक डिवाइस पर भी आती है। WHATSAPP_ACCESS_TOKEN और WHATSAPP_PHONE_NUMBER_ID सेट होने पर WhatsApp संदेश सेव नंबरों पर स्वतः भेजे जाते हैं; अन्यथा सुरक्षित कतार में रखे जाते हैं।",
    "Supreme change notifications": "Supreme परिवर्तन सूचनाएँ",
    "No change notifications today.": "आज कोई परिवर्तन सूचना नहीं है।",
    "Recent secure sync logs": "हाल के सुरक्षित सिंक लॉग",
    "No sync logs yet.": "अभी कोई सिंक लॉग नहीं है।",
    "Complaint chat": "शिकायत चैट",
    "Daily grocery support": "दैनिक किराना सहायता",
    "Get quick help and store updates.": "जल्दी मदद और स्टोर अपडेट पाएँ।",
    "Ask question in Help Chat": "मदद चैट में प्रश्न पूछें",
    "Contact support": "सहायता से संपर्क करें",
    "No complaint yet": "अभी कोई शिकायत नहीं",
    "Please login so store team can reply to your complaint.": "कृपया लॉगिन करें ताकि स्टोर टीम आपकी शिकायत का उत्तर दे सके।",
    "Login to send complaint": "शिकायत भेजने के लिए लॉगिन करें",
    "Mark resolved": "समाधान हुआ चिह्नित करें",
    "Write reply to customer...": "ग्राहक को उत्तर लिखें...",
    "Write your complaint here...": "अपनी शिकायत यहाँ लिखें...",
    "Send reply": "उत्तर भेजें",
    "Send complaint": "शिकायत भेजें",
    "Send message": "संदेश भेजें",
    "New complaint": "नई शिकायत",
    "Complaint subject e.g. Missing item": "शिकायत विषय, जैसे आइटम गायब",
    "About Amit RJ Mart": "Amit RJ Mart के बारे में",
    "Fresh grocery delivery built for local families.": "स्थानीय परिवारों के लिए ताज़ा किराना डिलीवरी।",
    "Trusted since 2026": "2026 से विश्वसनीय",
    "Local delivery": "स्थानीय डिलीवरी",
    "10AM – 7PM · Daily": "सुबह 10 बजे – शाम 7 बजे · प्रतिदिन",
    "10AM – 7PM": "सुबह 10 बजे – शाम 7 बजे",
    "Why Choose Us": "हमें क्यों चुनें",
    "How It Works": "यह कैसे काम करता है",
    "Testimonials / Help": "प्रशंसापत्र / मदद",
    "Careers / Contact": "करियर / संपर्क",
    "Connect with us": "हमसे जुड़ें",
    "Made with ❤️ for local grocery customers.": "स्थानीय किराना ग्राहकों के लिए ❤️ से बनाया गया।",
    "© 2026 Amit RJ Mart. All rights reserved.": "© 2026 Amit RJ Mart. सर्वाधिकार सुरक्षित।",
    "Silvassa, Dadra and Nagar Haveli, India": "सिलवासा, दादरा और नगर हवेली, भारत",
    "Vapi nearby delivery support": "वापी के आसपास डिलीवरी सहायता",
    "Shop now": "अभी खरीदें",
    "Select pack size": "पैक आकार चुनें",
    "Scan & pay": "स्कैन करें और भुगतान करें",
    "Payment audit": "भुगतान जाँच",
    "Replace placeholder UPI ID in .env before taking real payments.": "वास्तविक भुगतान लेने से पहले .env में अस्थायी UPI ID बदलें।",
    "Tally is offline. Orders will queue safely until connection is restored.": "Tally ऑफलाइन है। कनेक्शन वापस आने तक ऑर्डर सुरक्षित कतार में रहेंगे।",
    "No internet": "इंटरनेट नहीं है",
    "Your cart is saved.": "आपकी कार्ट सेव है।",
    "When internet returns, refresh price and stock before placing order.": "इंटरनेट आने पर ऑर्डर से पहले कीमत और स्टॉक रिफ्रेश करें।",
    "Saved locally": "स्थानीय रूप से सेव",
    "Area optional e.g. Silvassa / Vapi": "क्षेत्र वैकल्पिक, जैसे Silvassa / Vapi",
    "House / flat number, street, society, area, landmark": "घर / फ्लैट नंबर, सड़क, सोसायटी, क्षेत्र, लैंडमार्क",
    "Delivery address is required before placing order.": "ऑर्डर से पहले डिलीवरी पता आवश्यक है।",
    "This address will be saved for your next order.": "यह पता आपके अगले ऑर्डर के लिए सेव होगा।",
    "High to low": "अधिक से कम",
    "Low to high": "कम से अधिक",
    "Popularity": "लोकप्रियता",
    "Less popular": "कम लोकप्रिय",
    "Mobile number / login number": "मोबाइल नंबर / लॉगिन नंबर",
    "Name / number / email": "नाम / नंबर / ईमेल",
    "Help chat": "मदद चैट",
    "Facebook": "फेसबुक",
    "Instagram": "इंस्टाग्राम",
    "WhatsApp": "व्हाट्सऐप",
    "Amit RJ Mart home": "Amit RJ Mart होम",
    "Amit RJ Mart RJ Group logo": "Amit RJ Mart RJ Group लोगो",
    "Category button images saved.": "श्रेणी बटन की तस्वीरें सेव हो गईं।",
    "Device notification permission was not allowed.": "डिवाइस सूचना की अनुमति नहीं मिली।",
    "Device notifications enabled for Amit RJ Mart.": "Amit RJ Mart के लिए डिवाइस सूचनाएँ चालू हैं।",
    "Enter at least one code like ##3 or ##4.": "कम से कम एक कोड दर्ज करें, जैसे ##3 या ##4।",
    "Home page ad deleted.": "होम पेज विज्ञापन हटा दिया गया।",
    "Please add complete delivery address with house number, area and landmark.": "घर नंबर, क्षेत्र और लैंडमार्क सहित पूरा डिलीवरी पता जोड़ें।",
    "Set your real UPI QR first in .env as VITE_UPI_BASE_URI=upi://pay?pa=...&tr=...": "पहले .env में VITE_UPI_BASE_URI=upi://pay?pa=...&tr=... के रूप में वास्तविक UPI QR सेट करें।",
    "This browser does not support website notifications.": "यह ब्राउज़र वेबसाइट सूचनाओं का समर्थन नहीं करता।",
    "Voice search is not supported in this browser. Use Chrome for best result.": "यह ब्राउज़र वॉइस खोज का समर्थन नहीं करता। बेहतर परिणाम के लिए Chrome उपयोग करें।",
    "Card payment has been removed. Please select UPI or Card.": "कार्ड भुगतान उपलब्ध है। UPI या कार्ड चुनें।",
    "Delivery address is required. Add house number, area and landmark.": "डिलीवरी पता आवश्यक है। घर नंबर, क्षेत्र और लैंडमार्क जोड़ें।",
    "Invalid request shape.": "अमान्य अनुरोध संरचना।",
    "Replay request blocked. This nonce was already used.": "दोहराया गया अनुरोध रोक दिया गया। यह nonce पहले उपयोग हो चुका है।",
    "Filter products": "प्रोडक्ट फ़िल्टर करें",
    "No hourly sales yet.": "अभी प्रति घंटे की बिक्री नहीं है।",
    "No low-sales data yet.": "अभी कम बिक्री का डेटा नहीं है।",
    "Delete this home page ad?": "क्या यह होम पेज विज्ञापन हटाना है?",
    "Access Denied. Cryptographic Session Invalid or Expired.": "पहुँच अस्वीकृत। सुरक्षित सत्र अमान्य है या समाप्त हो चुका है।",
    "Access denied. Name, number, or email was not found.": "पहुँच अस्वीकृत। नाम, नंबर या ईमेल नहीं मिला।",
    "Access denied. Wrong password.": "पहुँच अस्वीकृत। पासवर्ड गलत है।",
    "Ad not found.": "विज्ञापन नहीं मिला।",
    "Ad title is required.": "विज्ञापन शीर्षक आवश्यक है।",
    "Cart payload cannot be empty.": "कार्ट खाली नहीं हो सकती।",
    "Chat not found.": "चैट नहीं मिली।",
    "Complaint message is required.": "शिकायत संदेश आवश्यक है।",
    "Email is already registered.": "यह ईमेल पहले से पंजीकृत है।",
    "Enter a valid customer mobile number.": "मान्य ग्राहक मोबाइल नंबर दर्ज करें।",
    "Enter at least one valid Tally code like ##3 or ##4.": "कम से कम एक मान्य Tally कोड दर्ज करें, जैसे ##3 या ##4।",
    "Invalid JSON body.": "अमान्य JSON डेटा।",
    "Login number and password are required.": "लॉगिन नंबर और पासवर्ड आवश्यक हैं।",
    "Management login required.": "प्रबंधन लॉगिन आवश्यक है।",
    "Message is required.": "संदेश आवश्यक है।",
    "No customer rows found. Import CSV/TSV or the exported .xls file.": "कोई ग्राहक पंक्ति नहीं मिली। CSV/TSV या निर्यात की गई .xls फ़ाइल आयात करें।",
    "Payload too large. Request blocked to prevent large-payload DoS.": "डेटा बहुत बड़ा है। सुरक्षा के लिए अनुरोध रोक दिया गया।",
    "Product not found.": "प्रोडक्ट नहीं मिला।",
    "Product payload criteria not met. Please fill all inputs.": "प्रोडक्ट जानकारी पूरी नहीं है। सभी फ़ील्ड भरें।",
    "Record not matched.": "रिकॉर्ड मेल नहीं खाता।",
    "Registration needs name, number, email and password.": "पंजीकरण के लिए नाम, नंबर, ईमेल और पासवर्ड आवश्यक हैं।",
    "Request URL is too large.": "अनुरोध URL बहुत बड़ा है।",
    "Synchronisation failed. Tally port is currently marked as unreachable.": "सिंक विफल हुआ। Tally पोर्ट अभी उपलब्ध नहीं है।",
    "This login number is already registered.": "यह लॉगिन नंबर पहले से पंजीकृत है।",
    "Weak credentials. Password must contain at least 8 characters.": "पासवर्ड कमजोर है। इसमें कम से कम 8 अक्षर होने चाहिए।",
    "WhatsApp API credentials are not configured.": "WhatsApp API विवरण कॉन्फ़िगर नहीं हैं।",
    "You cannot reply to this chat.": "आप इस चैट का उत्तर नहीं दे सकते।"
  },
  "gu": {
    "About": "અમારા વિશે",
    "Admin": "એડમિન",
    "Supreme": "સુપ્રીમ",
    "Help": "મદદ",
    "Orders": "ઓર્ડર",
    "Products": "પ્રોડક્ટ",
    "Home": "હોમ",
    "Search": "શોધ",
    "Cart": "કાર્ટ",
    "Company": "કંપની",
    "Contact": "સંપર્ક",
    "Edit": "ફેરફાર કરો",
    "Delete": "કાઢી નાખો",
    "Daily": "દૈનિક",
    "daily": "દૈનિક",
    "weekly": "સાપ્તાહિક",
    "yearly": "વાર્ષિક",
    "Filter": "ફિલ્ટર",
    "Fast": "ઝડપી",
    "Notice": "સૂચના",
    "Smart Saving": "સ્માર્ટ સેવિંગ",
    "Low stock": "ઓછો સ્ટોક",
    "No thanks": "ના, આભાર",
    "View cart →": "કાર્ટ જુઓ →",
    "Login": "લૉગિન",
    "Logout": "લૉગઆઉટ",
    "Register": "રજિસ્ટર",
    "All": "બધા",
    "Posted": "પોસ્ટ થયું",
    "Queued": "કતારમાં",
    "Email": "ઈમેલ",
    "Password": "પાસવર્ડ",
    "Price": "કિંમત",
    "Stock": "સ્ટોક",
    "Unit": "એકમ",
    "Description": "વર્ણન",
    "Title": "શીર્ષક",
    "Voucher": "વાઉચર",
    "Refresh": "રિફ્રેશ કરો",
    "Open login": "લૉગિન ખોલો",
    "Back home": "હોમ પર પાછા જાઓ",
    "Change language": "ભાષા બદલો",
    "Login / Register": "લૉગિન / રજિસ્ટર",
    "Store manager": "સ્ટોર મેનેજર",
    "Catalog control": "કેટલોગ નિયંત્રણ",
    "Add, edit and sync Tally product stock.": "પ્રોડક્ટ ઉમેરો, ફેરફાર કરો અને Tally સ્ટોક સિંક કરો.",
    "Add item": "વસ્તુ ઉમેરો",
    "Category button images": "કેટેગરી બટન ચિત્રો",
    "Add thumbnail image for each homepage category button. You can use ImageKit Public ID or a direct image path/URL.": "દરેક હોમપેજ કેટેગરી બટન માટે થંબનેલ ઉમેરો. તમે ImageKit Public ID અથવા સીધો ઇમેજ પાથ/URL વાપરી શકો છો.",
    "Save images": "ચિત્રો સેવ કરો",
    "Saving...": "સેવ થઈ રહ્યું છે...",
    "Search product, Tally name, item code...": "પ્રોડક્ટ, Tally નામ અથવા આઇટમ કોડ શોધો...",
    "All categories": "બધી કેટેગરી",
    "Default sorting": "મૂળ ક્રમ",
    "Date updated: newest": "અપડેટ તારીખ: નવું પહેલાં",
    "Date updated: oldest": "અપડેટ તારીખ: જૂનું પહેલાં",
    "Stock: high to low": "સ્ટોક: વધુથી ઓછો",
    "Stock: low to high": "સ્ટોક: ઓછાથી વધુ",
    "Price: high to low": "કિંમત: વધુથી ઓછી",
    "Price: low to high": "કિંમત: ઓછીથી વધુ",
    "No product found": "કોઈ પ્રોડક્ટ મળી નથી",
    "Change search or filters to see products.": "પ્રોડક્ટ જોવા માટે શોધ અથવા ફિલ્ટર બદલો.",
    "Thumbnail added": "થંબનેલ ઉમેરાયું",
    "HD image added": "HD ચિત્ર ઉમેરાયું",
    "Tally given name": "Tally દ્વારા આપેલું નામ",
    "Tally item code": "Tally આઇટમ કોડ",
    "Tally/Product name": "Tally/પ્રોડક્ટ નામ",
    "Client product name optional — this replaces Tally name on website": "ગ્રાહક પ્રોડક્ટ નામ વૈકલ્પિક — આ વેબસાઇટ પર Tally નામને બદલે દેખાશે",
    "Product image path/URL e.g. /product-images/oil-1l.jpg": "પ્રોડક્ટ ઇમેજ પાથ/URL, જેમ કે /product-images/oil-1l.jpg",
    "HD detail image optional e.g. /product-images/oil-1l-hd.webp": "HD વિગત ચિત્ર વૈકલ્પિક, જેમ કે /product-images/oil-1l-hd.webp",
    "ImageKit Public ID e.g. products/oil/fortune-sunflower-oil-1l": "ImageKit Public ID, જેમ કે products/oil/fortune-sunflower-oil-1l",
    "Image alt text e.g. Fortune Sunflower Oil 1L pouch": "ચિત્ર વિકલ્પ લખાણ, જેમ કે Fortune Sunflower Oil 1L pouch",
    "Pack sizes in grams e.g. 100, 250, 500, 1000": "ગ્રામમાં પેક સાઇઝ, જેમ કે 100, 250, 500, 1000",
    "Cost / purchase price": "ખર્ચ / ખરીદી કિંમત",
    "Final selling price in suggestion": "સૂચનમાં અંતિમ વેચાણ કિંમત",
    "Total discount distributed to cart": "કાર્ટમાં વહેંચાતું કુલ ડિસ્કાઉન્ટ",
    "Discount per cart product": "દરેક કાર્ટ પ્રોડક્ટ પર ડિસ્કાઉન્ટ",
    "Max cart products discounted": "ડિસ્કાઉન્ટ મેળવનાર મહત્તમ કાર્ટ પ્રોડક્ટ",
    "Minimum profit after cart discount": "કાર્ટ ડિસ્કાઉન્ટ પછી ન્યૂનતમ નફો",
    "Absolute minimum final price": "ચોક્કસ ન્યૂનતમ અંતિમ કિંમત",
    "Priority: higher shows first": "પ્રાથમિકતા: વધુ સંખ્યા પહેલાં દેખાશે",
    "Show in cart and checkout": "કાર્ટ અને ચેકઆઉટ બંનેમાં બતાવો",
    "Show only in cart review": "ફક્ત કાર્ટ સમીક્ષામાં બતાવો",
    "Show only in checkout": "ફક્ત ચેકઆઉટમાં બતાવો",
    "Require all entered trigger keywords/product IDs": "આપેલા બધા ટ્રિગર કીવર્ડ/પ્રોડક્ટ ID જરૂરી",
    "Show when any entered trigger matches": "કોઈપણ ટ્રિગર મેળ ખાતો હોય ત્યારે બતાવો",
    "Minimum cart product lines": "કાર્ટમાં ન્યૂનતમ પ્રોડક્ટ લાઇન",
    "Minimum cart value": "ન્યૂનતમ કાર્ટ કિંમત",
    "Show when cart contains names/keywords e.g. sugar, tea, bread": "કાર્ટમાં નામ/કીવર્ડ હોય ત્યારે બતાવો, જેમ કે sugar, tea, bread",
    "Optional exact related product IDs, comma separated": "સંબંધિત ચોક્કસ પ્રોડક્ટ ID વૈકલ્પિક, કોમા વડે અલગ",
    "Suggestion start date and time": "સૂચન શરૂ થવાની તારીખ અને સમય",
    "Suggestion end date and time": "સૂચન પૂર્ણ થવાની તારીખ અને સમય",
    "Show this product in Smart Saving suggestions": "આ પ્રોડક્ટને Smart Saving સૂચનોમાં બતાવો",
    "Stock edited here becomes Supreme/Admin stock and will be shown on home product cards. For fastest loading with premium quality: use a small WebP thumbnail for cards and an HD WebP/AVIF image for product detail.": "અહીં બદલાયેલ સ્ટોક Supreme/Admin સ્ટોક બનશે અને હોમ પ્રોડક્ટ કાર્ડ પર દેખાશે. ઝડપી અને ઉચ્ચ ગુણવત્તા માટે કાર્ડમાં નાનું WebP થંબનેલ અને વિગતમાં HD WebP/AVIF વાપરો.",
    "Admin access required": "એડમિન ઍક્સેસ જરૂરી",
    "Login with the admin account to manage stock, rates, orders and items.": "સ્ટોક, ભાવ, ઓર્ડર અને વસ્તુઓ સંચાલિત કરવા એડમિન એકાઉન્ટથી લૉગિન કરો.",
    "Filter admin products by category": "એડમિન પ્રોડક્ટને કેટેગરીથી ફિલ્ટર કરો",
    "Sort admin products": "એડમિન પ્રોડક્ટ ગોઠવો",
    "Refresh catalog": "કેટલોગ રિફ્રેશ કરો",
    "No Tally categories yet": "હજુ કોઈ Tally કેટેગરી નથી",
    "Ask Supreme to save Tally codes first, then add category thumbnails here.": "પહેલા Supreme દ્વારા Tally કોડ સેવ કરાવો, પછી અહીં કેટેગરી થંબનેલ ઉમેરો.",
    "Checking safe savings...": "સુરક્ષિત બચત તપાસાઈ રહી છે...",
    "Store-controlled rule. Customer behaviour is collected only for reports; it never changes price or activates offers automatically.": "આ નિયમ સ્ટોર દ્વારા નિયંત્રિત છે. ગ્રાહક વર્તન ફક્ત રિપોર્ટ માટે એકત્ર થાય છે; તે કિંમત બદલતું નથી અને ઓફર આપમેળે ચાલુ કરતું નથી.",
    "Smart Saving discount": "Smart Saving ડિસ્કાઉન્ટ",
    "Supreme access required": "Supreme ઍક્સેસ જરૂરી",
    "Login with the supreme account to view Tally, reports, ads and notifications.": "Tally, રિપોર્ટ, જાહેરાતો અને સૂચનાઓ જોવા Supreme એકાઉન્ટથી લૉગિન કરો.",
    "Tally connected": "Tally જોડાયેલ છે",
    "Tally offline": "Tally ઑફલાઇન છે",
    "Disconnect": "ડિસ્કનેક્ટ કરો",
    "Connect": "કનેક્ટ કરો",
    "Total sales": "કુલ વેચાણ",
    "Total orders": "કુલ ઓર્ડર",
    "Avg order": "સરેરાશ ઓર્ડર",
    "Customer data page": "ગ્રાહક ડેટા પેજ",
    "Daily revenue": "દૈનિક આવક",
    "Weekly revenue": "સાપ્તાહિક આવક",
    "Monthly revenue": "માસિક આવક",
    "Profit / order": "દર ઓર્ડર નફો",
    "Customer lifetime value": "ગ્રાહક જીવનકાળ કિંમત",
    "Peak order time": "સૌથી વધુ ઓર્ડરનો સમય",
    "Best category": "શ્રેષ્ઠ કેટેગરી",
    "Estimated profit": "અંદાજિત નફો",
    "Show all customer details": "બધા ગ્રાહક વિગત બતાવો",
    "Hide all customer details": "બધા ગ્રાહક વિગત છુપાવો",
    "Export Excel": "Excel નિકાસ કરો",
    "Import Excel / CSV": "Excel / CSV આયાત કરો",
    "Importing...": "આયાત થઈ રહ્યું છે...",
    "All customer numbers, emails, address & events": "બધા ગ્રાહક નંબર, ઈમેલ, સરનામું અને પ્રવૃત્તિઓ",
    "Refresh customers": "ગ્રાહકો રિફ્રેશ કરો",
    "Loading...": "લોડ થઈ રહ્યું છે...",
    "Total customers": "કુલ ગ્રાહકો",
    "Total events": "કુલ પ્રવૃત્તિઓ",
    "Top selling products": "સૌથી વધુ વેચાતા પ્રોડક્ટ",
    "Most profitable products": "સૌથી વધુ નફાવાળા પ્રોડક્ટ",
    "Fast-moving stock": "ઝડપથી વેચાતો સ્ટોક",
    "Slow-moving stock": "ધીમે વેચાતો સ્ટોક",
    "Searched but not purchased": "શોધ્યું પરંતુ ખરીદ્યું નહીં",
    "Cart abandoned products": "કાર્ટમાં છોડેલા પ્રોડક્ટ",
    "Repeat customers": "ફરી ખરીદતા ગ્રાહકો",
    "Best delivery areas": "શ્રેષ્ઠ ડિલિવરી વિસ્તાર",
    "Best category: Rice, Dal, Oil, Masala": "શ્રેષ્ઠ કેટેગરી: ચોખા, દાળ, તેલ, મસાલા",
    "Which discount gives real sales": "કયું ડિસ્કાઉન્ટ વાસ્તવિક વેચાણ આપે છે",
    "Dead stock": "ન વેચાતો સ્ટોક",
    "Expiry risk products": "સમાપ્તિ જોખમવાળા પ્રોડક્ટ",
    "No sales yet.": "હજુ કોઈ વેચાણ નથી.",
    "No profit data yet.": "હજુ નફાનો ડેટા નથી.",
    "No fast-moving stock yet.": "હજુ ઝડપથી વેચાતો સ્ટોક નથી.",
    "No slow stock data yet.": "હજુ ધીમા સ્ટોકનો ડેટા નથી.",
    "Tracking starts after this update.": "આ અપડેટ પછી ટ્રેકિંગ શરૂ થશે.",
    "Tracking starts after customers leave cart.": "ગ્રાહક કાર્ટ છોડે પછી ટ્રેકિંગ શરૂ થશે.",
    "No repeat customers yet.": "હજુ ફરી ખરીદતા ગ્રાહકો નથી.",
    "No area data yet.": "હજુ વિસ્તારનો ડેટા નથી.",
    "No category sales yet.": "હજુ કેટેગરી વેચાણ નથી.",
    "No discount sales yet.": "હજુ ડિસ્કાઉન્ટ વેચાણ નથી.",
    "No dead stock found.": "કોઈ ડેડ સ્ટોક મળ્યો નથી.",
    "No expiry risk found.": "કોઈ સમાપ્તિ જોખમ મળ્યું નથી.",
    "No customer details found.": "કોઈ ગ્રાહક વિગત મળી નથી.",
    "No events yet.": "હજુ કોઈ પ્રવૃત્તિ નથી.",
    "Tally product list codes": "Tally પ્રોડક્ટ યાદી કોડ",
    "Save list": "યાદી સેવ કરો",
    "Example: ##3, ##4": "ઉદાહરણ: ##3, ##4",
    "Secure sync Tally now": "Tally ને સુરક્ષિત રીતે હમણાં સિંક કરો",
    "Syncing...": "સિંક થઈ રહ્યું છે...",
    "High sales items": "વધુ વેચાણવાળી વસ્તુઓ",
    "Low sales items": "ઓછી વેચાણવાળી વસ્તુઓ",
    "Sales by time": "સમય મુજબ વેચાણ",
    "Sales by region": "વિસ્તાર મુજબ વેચાણ",
    "Home page ad": "હોમ પેજ જાહેરાત",
    "Cancel edit": "ફેરફાર રદ કરો",
    "Save ad": "જાહેરાત સેવ કરો",
    "Update ad": "જાહેરાત અપડેટ કરો",
    "Ad title": "જાહેરાત શીર્ષક",
    "Ad subtitle": "જાહેરાત ઉપશીર્ષક",
    "Optional link": "વૈકલ્પિક લિંક",
    "Active on homepage": "હોમપેજ પર સક્રિય",
    "Hidden from homepage": "હોમપેજથી છુપાયેલ",
    "Active": "સક્રિય",
    "Off": "બંધ",
    "Hide": "છુપાવો",
    "Show": "બતાવો",
    "No home page ads yet.": "હજુ કોઈ હોમ પેજ જાહેરાત નથી.",
    "Send notification": "સૂચના મોકલો",
    "Message to customers or one account": "ગ્રાહકો અથવા એક એકાઉન્ટ માટે સંદેશ",
    "Website marquee + device notification": "વેબસાઇટ પટ્ટી + ડિવાઇસ સૂચના",
    "WhatsApp to all login numbers": "બધા લૉગિન નંબરો પર WhatsApp",
    "SMS queue": "SMS કતાર",
    "All accounts": "બધા એકાઉન્ટ",
    "Customers only": "ફક્ત ગ્રાહકો",
    "Admins only": "ફક્ત એડમિન",
    "Single email": "એક ઈમેલ",
    "email or login number / WhatsApp number": "ઈમેલ અથવા લૉગિન નંબર / WhatsApp નંબર",
    "Website notification appears on homepage marquee and customer device notification after permission. WhatsApp sends to saved login numbers automatically when WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set; otherwise it is safely queued.": "વેબસાઇટ સૂચના હોમપેજ પટ્ટીમાં દેખાય છે અને પરવાનગી પછી ગ્રાહકના ડિવાઇસ પર પણ આવે છે. WHATSAPP_ACCESS_TOKEN અને WHATSAPP_PHONE_NUMBER_ID સેટ હોય ત્યારે WhatsApp સંદેશ સેવ નંબર પર આપમેળે મોકલાય છે; નહીં તો સુરક્ષિત કતારમાં રાખવામાં આવે છે.",
    "Supreme change notifications": "Supreme ફેરફાર સૂચનાઓ",
    "No change notifications today.": "આજે કોઈ ફેરફાર સૂચના નથી.",
    "Recent secure sync logs": "તાજેતરના સુરક્ષિત સિંક લોગ",
    "No sync logs yet.": "હજુ કોઈ સિંક લોગ નથી.",
    "Complaint chat": "ફરિયાદ ચેટ",
    "Daily grocery support": "દૈનિક કરિયાણા સહાય",
    "Get quick help and store updates.": "ઝડપી મદદ અને સ્ટોર અપડેટ મેળવો.",
    "Ask question in Help Chat": "મદદ ચેટમાં પ્રશ્ન પૂછો",
    "Contact support": "સહાયનો સંપર્ક કરો",
    "No complaint yet": "હજુ કોઈ ફરિયાદ નથી",
    "Please login so store team can reply to your complaint.": "કૃપા કરીને લૉગિન કરો જેથી સ્ટોર ટીમ તમારી ફરિયાદનો જવાબ આપી શકે.",
    "Login to send complaint": "ફરિયાદ મોકલવા લૉગિન કરો",
    "Mark resolved": "ઉકેલાયું તરીકે ચિહ્નિત કરો",
    "Write reply to customer...": "ગ્રાહકને જવાબ લખો...",
    "Write your complaint here...": "તમારી ફરિયાદ અહીં લખો...",
    "Send reply": "જવાબ મોકલો",
    "Send complaint": "ફરિયાદ મોકલો",
    "Send message": "સંદેશ મોકલો",
    "New complaint": "નવી ફરિયાદ",
    "Complaint subject e.g. Missing item": "ફરિયાદ વિષય, જેમ કે વસ્તુ ગાયબ",
    "About Amit RJ Mart": "Amit RJ Mart વિશે",
    "Fresh grocery delivery built for local families.": "સ્થાનિક પરિવારો માટે તાજી કરિયાણા ડિલિવરી.",
    "Trusted since 2026": "2026 થી વિશ્વસનીય",
    "Local delivery": "સ્થાનિક ડિલિવરી",
    "10AM – 7PM · Daily": "સવારે 10 – સાંજે 7 · દરરોજ",
    "10AM – 7PM": "સવારે 10 – સાંજે 7",
    "Why Choose Us": "અમને કેમ પસંદ કરો",
    "How It Works": "આ કેવી રીતે કામ કરે છે",
    "Testimonials / Help": "પ્રશંસા / મદદ",
    "Careers / Contact": "કારકિર્દી / સંપર્ક",
    "Connect with us": "અમારી સાથે જોડાઓ",
    "Made with ❤️ for local grocery customers.": "સ્થાનિક કરિયાણા ગ્રાહકો માટે ❤️થી બનાવ્યું.",
    "© 2026 Amit RJ Mart. All rights reserved.": "© 2026 Amit RJ Mart. બધા અધિકારો સુરક્ષિત.",
    "Silvassa, Dadra and Nagar Haveli, India": "સિલવાસા, દાદરા અને નગર હવેલી, ભારત",
    "Vapi nearby delivery support": "વાપી આસપાસ ડિલિવરી સહાય",
    "Shop now": "હમણાં ખરીદો",
    "Select pack size": "પેક સાઇઝ પસંદ કરો",
    "Scan & pay": "સ્કેન કરો અને ચૂકવો",
    "Payment audit": "ચુકવણી તપાસ",
    "Replace placeholder UPI ID in .env before taking real payments.": "વાસ્તવિક ચુકવણી લેતા પહેલાં .env માં તાત્કાલિક UPI ID બદલો.",
    "Tally is offline. Orders will queue safely until connection is restored.": "Tally ઑફલાઇન છે. કનેક્શન પાછું આવે ત્યાં સુધી ઓર્ડર સુરક્ષિત કતારમાં રહેશે.",
    "No internet": "ઇન્ટરનેટ નથી",
    "Your cart is saved.": "તમારી કાર્ટ સેવ છે.",
    "When internet returns, refresh price and stock before placing order.": "ઇન્ટરનેટ આવે ત્યારે ઓર્ડર પહેલાં કિંમત અને સ્ટોક રિફ્રેશ કરો.",
    "Saved locally": "સ્થાનિક રીતે સેવ",
    "Area optional e.g. Silvassa / Vapi": "વિસ્તાર વૈકલ્પિક, જેમ કે Silvassa / Vapi",
    "House / flat number, street, society, area, landmark": "ઘર / ફ્લેટ નંબર, રસ્તો, સોસાયટી, વિસ્તાર, લેન્ડમાર્ક",
    "Delivery address is required before placing order.": "ઓર્ડર કરતાં પહેલાં ડિલિવરી સરનામું જરૂરી છે.",
    "This address will be saved for your next order.": "આ સરનામું તમારા આગલા ઓર્ડર માટે સેવ થશે.",
    "High to low": "વધુથી ઓછું",
    "Low to high": "ઓછાથી વધુ",
    "Popularity": "લોકપ્રિયતા",
    "Less popular": "ઓછું લોકપ્રિય",
    "Mobile number / login number": "મોબાઇલ નંબર / લૉગિન નંબર",
    "Name / number / email": "નામ / નંબર / ઈમેલ",
    "Help chat": "મદદ ચેટ",
    "Facebook": "ફેસબુક",
    "Instagram": "ઇન્સ્ટાગ્રામ",
    "WhatsApp": "વોટ્સએપ",
    "Amit RJ Mart home": "Amit RJ Mart હોમ",
    "Amit RJ Mart RJ Group logo": "Amit RJ Mart RJ Group લોગો",
    "Category button images saved.": "કેટેગરી બટન ચિત્રો સેવ થયા.",
    "Device notification permission was not allowed.": "ડિવાઇસ સૂચનાની પરવાનગી મળી નથી.",
    "Device notifications enabled for Amit RJ Mart.": "Amit RJ Mart માટે ડિવાઇસ સૂચનાઓ ચાલુ છે.",
    "Enter at least one code like ##3 or ##4.": "ઓછામાં ઓછો એક કોડ દાખલ કરો, જેમ કે ##3 અથવા ##4.",
    "Home page ad deleted.": "હોમ પેજ જાહેરાત કાઢી નાખી.",
    "Please add complete delivery address with house number, area and landmark.": "ઘર નંબર, વિસ્તાર અને લેન્ડમાર્ક સાથે સંપૂર્ણ ડિલિવરી સરનામું ઉમેરો.",
    "Set your real UPI QR first in .env as VITE_UPI_BASE_URI=upi://pay?pa=...&tr=...": "પહેલા .env માં VITE_UPI_BASE_URI=upi://pay?pa=...&tr=... તરીકે વાસ્તવિક UPI QR સેટ કરો.",
    "This browser does not support website notifications.": "આ બ્રાઉઝર વેબસાઇટ સૂચનાઓને સપોર્ટ કરતું નથી.",
    "Voice search is not supported in this browser. Use Chrome for best result.": "આ બ્રાઉઝર વોઇસ શોધને સપોર્ટ કરતું નથી. શ્રેષ્ઠ પરિણામ માટે Chrome વાપરો.",
    "Card payment has been removed. Please select UPI or Card.": "કાર્ડ ચુકવણી ઉપલબ્ધ છે. UPI અથવા કાર્ડ પસંદ કરો.",
    "Delivery address is required. Add house number, area and landmark.": "ડિલિવરી સરનામું જરૂરી છે. ઘર નંબર, વિસ્તાર અને લેન્ડમાર્ક ઉમેરો.",
    "Invalid request shape.": "અમાન્ય વિનંતી રચના.",
    "Replay request blocked. This nonce was already used.": "ફરી મોકલાયેલી વિનંતી રોકાઈ. આ nonce પહેલેથી વપરાયેલ છે.",
    "Filter products": "પ્રોડક્ટ ફિલ્ટર કરો",
    "No hourly sales yet.": "હજુ કલાકવાર વેચાણ નથી.",
    "No low-sales data yet.": "હજુ ઓછા વેચાણનો ડેટા નથી.",
    "Delete this home page ad?": "શું આ હોમ પેજ જાહેરાત કાઢી નાખવી છે?",
    "Access Denied. Cryptographic Session Invalid or Expired.": "ઍક્સેસ નકારી. સુરક્ષિત સત્ર અમાન્ય છે અથવા સમાપ્ત થઈ ગયું છે.",
    "Access denied. Name, number, or email was not found.": "ઍક્સેસ નકારી. નામ, નંબર અથવા ઈમેલ મળ્યો નથી.",
    "Access denied. Wrong password.": "ઍક્સેસ નકારી. પાસવર્ડ ખોટો છે.",
    "Ad not found.": "જાહેરાત મળી નથી.",
    "Ad title is required.": "જાહેરાત શીર્ષક જરૂરી છે.",
    "Cart payload cannot be empty.": "કાર્ટ ખાલી હોઈ શકતી નથી.",
    "Chat not found.": "ચેટ મળી નથી.",
    "Complaint message is required.": "ફરિયાદ સંદેશ જરૂરી છે.",
    "Email is already registered.": "આ ઈમેલ પહેલેથી નોંધાયેલ છે.",
    "Enter a valid customer mobile number.": "માન્ય ગ્રાહક મોબાઇલ નંબર દાખલ કરો.",
    "Enter at least one valid Tally code like ##3 or ##4.": "ઓછામાં ઓછો એક માન્ય Tally કોડ દાખલ કરો, જેમ કે ##3 અથવા ##4.",
    "Invalid JSON body.": "અમાન્ય JSON ડેટા.",
    "Login number and password are required.": "લૉગિન નંબર અને પાસવર્ડ જરૂરી છે.",
    "Management login required.": "મેનેજમેન્ટ લૉગિન જરૂરી છે.",
    "Message is required.": "સંદેશ જરૂરી છે.",
    "No customer rows found. Import CSV/TSV or the exported .xls file.": "કોઈ ગ્રાહક પંક્તિ મળી નથી. CSV/TSV અથવા નિકાસ કરેલી .xls ફાઇલ આયાત કરો.",
    "Payload too large. Request blocked to prevent large-payload DoS.": "ડેટા બહુ મોટો છે. સુરક્ષા માટે વિનંતી રોકવામાં આવી.",
    "Product not found.": "પ્રોડક્ટ મળી નથી.",
    "Product payload criteria not met. Please fill all inputs.": "પ્રોડક્ટ માહિતી સંપૂર્ણ નથી. બધા ફીલ્ડ भरो.",
    "Record not matched.": "રેકોર્ડ મેળ ખાતો નથી.",
    "Registration needs name, number, email and password.": "નોંધણી માટે નામ, નંબર, ઈમેલ અને પાસવર્ડ જરૂરી છે.",
    "Request URL is too large.": "વિનંતી URL બહુ મોટું છે.",
    "Synchronisation failed. Tally port is currently marked as unreachable.": "સિંક નિષ્ફળ થયું. Tally પોર્ટ હાલમાં ઉપલબ્ધ નથી.",
    "This login number is already registered.": "આ લૉગિન નંબર પહેલેથી નોંધાયેલ છે.",
    "Weak credentials. Password must contain at least 8 characters.": "પાસવર્ડ નબળો છે. તેમાં ઓછામાં ઓછા 8 અક્ષર હોવા જોઈએ.",
    "WhatsApp API credentials are not configured.": "WhatsApp API વિગતો કન્ફિગર થયેલી નથી.",
    "You cannot reply to this chat.": "તમે આ ચેટનો જવાબ આપી શકતા નથી."
  }
};

Object.assign(fullSiteTranslations.hi, {
  "View cart →": "कार्ट देखें →",
  "Refresh catalog": "प्रोडक्ट सूची अपडेट करें",
  "Audio guide on": "आवाज़ सहायता चालू",
  "Audio guide off": "आवाज़ सहायता बंद",
  "Voice help enabled": "आवाज़ सहायता चालू है",
  "Voice help disabled": "आवाज़ सहायता बंद है",
  "Help chat": "मदद के लिए चैट",
  "Change language": "भाषा बदलें",
  "Logout": "लॉगआउट करें",
  "Low stock": "स्टॉक कम है",
  "Admin can manage these pack sizes. Price is calculated from 1kg rate.": "इन पैक आकारों को एडमिन बदल सकता है। कीमत 1 किलो की दर के आधार पर निकाली जाती है।",
  "No thanks": "नहीं, धन्यवाद",
  "Smart Saving": "स्मार्ट बचत",
  "Delivery address is required before placing order.": "ऑर्डर करने से पहले पूरा डिलीवरी पता लिखना ज़रूरी है।",
  "This address will be saved for your next order.": "यह पता आपके अगले ऑर्डर के लिए सुरक्षित रहेगा।",
  "House / flat number, street, society, area, landmark": "घर या फ्लैट नंबर, गली, सोसायटी, इलाका और नज़दीकी पहचान",
  "Area optional e.g. Silvassa / Vapi": "इलाका वैकल्पिक, जैसे सिलवासा या वापी",
  "Add item": "नया प्रोडक्ट जोड़ें",
  "Category button images": "श्रेणी बटन की तस्वीरें",
  "Save images": "तस्वीरें सेव करें",
  "Search product, Tally name, item code...": "प्रोडक्ट, Tally नाम या आइटम कोड खोजें...",
  "No product found": "कोई प्रोडक्ट नहीं मिला",
  "Change search or filters to see products.": "दूसरा नाम खोजें या फ़िल्टर बदलें।",
  "Open login": "लॉगिन खोलें",
  "Login with the admin account to manage stock, rates, orders and items.": "स्टॉक, कीमत, ऑर्डर और प्रोडक्ट सँभालने के लिए एडमिन खाते से लॉगिन करें।",
  "Store manager": "स्टोर प्रबंधन",
  "Catalog control": "प्रोडक्ट सूची प्रबंधन",
  "Add, edit and sync Tally product stock.": "प्रोडक्ट जोड़ें, बदलाव करें और Tally स्टॉक सिंक करें।",
  "Products": "प्रोडक्ट",
  "Orders": "ऑर्डर",
  "All categories": "सभी श्रेणियाँ",
  "Default sorting": "सामान्य क्रम",
  "Stock: high to low": "स्टॉक: अधिक से कम",
  "Stock: low to high": "स्टॉक: कम से अधिक",
  "Price: high to low": "कीमत: अधिक से कम",
  "Price: low to high": "कीमत: कम से अधिक",
  "Edit product": "प्रोडक्ट में बदलाव करें",
  "Add product": "नया प्रोडक्ट जोड़ें",
  "Save changes": "बदलाव सेव करें",
  "Bulk pack price for the selected Goni size.": "चुने गए गोणी आकार की अंतिम कीमत।",
  "Final price for the selected pack size.": "चुने गए पैक आकार की अंतिम कीमत।",
  "Order sound on": "ऑर्डर की आवाज़ चालू",
  "Enable order sound": "ऑर्डर की आवाज़ चालू करें",
  "Order sound off": "ऑर्डर की आवाज़ बंद",
  "New order received": "नया ऑर्डर आया है",
  "New orders received": "नए ऑर्डर आए हैं",
  "Open orders": "ऑर्डर खोलें",
  "Order alerts are enabled.": "ऑर्डर अलर्ट चालू हैं।",
  "Order alerts are disabled.": "ऑर्डर अलर्ट बंद हैं।",
  "Your browser blocked the ringtone. Tap Enable order sound once.": "ब्राउज़र ने रिंगटोन रोक दी। एक बार ऑर्डर की आवाज़ चालू करें दबाएँ।",
  "Customer": "ग्राहक",
  "Items": "सामान",
  "New order": "नया ऑर्डर",
  "Website Items": "वेबसाइट आइटम",
  "Load groups from Tally": "Tally से समूह लोड करें",
  "Reading Tally...": "Tally पढ़ा जा रहा है...",
  "Save Website Items": "वेबसाइट आइटम सेव करें",
  "Tally root stock group": "Tally का मुख्य स्टॉक समूह",
  "Root stock group in Tally": "Tally का मुख्य स्टॉक समूह",
  "Products from this Tally group will appear on the website": "इस Tally समूह के प्रोडक्ट वेबसाइट पर दिखाई देंगे",
  "Not shown on website": "वेबसाइट पर नहीं दिखेगा",
  "Website Items category": "वेबसाइट आइटम श्रेणी",
  "No website categories yet": "अभी कोई वेबसाइट श्रेणी नहीं है",
  "Select at least one subgroup inside Website Items.": "वेबसाइट आइटम के अंदर कम से कम एक समूह चुनें।",
  "Show Goni option for this product": "इस प्रोडक्ट के लिए बोरी विकल्प दिखाएँ",
  "Goni size in kg": "बोरी का वजन किलो में",
  "Tally G discount": "Tally का G डिस्काउंट",
  "Not found": "नहीं मिला",
  "Pack sizes in grams e.g. 100, 250, 500, 1000": "पैक वजन ग्राम में, जैसे 100, 250, 500, 1000",
  "Select pack size": "पैक का वजन चुनें",
  "Required order alerts active": "ज़रूरी ऑर्डर अलर्ट चालू हैं",
  "Enable required order sound": "ज़रूरी ऑर्डर आवाज़ चालू करें",
  "Order notifications are compulsory for admin staff.": "एडमिन स्टाफ के लिए ऑर्डर सूचनाएँ अनिवार्य हैं।",
  "Snooze 5 min": "5 मिनट के लिए रोकें",
  "Order taken": "ऑर्डर स्वीकार किया",
  "Order shipped": "ऑर्डर भेज दिया",
  "Order received": "ऑर्डर मिल गया",
  "Order placed": "ऑर्डर किया गया",
  "Awaiting store action": "स्टोर की कार्रवाई का इंतज़ार",
  "Open order": "ऑर्डर खोलें",
  "Order operations": "ऑर्डर संचालन",
  "Attention needed": "ध्यान आवश्यक",
  "Snoozed": "रोककर रखा गया",
  "Unseen": "नहीं देखा गया",
  "Average take time": "औसत स्वीकार समय",
  "Average delivery time": "औसत डिलीवरी समय",
  "My orders": "मेरे ऑर्डर",
  "All orders": "सभी ऑर्डर",
  "Order progress": "ऑर्डर की प्रगति",
  "Delivery address": "डिलीवरी पता",
  "Payment method": "भुगतान का तरीका",
  "Waiting": "प्रतीक्षा में",
  "Completed": "पूरा हुआ",
  "Status update saved": "स्थिति अपडेट सेव हुई",
  "Reminder snoozed": "रिमाइंडर रोक दिया गया",
  "Required alerts need one browser click before sound can play.": "आवाज़ चलने से पहले ब्राउज़र में एक बार क्लिक करना ज़रूरी है।",
  "1. Order taken": "1. ऑर्डर स्वीकार किया",
  "2. Order shipped": "2. ऑर्डर भेज दिया",
  "3. Order received": "3. ऑर्डर मिल गया",
  "Live order report": "लाइव ऑर्डर रिपोर्ट",
  "Total orders": "कुल ऑर्डर",
  "Stored in database": "डेटाबेस में सुरक्षित",
  "Returns after snooze": "रोकने का समय पूरा होने पर फिर दिखेगा",
  "The store has received your order.": "स्टोर को आपका ऑर्डर मिल गया है।",
  "Store staff accepted and started preparing it.": "स्टोर स्टाफ ने ऑर्डर स्वीकार करके तैयारी शुरू कर दी है।",
  "Your order is out for delivery.": "आपका ऑर्डर डिलीवरी के लिए निकल गया है।",
  "The order was delivered successfully.": "ऑर्डर सफलतापूर्वक डिलीवर हो गया।",
  "Expected in 24–48 hours": "24–48 घंटे में अपेक्षित",
  "Arriving soon": "जल्द पहुँच रहा है",
  "Delivered": "डिलीवर हो गया",
  "Snoozed until": "यहाँ तक रोका गया",
  "Synced to Tally": "Tally से सिंक हुआ",
  "Queued for Tally": "Tally के लिए कतार में",
  "System controls": "सिस्टम नियंत्रण",
  "Website and automatic sync": "वेबसाइट और ऑटोमैटिक सिंक",
  "Website stopped": "वेबसाइट बंद है",
  "Website live": "वेबसाइट चालू है",
  "Automatic Tally sync": "ऑटोमैटिक Tally सिंक",
  "Save sync time": "सिंक समय सेव करें",
  "Website maintenance": "वेबसाइट रखरखाव",
  "Turn on maintenance": "रखरखाव चालू करें",
  "Turn off maintenance": "रखरखाव बंद करें",
  "Website under maintenance": "वेबसाइट पर रखरखाव चल रहा है",
  "We’ll be back shortly.": "हम जल्द वापस आएँगे।",
  "Supreme login": "सुप्रीम लॉगिन",
  "Check again": "फिर से जाँचें",
  "Invoice PDF design": "इनवॉइस PDF डिज़ाइन",
  "Business name": "व्यवसाय का नाम",
  "Invoice heading": "इनवॉइस शीर्षक",
  "Invoice number prefix": "इनवॉइस नंबर उपसर्ग",
  "GST number": "GST नंबर",
  "Business address": "व्यवसाय का पता",
  "Invoice terms": "इनवॉइस शर्तें",
  "Return / replacement policy": "वापसी / बदलने की नीति",
  "Download invoice PDF": "इनवॉइस PDF डाउनलोड करें",
  "Preparing invoice...": "इनवॉइस तैयार हो रहा है...",
  "Save invoice layout": "इनवॉइस डिज़ाइन सेव करें",
  "Sample PDF": "नमूना PDF",
  "Address section": "पता अनुभाग",
  "Add house number or landmark.": "घर नंबर या नज़दीकी पहचान जोड़ें।",
  "Only orders within 5 km of the store in Silvassa will be accepted.": "सिलवासा में स्टोर से 5 किमी के भीतर के ऑर्डर ही स्वीकार होंगे।",
  "I confirm that this delivery address is within 5 km of the store.": "मैं पुष्टि करता/करती हूँ कि यह डिलीवरी पता स्टोर से 5 किमी के भीतर है।"
});

Object.assign(fullSiteTranslations.gu, {
  "View cart →": "કાર્ટ જુઓ →",
  "Refresh catalog": "પ્રોડક્ટ યાદી અપડેટ કરો",
  "Audio guide on": "અવાજ સહાય ચાલુ",
  "Audio guide off": "અવાજ સહાય બંધ",
  "Voice help enabled": "અવાજ સહાય ચાલુ છે",
  "Voice help disabled": "અવાજ સહાય બંધ છે",
  "Help chat": "મદદ માટે ચેટ",
  "Change language": "ભાષા બદલો",
  "Logout": "લૉગઆઉટ કરો",
  "Low stock": "સ્ટોક ઓછો છે",
  "Admin can manage these pack sizes. Price is calculated from 1kg rate.": "આ પેકના કદ એડમિન બદલી શકે છે. કિંમત 1 કિલોના દર પરથી ગણાય છે.",
  "No thanks": "ના, આભાર",
  "Smart Saving": "સ્માર્ટ બચત",
  "Delivery address is required before placing order.": "ઓર્ડર કરતાં પહેલાં સંપૂર્ણ ડિલિવરી સરનામું લખવું જરૂરી છે.",
  "This address will be saved for your next order.": "આ સરનામું તમારા આગામી ઓર્ડર માટે સાચવવામાં આવશે.",
  "House / flat number, street, society, area, landmark": "ઘર અથવા ફ્લેટ નંબર, ગલી, સોસાયટી, વિસ્તાર અને નજીકનું નિશાન",
  "Area optional e.g. Silvassa / Vapi": "વિસ્તાર વૈકલ્પિક, જેમ કે સિલવાસા અથવા વાપી",
  "Add item": "નવી પ્રોડક્ટ ઉમેરો",
  "Category button images": "કેટેગરી બટનની તસવીરો",
  "Save images": "તસવીરો સેવ કરો",
  "Search product, Tally name, item code...": "પ્રોડક્ટ, Tally નામ અથવા આઇટમ કોડ શોધો...",
  "No product found": "કોઈ પ્રોડક્ટ મળી નથી",
  "Change search or filters to see products.": "બીજું નામ શોધો અથવા ફિલ્ટર બદલો.",
  "Open login": "લૉગિન ખોલો",
  "Login with the admin account to manage stock, rates, orders and items.": "સ્ટોક, ભાવ, ઓર્ડર અને પ્રોડક્ટ સંભાળવા એડમિન એકાઉન્ટથી લૉગિન કરો.",
  "Store manager": "સ્ટોર સંચાલન",
  "Catalog control": "પ્રોડક્ટ યાદી સંચાલન",
  "Add, edit and sync Tally product stock.": "પ્રોડક્ટ ઉમેરો, ફેરફાર કરો અને Tally સ્ટોક સિંક કરો.",
  "Products": "પ્રોડક્ટ",
  "Orders": "ઓર્ડર",
  "All categories": "બધી કેટેગરી",
  "Default sorting": "સામાન્ય ક્રમ",
  "Stock: high to low": "સ્ટોક: વધુથી ઓછો",
  "Stock: low to high": "સ્ટોક: ઓછાથી વધુ",
  "Price: high to low": "કિંમત: વધુથી ઓછી",
  "Price: low to high": "કિંમત: ઓછીથી વધુ",
  "Edit product": "પ્રોડક્ટમાં ફેરફાર કરો",
  "Add product": "નવી પ્રોડક્ટ ઉમેરો",
  "Save changes": "ફેરફાર સેવ કરો",
  "Bulk pack price for the selected Goni size.": "પસંદ કરેલા ગોણી કદની અંતિમ કિંમત.",
  "Final price for the selected pack size.": "પસંદ કરેલા પેક કદની અંતિમ કિંમત.",
  "Order sound on": "ઓર્ડરની અવાજ ચાલુ",
  "Enable order sound": "ઓર્ડરની અવાજ ચાલુ કરો",
  "Order sound off": "ઓર્ડરની અવાજ બંધ",
  "New order received": "નવો ઓર્ડર આવ્યો છે",
  "New orders received": "નવા ઓર્ડર આવ્યા છે",
  "Open orders": "ઓર્ડર ખોલો",
  "Order alerts are enabled.": "ઓર્ડર એલર્ટ ચાલુ છે.",
  "Order alerts are disabled.": "ઓર્ડર એલર્ટ બંધ છે.",
  "Your browser blocked the ringtone. Tap Enable order sound once.": "બ્રાઉઝરે રિંગટોન રોકી. એક વાર ઓર્ડરની અવાજ ચાલુ કરો દબાવો.",
  "Customer": "ગ્રાહક",
  "Items": "વસ્તુઓ",
  "New order": "નવો ઓર્ડર",
  "Website Items": "વેબસાઇટ વસ્તુઓ",
  "Load groups from Tally": "Tallyમાંથી જૂથ લોડ કરો",
  "Reading Tally...": "Tally વાંચી રહ્યા છીએ...",
  "Save Website Items": "વેબસાઇટ વસ્તુઓ સેવ કરો",
  "Tally root stock group": "Tallyનું મુખ્ય સ્ટોક જૂથ",
  "Root stock group in Tally": "Tallyનું મુખ્ય સ્ટોક જૂથ",
  "Products from this Tally group will appear on the website": "આ Tally જૂથની પ્રોડક્ટ વેબસાઇટ પર દેખાશે",
  "Not shown on website": "વેબસાઇટ પર નહીં દેખાય",
  "Website Items category": "વેબસાઇટ વસ્તુઓની કેટેગરી",
  "No website categories yet": "હજુ કોઈ વેબસાઇટ કેટેગરી નથી",
  "Select at least one subgroup inside Website Items.": "વેબસાઇટ વસ્તુઓની અંદર ઓછામાં ઓછું એક જૂથ પસંદ કરો.",
  "Show Goni option for this product": "આ પ્રોડક્ટ માટે ગૂણી વિકલ્પ બતાવો",
  "Goni size in kg": "ગૂણીનું વજન કિલોમાં",
  "Tally G discount": "Tallyનું G ડિસ્કાઉન્ટ",
  "Not found": "મળ્યું નથી",
  "Pack sizes in grams e.g. 100, 250, 500, 1000": "પેકનું વજન ગ્રામમાં, જેમ કે 100, 250, 500, 1000",
  "Select pack size": "પેકનું વજન પસંદ કરો",
  "Required order alerts active": "જરૂરી ઓર્ડર એલર્ટ ચાલુ છે",
  "Enable required order sound": "જરૂરી ઓર્ડર અવાજ ચાલુ કરો",
  "Order notifications are compulsory for admin staff.": "એડમિન સ્ટાફ માટે ઓર્ડર સૂચનાઓ ફરજિયાત છે.",
  "Snooze 5 min": "5 મિનિટ માટે મુલતવી રાખો",
  "Order taken": "ઓર્ડર સ્વીકાર્યો",
  "Order shipped": "ઓર્ડર મોકલ્યો",
  "Order received": "ઓર્ડર મળી ગયો",
  "Order placed": "ઓર્ડર કરવામાં આવ્યો",
  "Awaiting store action": "સ્ટોરની કાર્યવાહી માટે રાહ",
  "Open order": "ઓર્ડર ખોલો",
  "Order operations": "ઓર્ડર સંચાલન",
  "Attention needed": "ધ્યાન જરૂરી",
  "Snoozed": "મુલતવી",
  "Unseen": "ન જોયેલ",
  "Average take time": "સરેરાશ સ્વીકાર સમય",
  "Average delivery time": "સરેરાશ ડિલિવરી સમય",
  "My orders": "મારા ઓર્ડર",
  "All orders": "બધા ઓર્ડર",
  "Order progress": "ઓર્ડરની પ્રગતિ",
  "Delivery address": "ડિલિવરી સરનામું",
  "Payment method": "ચુકવણી પદ્ધતિ",
  "Waiting": "રાહમાં",
  "Completed": "પૂર્ણ",
  "Status update saved": "સ્થિતિ અપડેટ સેવ થઈ",
  "Reminder snoozed": "રિમાઇન્ડર મુલતવી રાખ્યું",
  "Required alerts need one browser click before sound can play.": "અવાજ વગાડવા પહેલાં બ્રાઉઝરમાં એક વાર ક્લિક કરવું જરૂરી છે.",
  "1. Order taken": "1. ઓર્ડર સ્વીકાર્યો",
  "2. Order shipped": "2. ઓર્ડર મોકલ્યો",
  "3. Order received": "3. ઓર્ડર મળી ગયો",
  "Live order report": "લાઇવ ઓર્ડર રિપોર્ટ",
  "Total orders": "કુલ ઓર્ડર",
  "Stored in database": "ડેટાબેઝમાં સાચવેલ",
  "Returns after snooze": "મુલતવી સમય પછી ફરી દેખાશે",
  "The store has received your order.": "સ્ટોરને તમારો ઓર્ડર મળી ગયો છે.",
  "Store staff accepted and started preparing it.": "સ્ટોર સ્ટાફે ઓર્ડર સ્વીકારી તૈયારી શરૂ કરી છે.",
  "Your order is out for delivery.": "તમારો ઓર્ડર ડિલિવરી માટે નીકળી ગયો છે.",
  "The order was delivered successfully.": "ઓર્ડર સફળતાપૂર્વક ડિલિવર થયો છે.",
  "Expected in 24–48 hours": "24–48 કલાકમાં અપેક્ષિત",
  "Arriving soon": "થોડા સમયમાં પહોંચશે",
  "Delivered": "ડિલિવર થયું",
  "Snoozed until": "અહીં સુધી મુલતવી",
  "Synced to Tally": "Tally સાથે સિંક થયું",
  "Queued for Tally": "Tally માટે કતારમાં"
});

type FullSiteTranslationRule = {
  pattern: RegExp;
  translate: (match: RegExpMatchArray) => string;
};

const fullSiteTranslationRules: Record<FullSiteTranslationLanguage, FullSiteTranslationRule[]> = {
  hi: [
    { pattern: /^(\d+) records$/i, translate: (m) => `${m[1]} रिकॉर्ड` },
    { pattern: /^(\d+) min waiting$/i, translate: (m) => `${m[1]} मिनट से प्रतीक्षा` },
    { pattern: /^(\d+(?:\.\d+)?) min average$/i, translate: (m) => `${m[1]} मिनट औसत` },
    { pattern: /^(\d+(?:\.\d+)?) min delivery$/i, translate: (m) => `${m[1]} मिनट डिलीवरी` },
    { pattern: /^(\d+) Unseen$/i, translate: (m) => `${m[1]} नहीं देखे गए` },
    { pattern: /^(\d+) items available$/i, translate: (m) => `${m[1]} आइटम उपलब्ध` },
    { pattern: /^(\d+) products shown · Out of stock stays at bottom$/i, translate: (m) => `${m[1]} प्रोडक्ट दिख रहे हैं · स्टॉक खत्म वाले नीचे हैं` },
    { pattern: /^Stock:\s*(.+)$/i, translate: (m) => `स्टॉक: ${m[1]}` },
    { pattern: /^Updated:\s*(.+)$/i, translate: (m) => `अपडेट: ${m[1]}` },
    { pattern: /^Group:\s*(.+)$/i, translate: (m) => `समूह: ${m[1]}` },
    { pattern: /^Tally name:\s*(.+)$/i, translate: (m) => `Tally नाम: ${m[1]}` },
    { pattern: /^Client name:\s*(.+)$/i, translate: (m) => `ग्राहक नाम: ${m[1]}` },
    { pattern: /^ImageKit ID:\s*(.+)$/i, translate: (m) => `ImageKit ID: ${m[1]}` },
    { pattern: /^Pack options:\s*(.+)$/i, translate: (m) => `पैक विकल्प: ${m[1]}` },
    { pattern: /^Heard:\s*(.+)$/i, translate: (m) => `सुना गया: ${m[1]}` },
    { pattern: /^Add (\d+)$/i, translate: (m) => `जोड़ें ${m[1]}` },
    { pattern: /^Only (\d+) left$/i, translate: (m) => `केवल ${m[1]} बाकी` },
    { pattern: /^(\d+) qty • (.+)$/i, translate: (m) => `${m[1]} मात्रा • ${m[2]}` },
    { pattern: /^(\d+) orders • (.+)$/i, translate: (m) => `${m[1]} ऑर्डर • ${m[2]}` },
    { pattern: /^(\d+) sold • (\d+) stock$/i, translate: (m) => `${m[1]} बिके • ${m[2]} स्टॉक` },
    { pattern: /^(\d+) searches • (\d+) results$/i, translate: (m) => `${m[1]} खोज • ${m[2]} परिणाम` },
    { pattern: /^(\d+) stock • 0 sold$/i, translate: (m) => `${m[1]} स्टॉक • 0 बिक्री` },
    { pattern: /^(\d+) products?$/i, translate: (m) => `${m[1]} प्रोडक्ट` },
    { pattern: /^(\d+) items?$/i, translate: (m) => `${m[1]} आइटम` },
    { pattern: /^(\d+) events?$/i, translate: (m) => `${m[1]} गतिविधियाँ` },
    { pattern: /^(\d+) customers?$/i, translate: (m) => `${m[1]} ग्राहक` },
    { pattern: /^(.+) • Stock:\s*(.+)$/i, translate: (m) => `${m[1]} • स्टॉक: ${m[2]}` },
    { pattern: /^If you add (.+), get (.+)$/i, translate: (m) => `यदि आप ${m[1]} जोड़ते हैं, तो ${m[2]} पाएँ` },
    { pattern: /^(.+) off on each of (\d+) cart products$/i, translate: (m) => `${m[2]} कार्ट प्रोडक्ट में प्रत्येक पर ${m[1]} छूट` },
    { pattern: /^(.+) distributed across (\d+) cart products$/i, translate: (m) => `${m[1]} छूट ${m[2]} कार्ट प्रोडक्ट में बाँटी गई` },
    { pattern: /^(.+) stays at your final store price\.$/i, translate: (m) => `${m[1]} आपकी अंतिम स्टोर कीमत पर रहेगा।` },
    { pattern: /^Total after adding (.+)$/i, translate: (m) => `${m[1]} जोड़ने के बाद कुल` },
    { pattern: /^Add (.+) & apply (.+) saving$/i, translate: (m) => `${m[1]} जोड़ें और ${m[2]} बचत लागू करें` },
    { pattern: /^Category name required before sync for:\s*(.+)$/i, translate: (m) => `सिंक से पहले इन कोड के लिए श्रेणी नाम आवश्यक है: ${m[1]}` },
    { pattern: /^Category name required for:\s*(.+)\. Fill the category field shown below the code list, then save again\.$/i, translate: (m) => `${m[1]} के लिए श्रेणी नाम आवश्यक है। नीचे श्रेणी फ़ील्ड भरें और फिर सेव करें।` },
    { pattern: /^Delete product "(.+)" from catalog\?$/i, translate: (m) => `क्या कैटलॉग से "${m[1]}" हटाना है?` },
    { pattern: /^Import complete\. Created:\s*(\d+), Updated:\s*(\d+)$/i, translate: (m) => `आयात पूरा। बनाए गए: ${m[1]}, अपडेट किए गए: ${m[2]}` },
    { pattern: /^Tally sync completed\. Codes:\s*(.+)\. Validated:\s*(\d+)\. Updated:\s*(\d+)\.$/i, translate: (m) => `Tally सिंक पूरा। कोड: ${m[1]}। सत्यापित: ${m[2]}। अपडेट: ${m[3]}।` },
    { pattern: /^Inventory shortage for (.+)\. Only (.+) items left\.$/i, translate: (m) => `${m[1]} का स्टॉक कम है। केवल ${m[2]} आइटम बचे हैं।` },
    { pattern: /^Cart has too many items\. Maximum allowed is (.+)\.$/i, translate: (m) => `कार्ट में बहुत अधिक आइटम हैं। अधिकतम सीमा ${m[1]} है।` },
    { pattern: /^Category name is required for (.+)\.$/i, translate: (m) => `${m[1]} के लिए श्रेणी नाम आवश्यक है।` },
    { pattern: /^ImageKit Public ID for (.+)$/i, translate: (m) => `${m[1]} के लिए ImageKit Public ID` },
    { pattern: /^Image path\/URL for (.+)$/i, translate: (m) => `${m[1]} के लिए इमेज पाथ/URL` },
    { pattern: /^Alt text for (.+)$/i, translate: (m) => `${m[1]} के लिए वैकल्पिक टेक्स्ट` },
    { pattern: /^Category name for (.+)$/i, translate: (m) => `${m[1]} के लिए श्रेणी नाम` }
  ],
  gu: [
    { pattern: /^(\d+) records$/i, translate: (m) => `${m[1]} રેકોર્ડ` },
    { pattern: /^(\d+) min waiting$/i, translate: (m) => `${m[1]} મિનિટથી રાહ` },
    { pattern: /^(\d+(?:\.\d+)?) min average$/i, translate: (m) => `${m[1]} મિનિટ સરેરાશ` },
    { pattern: /^(\d+(?:\.\d+)?) min delivery$/i, translate: (m) => `${m[1]} મિનિટ ડિલિવરી` },
    { pattern: /^(\d+) Unseen$/i, translate: (m) => `${m[1]} ન જોયેલ` },
    { pattern: /^(\d+) items available$/i, translate: (m) => `${m[1]} વસ્તુ ઉપલબ્ધ` },
    { pattern: /^(\d+) products shown · Out of stock stays at bottom$/i, translate: (m) => `${m[1]} પ્રોડક્ટ દેખાય છે · સ્ટોક વિનાની વસ્તુઓ નીચે છે` },
    { pattern: /^Stock:\s*(.+)$/i, translate: (m) => `સ્ટોક: ${m[1]}` },
    { pattern: /^Updated:\s*(.+)$/i, translate: (m) => `અપડેટ: ${m[1]}` },
    { pattern: /^Group:\s*(.+)$/i, translate: (m) => `જૂથ: ${m[1]}` },
    { pattern: /^Tally name:\s*(.+)$/i, translate: (m) => `Tally નામ: ${m[1]}` },
    { pattern: /^Client name:\s*(.+)$/i, translate: (m) => `ગ્રાહક નામ: ${m[1]}` },
    { pattern: /^ImageKit ID:\s*(.+)$/i, translate: (m) => `ImageKit ID: ${m[1]}` },
    { pattern: /^Pack options:\s*(.+)$/i, translate: (m) => `પેક વિકલ્પ: ${m[1]}` },
    { pattern: /^Heard:\s*(.+)$/i, translate: (m) => `સાંભળ્યું: ${m[1]}` },
    { pattern: /^Add (\d+)$/i, translate: (m) => `ઉમેરો ${m[1]}` },
    { pattern: /^Only (\d+) left$/i, translate: (m) => `ફક્ત ${m[1]} બાકી` },
    { pattern: /^(\d+) qty • (.+)$/i, translate: (m) => `${m[1]} જથ્થો • ${m[2]}` },
    { pattern: /^(\d+) orders • (.+)$/i, translate: (m) => `${m[1]} ઓર્ડર • ${m[2]}` },
    { pattern: /^(\d+) sold • (\d+) stock$/i, translate: (m) => `${m[1]} વેચાયા • ${m[2]} સ્ટોક` },
    { pattern: /^(\d+) searches • (\d+) results$/i, translate: (m) => `${m[1]} શોધ • ${m[2]} પરિણામ` },
    { pattern: /^(\d+) stock • 0 sold$/i, translate: (m) => `${m[1]} સ્ટોક • 0 વેચાણ` },
    { pattern: /^(\d+) products?$/i, translate: (m) => `${m[1]} પ્રોડક્ટ` },
    { pattern: /^(\d+) items?$/i, translate: (m) => `${m[1]} વસ્તુ` },
    { pattern: /^(\d+) events?$/i, translate: (m) => `${m[1]} પ્રવૃત્તિ` },
    { pattern: /^(\d+) customers?$/i, translate: (m) => `${m[1]} ગ્રાહક` },
    { pattern: /^(.+) • Stock:\s*(.+)$/i, translate: (m) => `${m[1]} • સ્ટોક: ${m[2]}` },
    { pattern: /^If you add (.+), get (.+)$/i, translate: (m) => `જો તમે ${m[1]} ઉમેરો તો ${m[2]} મેળવો` },
    { pattern: /^(.+) off on each of (\d+) cart products$/i, translate: (m) => `${m[2]} કાર્ટ પ્રોડક્ટમાંથી દરેક પર ${m[1]} ડિસ્કાઉન્ટ` },
    { pattern: /^(.+) distributed across (\d+) cart products$/i, translate: (m) => `${m[1]} ડિસ્કાઉન્ટ ${m[2]} કાર્ટ પ્રોડક્ટમાં વહેંચાયું` },
    { pattern: /^(.+) stays at your final store price\.$/i, translate: (m) => `${m[1]} તમારી અંતિમ સ્ટોર કિંમતે રહેશે.` },
    { pattern: /^Total after adding (.+)$/i, translate: (m) => `${m[1]} ઉમેર્યા પછી કુલ` },
    { pattern: /^Add (.+) & apply (.+) saving$/i, translate: (m) => `${m[1]} ઉમેરો અને ${m[2]} બચત લાગુ કરો` },
    { pattern: /^Category name required before sync for:\s*(.+)$/i, translate: (m) => `સિંક પહેલાં આ કોડ માટે કેટેગરી નામ જરૂરી છે: ${m[1]}` },
    { pattern: /^Category name required for:\s*(.+)\. Fill the category field shown below the code list, then save again\.$/i, translate: (m) => `${m[1]} માટે કેટેગરી નામ જરૂરી છે. નીચેનું કેટેગરી ફીલ્ડ भरो અને ફરી સેવ કરો.` },
    { pattern: /^Delete product "(.+)" from catalog\?$/i, translate: (m) => `શું કેટલોગમાંથી "${m[1]}" કાઢી નાખવું છે?` },
    { pattern: /^Import complete\. Created:\s*(\d+), Updated:\s*(\d+)$/i, translate: (m) => `આયાત પૂર્ણ. બનાવ્યા: ${m[1]}, અપડેટ: ${m[2]}` },
    { pattern: /^Tally sync completed\. Codes:\s*(.+)\. Validated:\s*(\d+)\. Updated:\s*(\d+)\.$/i, translate: (m) => `Tally સિંક પૂર્ણ. કોડ: ${m[1]}. ચકાસ્યા: ${m[2]}. અપડેટ: ${m[3]}.` },
    { pattern: /^Inventory shortage for (.+)\. Only (.+) items left\.$/i, translate: (m) => `${m[1]} નો સ્ટોક ઓછો છે. ફક્ત ${m[2]} વસ્તુ બાકી છે.` },
    { pattern: /^Cart has too many items\. Maximum allowed is (.+)\.$/i, translate: (m) => `કાર્ટમાં બહુ વસ્તુઓ છે. મહત્તમ મર્યાદા ${m[1]} છે.` },
    { pattern: /^Category name is required for (.+)\.$/i, translate: (m) => `${m[1]} માટે કેટેગરી નામ જરૂરી છે.` },
    { pattern: /^ImageKit Public ID for (.+)$/i, translate: (m) => `${m[1]} માટે ImageKit Public ID` },
    { pattern: /^Image path\/URL for (.+)$/i, translate: (m) => `${m[1]} માટે ઇમેજ પાથ/URL` },
    { pattern: /^Alt text for (.+)$/i, translate: (m) => `${m[1]} માટે વિકલ્પ લખાણ` },
    { pattern: /^Category name for (.+)$/i, translate: (m) => `${m[1]} માટે કેટેગરી નામ` }
  ]
};

const fullSiteTextOriginals = new WeakMap<Text, string>();
const fullSiteTextApplied = new WeakMap<Text, string>();
const fullSiteAttributeState = new WeakMap<Element, Map<string, { original: string; applied: string }>>();
const fullSiteTranslatableAttributes = ["placeholder", "aria-label", "title"] as const;

function translateSiteText(value: unknown, language: LanguageCode): string {
  const raw = String(value ?? "");
  if (!raw || language === "en") return raw;

  const leading = raw.match(/^\s*/)?.[0] || "";
  const trailing = raw.match(/\s*$/)?.[0] || "";
  const core = raw.trim().replace(/\s+/g, " ");
  if (!core) return raw;

  const languageMap = fullSiteTranslations[language];
  const exact = languageMap[core];
  if (exact) return `${leading}${exact}${trailing}`;

  for (const rule of fullSiteTranslationRules[language]) {
    const match = core.match(rule.pattern);
    if (match) return `${leading}${rule.translate(match)}${trailing}`;
  }

  return raw;
}

function localizeSiteTextNode(node: Text, language: LanguageCode) {
  const parent = node.parentElement;
  if (parent?.closest("script, style, textarea, [data-no-translate='true']")) return;

  const current = node.nodeValue || "";
  let original = fullSiteTextOriginals.get(node);
  const previouslyApplied = fullSiteTextApplied.get(node);

  if (original === undefined) {
    original = current;
    fullSiteTextOriginals.set(node, original);
  } else if (previouslyApplied !== undefined && current !== previouslyApplied) {
    original = current;
    fullSiteTextOriginals.set(node, original);
  }

  const translated = translateSiteText(original, language);
  fullSiteTextApplied.set(node, translated);

  if (current !== translated) node.nodeValue = translated;
}

function localizeSiteElementAttributes(element: Element, language: LanguageCode) {
  let state = fullSiteAttributeState.get(element);
  if (!state) {
    state = new Map();
    fullSiteAttributeState.set(element, state);
  }

  for (const attribute of fullSiteTranslatableAttributes) {
    if (!element.hasAttribute(attribute)) continue;

    const current = element.getAttribute(attribute) || "";
    let entry = state.get(attribute);

    if (!entry) {
      entry = { original: current, applied: current };
      state.set(attribute, entry);
    } else if (current !== entry.applied) {
      entry.original = current;
    }

    const translated = translateSiteText(entry.original, language);
    entry.applied = translated;

    if (current !== translated) element.setAttribute(attribute, translated);
  }
}

function localizeSiteNode(node: Node, language: LanguageCode) {
  if (node.nodeType === Node.TEXT_NODE) {
    localizeSiteTextNode(node as Text, language);
    return;
  }

  if (!(node instanceof Element) && !(node instanceof DocumentFragment)) return;

  if (node instanceof Element) localizeSiteElementAttributes(node, language);

  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    localizeSiteTextNode(current as Text, language);
    current = walker.nextNode();
  }

  if (node instanceof Element) {
    node.querySelectorAll("*").forEach((element) => localizeSiteElementAttributes(element, language));
  }
}

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const STORE_UPI_ID = ((import.meta as any).env?.VITE_UPI_ID || "amitrjmart@upi").trim();
const STORE_UPI_NAME = ((import.meta as any).env?.VITE_UPI_NAME || "Amit RJ Mart").trim();
const STORE_UPI_BASE_URI = ((import.meta as any).env?.VITE_UPI_BASE_URI || "").trim();

// v41: frontend-safe optional Google customer sign-in + review maker.
const GOOGLE_CLIENT_ID = ((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || "").trim();
const GOOGLE_REVIEW_PLACE_ID = "ChIJO8j7te_L4DsRxBubqZHsb4Y";
const GOOGLE_REVIEW_URL = (
  (import.meta as any).env?.VITE_GOOGLE_REVIEW_URL ||
  `https://search.google.com/local/writereview?placeid=${GOOGLE_REVIEW_PLACE_ID}`
).trim();

const REVIEW_EXPERIENCE_OPTIONS = [
  { id: "ordering", label: "Easy online ordering", phrase: "the easy online ordering" },
  { id: "prices", label: "Clear prices", phrase: "the clear and easy-to-understand prices" },
  { id: "value", label: "Value for money", phrase: "the value for money" },
  { id: "quality", label: "Product quality", phrase: "the product quality" },
  { id: "availability", label: "Product availability", phrase: "the useful product availability" },
  { id: "delivery", label: "Delivery experience", phrase: "the delivery experience" },
  { id: "packing", label: "Packing", phrase: "the neat packing" },
  { id: "staff", label: "Helpful staff", phrase: "the helpful staff" },
  { id: "payment", label: "UPI / Card options", phrase: "the convenient UPI and card payment options" },
  { id: "local", label: "Local Silvassa service", phrase: "the convenient local grocery service in Silvassa" },
] as const;

const buildReviewSentenceV41 = (selectedIds: string[], seed: number) => {
  const phrases = REVIEW_EXPERIENCE_OPTIONS
    .filter((option) => selectedIds.includes(option.id))
    .map((option) => option.phrase);

  if (!phrases.length) {
    return "Select the parts of your real experience you want to mention.";
  }

  const joinNatural = (items: string[]) => {
    if (items.length === 1) return items[0];
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
  };

  const experienceText = joinNatural(phrases);
  const templates = [
    `I recently shopped with Amit RJ Mart in Silvassa and appreciated ${experienceText}. My overall grocery shopping experience was straightforward and convenient.`,
    `My experience with Amit RJ Mart in Silvassa included ${experienceText}. The overall ordering and shopping process felt simple and practical for local grocery needs.`,
    `For my recent grocery shopping in Silvassa, Amit RJ Mart stood out to me for ${experienceText}. The overall experience was easy to understand and convenient to use.`,
    `I used Amit RJ Mart in Silvassa for a recent grocery purchase and noticed ${experienceText}. Overall, the service made the shopping process convenient for me.`,
    `During my recent Amit RJ Mart order in Silvassa, I found ${experienceText} useful. The complete shopping experience was clear and easy to manage.`,
  ];

  const hashInput = `${selectedIds.join("|")}|${seed}`;
  let hash = 0;
  for (let i = 0; i < hashInput.length; i += 1) {
    hash = (hash * 31 + hashInput.charCodeAt(i)) >>> 0;
  }
  return templates[hash % templates.length];
};

type GoogleIdentityButtonV41Props = {
  clientId: string;
  onCredential: (credential: string) => void;
  disabled?: boolean;
};

function GoogleIdentityButtonV41({
  clientId,
  onCredential,
  disabled = false,
}: GoogleIdentityButtonV41Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    if (!clientId || !hostRef.current) return;

    let cancelled = false;
    const host = hostRef.current;

    const renderButton = () => {
      if (cancelled || !host) return;
      const google = (window as any).google;
      if (!google?.accounts?.id) return;

      try {
        host.innerHTML = "";
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response: any) => {
            const credential = String(response?.credential || "");
            if (credential) callbackRef.current(credential);
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        google.accounts.id.renderButton(host, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          width: Math.min(360, Math.max(260, host.clientWidth || 320)),
        });
      } catch (error) {
        console.error("Google button render failed", error);
      }
    };

    if ((window as any).google?.accounts?.id) {
      window.setTimeout(renderButton, 0);
      return () => {
        cancelled = true;
      };
    }

    let script = document.querySelector<HTMLScriptElement>(
      'script[data-amitrj-google-identity="1"]'
    );

    const onLoad = () => window.setTimeout(renderButton, 0);
    const onError = () => console.error("Google Identity Services failed to load.");

    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.amitrjGoogleIdentity = "1";
      document.head.appendChild(script);
    }

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);

    return () => {
      cancelled = true;
      script?.removeEventListener("load", onLoad);
      script?.removeEventListener("error", onError);
    };
  }, [clientId]);

  if (!clientId) {
    return (
      <small style={{ display: "block", textAlign: "center", color: "#607268" }}>
        Google sign-in will appear after VITE_GOOGLE_CLIENT_ID is configured.
      </small>
    );
  }

  return (
    <div
      ref={hostRef}
      aria-label="Continue with Google"
      style={{
        width: "100%",
        minHeight: 44,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        opacity: disabled ? 0.55 : 1,
        pointerEvents: disabled ? "none" : "auto",
      }}
    />
  );
}

const getUpiBaseParams = () => {
  const base = STORE_UPI_BASE_URI || `upi://pay?pa=${encodeURIComponent(STORE_UPI_ID)}`;
  const [prefix, query = ""] = base.split("?");
  return {
    prefix: prefix || "upi://pay",
    params: new URLSearchParams(query),
  };
};

const buildUpiPaymentLink = (amount: number, reference: string) => {
  const safeAmount = Math.max(0, Number(amount || 0)).toFixed(2);
  const { prefix, params } = getUpiBaseParams();

  // Keep ICICI/POS params exactly from the scanned merchant QR, especially:
  // pa=ibkPOS.EP168696@icici and tr=EPYSSQREP168696.
  // Only add/replace bill-specific amount fields.
  if (!params.get("pa")) params.set("pa", STORE_UPI_ID);
  if (!params.get("pn")) params.set("pn", STORE_UPI_NAME);
  if (!params.get("tr")) params.set("tr", reference);

  params.set("am", safeAmount);
  params.set("cu", "INR");
  params.set("tn", `Amit RJ Mart bill ${reference}`);

  return `${prefix}?${params.toString()}`;
};

const getDisplayUpiId = () => {
  try {
    const { params } = getUpiBaseParams();
    return params.get("pa") || STORE_UPI_ID;
  } catch {
    return STORE_UPI_ID;
  }
};

const buildUpiQrImageUrl = (upiLink: string) => {
  return `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data=${encodeURIComponent(upiLink)}`;
};

const isPlaceholderUpiId = () => !STORE_UPI_BASE_URI && (STORE_UPI_ID === "amitrjmart@upi" || STORE_UPI_ID.includes("your"));

const getCustomerAnalyticsSessionId = () => {
  if (typeof window === "undefined") return "server-session";
  const key = "amitrjmart-customer-analytics-session";
  const existing = window.localStorage.getItem(key);
  if (existing) return existing;

  const next = `sess-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(key, next);
  return next;
};


const defaultCategories = [
  "All",
  "Khatol Group",
  "Dal Group",
  "Oil Group",
  "Rice Group",
  "Aata Group",
  "Other",
];

const quickCategories = [
  { label: "Khatol", icon: "🛒", category: "Khatol Group" },
  { label: "Dal", icon: "🫘", category: "Dal Group" },
  { label: "Oil", icon: "🫙", category: "Oil Group" },
  { label: "Rice", icon: "🍚", category: "Rice Group" },
  { label: "Aata", icon: "🌾", category: "Aata Group" },
  { label: "Other", icon: "📦", category: "Other" },
];

const productEmoji = (product?: Product | null) => {
  const text = `${cleanTextValue(product?.name, "")} ${cleanTextValue(product?.category, "")}`.toLowerCase();
  if (text.includes("milk")) return "🥛";
  if (text.includes("curd") || text.includes("yogurt")) return "🥣";
  if (text.includes("paneer") || text.includes("cheese")) return "🧀";
  if (text.includes("butter") || text.includes("ghee")) return "🧈";
  if (text.includes("khatol")) return "🛒";
  if (text.includes("aata") || text.includes("atta") || text.includes("flour")) return "🌾";
  if (text.includes("rice")) return "🍚";
  if (text.includes("dal") || text.includes("pulse")) return "🫘";
  if (text.includes("fruit") || text.includes("apple")) return "🍎";
  if (text.includes("veg") || text.includes("tomato") || text.includes("onion")) return "🥦";
  if (text.includes("oil") || text.includes("spice") || text.includes("masala")) return "🫙";
  if (text.includes("snack") || text.includes("biscuit")) return "🍪";
  if (text.includes("soap") || text.includes("clean")) return "🧼";
  if (text.includes("beverage") || text.includes("drink")) return "🧃";
  return "🛒";
};

const categoryIconFor = (category: unknown) => {
  const text = cleanTextValue(category, "").toLowerCase();
  if (text.includes("khatol")) return "🛒";
  if (text.includes("dal") || text.includes("pulse") || text.includes("दाल") || text.includes("દાળ")) return "🫘";
  if (text.includes("oil") || text.includes("spice") || text.includes("masala") || text.includes("તેલ")) return "🫙";
  if (text.includes("rice") || text.includes("ચોખા") || text.includes("चावल")) return "🍚";
  if (text.includes("aata") || text.includes("atta") || text.includes("flour") || text.includes("આટા")) return "🌾";
  if (text.includes("dry") || text.includes("fruit") || text.includes("મેવ") || text.includes("मेवा")) return "🥜";
  if (text.includes("milk") || text.includes("dairy")) return "🥛";
  if (text.includes("snack") || text.includes("biscuit")) return "🍪";
  if (text.includes("soap") || text.includes("clean")) return "🧼";
  if (text.includes("beverage") || text.includes("drink")) return "🧃";
  return "📦";
};

const categoryCodeValue = (code: string) => `CODE::${code}`;

const selectedCategoryCode = (value: string) => {
  return value.startsWith("CODE::") ? value.replace("CODE::", "") : "";
};

const productWebsiteCodes = (product: Product) => {
  const rawCodes = (product as any).websiteCodes;
  if (Array.isArray(rawCodes)) return normalizeTallyCodeInput(rawCodes);
  return normalizeTallyCodeInput(cleanTextValue(rawCodes, ""));
};

const isCustomerVisibleProduct = (product: Product) => {
  const searchableName = [
    cleanTextValue(product.name, ""),
    cleanTextValue((product as any).clientName, ""),
    cleanTextValue((product as any).tallyGivenName, ""),
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const hasHiddenMarker = searchableName.includes("@@@");
  const isNamedOutOfStock = /\bout\s*of\s*stock\b/i.test(searchableName);
  const hasAvailableStock = cleanNumberValue(product.stock, 0) > 0;

  return hasAvailableStock && !hasHiddenMarker && !isNamedOutOfStock;
};

// v52: LOCAL-first voice intelligence with Gemini fallback for low-confidence/conversational requests; Gemini only interprets intent, never price/stock.
// v51: hybrid LOCAL voice intelligence normalizes Indian/Hinglish quantity phrases before catalog matching and enlarges the reply image.
// v50: voice lookup understands spoken pack size/count and announces the exact requested rate first.
// v48: voice lookup may report an out-of-stock item, but it must never expose
// an internal @@@ product. The ordinary storefront visibility rule above stays
// unchanged, so this is additive and cannot make zero-stock cards reappear.
const isCustomerVoiceSearchableProduct = (product: Product) => {
  const searchableName = [
    cleanTextValue(product.name, ""),
    cleanTextValue((product as any).clientName, ""),
    cleanTextValue((product as any).tallyGivenName, ""),
  ]
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  return !searchableName.includes("@@@");
};

const categoryButtonImageConfigForCode = (
  code: string,
  categoryButtonImages: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>
) => {
  return categoryButtonImages[code] || {};
};

const categoryButtonHasImage = (config: { imageUrl?: string; imagePublicId?: string; alt?: string } | undefined) => {
  return !!(config?.imagePublicId || config?.imageUrl);
};

const normalizeCategoryButtonOrder = (codes: string[], order: string[] = []) => {
  const activeCodes = [...new Set(codes.map(code => String(code || "").trim()).filter(Boolean))];
  const activeSet = new Set(activeCodes);
  const output = [...new Set(order.map(code => String(code || "").trim()).filter(code => activeSet.has(code)))];

  for (const code of activeCodes) {
    if (!output.includes(code)) output.push(code);
  }

  return output;
};



const rawImageText = (value: unknown) => {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    const text = String(value).trim();
    return text && text !== "[object Object]" ? text : "";
  }
  return "";
};

const productImagePublicId = (product?: Product | null) => {
  const image = (product as any)?.image;
  return rawImageText((product as any)?.imagePublicId) || rawImageText(image?.publicId);
};

const productImageUrl = (product?: Product | null) => {
  const image = (product as any)?.image;
  const oldImage = typeof image === "string" ? image : rawImageText(image?.url || image?.src);
  return rawImageText((product as any)?.imageUrl) || rawImageText(oldImage);
};

const productHighQualityImageUrl = (product?: Product | null) => {
  return rawImageText((product as any)?.hdImageUrl) || productImageUrl(product);
};

const productImageAlt = (product?: Product | null) => {
  const image = (product as any)?.image;
  return (
    rawImageText((product as any)?.imageAlt) ||
    rawImageText(image?.alt) ||
    rawImageText((product as any)?.name) ||
    "Product image"
  );
};

const productHasAnyImage = (product?: Product | null) => {
  return Boolean(productImagePublicId(product) || productImageUrl(product) || productHighQualityImageUrl(product));
};

const shortUnit = (unit: unknown) => {
  if (unit === null || unit === undefined || unit === "") return "Pcs";

  if (typeof unit === "string" || typeof unit === "number" || typeof unit === "boolean") {
    return String(unit).trim() || "Pcs";
  }

  if (Array.isArray(unit)) {
    for (const item of unit) {
      const parsed = shortUnit(item);
      if (parsed && parsed !== "Pcs") return parsed;
    }
    return "Pcs";
  }

  if (typeof unit === "object") {
    const obj = unit as Record<string, unknown>;
    for (const key of ["#text", "NAME", "VALUE", "BASEUNITS", "UNIT", "SYMBOL"]) {
      if (obj[key] !== undefined) {
        const parsed = shortUnit(obj[key]);
        if (parsed) return parsed;
      }
    }
  }

  return "Pcs";
};

const stockText = (stock: unknown) => {
  const value = Number(stock);
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
};

const cleanTextValue = (value: unknown, fallback = ""): string => {
  if (value === null || value === undefined || value === "") return fallback;

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    const text = String(value).trim();
    return text && text !== "[object Object]" ? text : fallback;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const parsed = cleanTextValue(item, "");
      if (parsed) return parsed;
    }
    return fallback;
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["#text", "NAME", "VALUE", "BASEUNITS", "UNIT", "SYMBOL", "ORIGINALNAME"]) {
      if (obj[key] !== undefined) {
        const parsed = cleanTextValue(obj[key], "");
        if (parsed) return parsed;
      }
    }
  }

  return fallback;
};

const cleanNumberValue = (value: unknown, fallback = 0): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  const text = cleanTextValue(value, "");
  const match = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : fallback;
};

const normalizeVoiceSearchText = (value: unknown) => {
  return cleanTextValue(safeClientText(value, MAX_CLIENT_SEARCH_CHARS), "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s\u0900-\u097F\u0A80-\u0AFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const voiceSearchSynonyms: Record<string, string[]> = {
  doodh: ["milk"],
  dudh: ["milk"],
  दूध: ["milk"],
  દૂધ: ["milk"],
  chini: ["sugar"],
  cheeni: ["sugar"],
  shakkar: ["sugar"],
  sugar: ["chini", "cheeni"],
  चीनी: ["sugar"],
  ખાંડ: ["sugar"],
  chawal: ["rice"],
  chaval: ["rice"],
  bhaat: ["rice"],
  rice: ["chawal", "chaval"],
  चावल: ["rice"],
  चावल्स: ["rice"],
  ચોખા: ["rice"],
  dal: ["daal", "pulse", "pulses"],
  daal: ["dal", "pulse", "pulses"],
  દાળ: ["dal"],
  दाल: ["dal"],
  tel: ["oil"],
  tail: ["oil"],
  oil: ["tel", "tail"],
  तेल: ["oil"],
  તેલ: ["oil"],
  atta: ["aata", "flour"],
  aata: ["atta", "flour"],
  आटा: ["atta", "flour"],
  લોટ: ["atta", "flour"],
  makhan: ["butter"],
  butter: ["makhan"],
  मक्खन: ["butter"],
  biscuit: ["biscuits", "biskut"],
  biskut: ["biscuit"],
  चाय: ["tea"],
  chai: ["tea"],
  tea: ["chai"],
  coffee: ["kofi"],
  kofi: ["coffee"],
  masala: ["spice", "spices"],
  मसाला: ["masala"],
  મસાલા: ["masala"],
  chana: ["gram"],
  rajma: ["kidney beans"],
  moong: ["mung"],
  masoor: ["lentil"],
  bread: ["toast", "bun", "pav"],
  pav: ["bread"],
};

const expandVoiceSearchTokens = (query: string) => {
  const normalized = normalizeVoiceSearchText(query);
  const tokens = normalized.split(/\s+/).filter((token) => token.length >= 2);
  const expanded = new Set<string>(tokens);

  for (const token of tokens) {
    for (const synonym of voiceSearchSynonyms[token] || []) {
      expanded.add(normalizeVoiceSearchText(synonym));
    }
  }

  return Array.from(expanded).filter(Boolean);
};

const productSearchHaystack = (product: Product) => {
  return normalizeVoiceSearchText([
    product.name,
    (product as any).clientName,
    (product as any).tallyGivenName,
    product.tallyItemCode,
    product.category,
    product.description,
    (product as any).relatedKeywords,
    (product as any).imageAlt,
  ].filter(Boolean).join(" ").slice(0, MAX_CLIENT_REGEX_TEXT_CHARS));
};

const productMatchesSearch = (product: Product, query: string) => {
  const normalized = normalizeVoiceSearchText(query);
  if (!normalized) return true;

  const haystack = productSearchHaystack(product);
  if (haystack.includes(normalized)) return true;

  const tokens = expandVoiceSearchTokens(normalized);
  if (!tokens.length) return true;

  const matchedTokens = tokens.filter((token) => token.length >= 2 && haystack.includes(token));
  return matchedTokens.length > 0;
};



type FeaturedVoicePackIntent = {
  kind: "none" | "weight" | "volume" | "count";
  productQuery: string;
  grams: number | null;
  milliliters: number | null;
  count: number;
  countUnit:
    | "piece"
    | "packet"
    | "bag"
    | "bottle"
    | "box"
    | "pouch"
    | "unit"
    | null;
  requestedLabel: string;
  explicit: boolean;
};

const featuredVoiceNumberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const featuredVoiceParseSpokenNumber = (value: unknown): number => {
  const text = String(value || "").trim().toLowerCase();
  if (featuredVoiceNumberWords[text] !== undefined) {
    return featuredVoiceNumberWords[text];
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) ? numeric : 0;
};


const featuredVoiceLocalPhraseReplacements: Array<[RegExp, string]> = [
  // Hindi / Hinglish weight phrases — normalize before the deterministic parser.
  [/\b(?:dhai\s*sau|dhai\s*so|dhaai\s*sau|dhaai\s*so|dhaiso|dhaisau|ढाई\s*सौ)\b/giu, "250"],
  [/\b(?:pav|paav|quarter|चौथाई|पाव)\s*(?:kilo|kg|kilogram|किलो)?\b/giu, "250 gram"],
  [/\b(?:aadha|adha|aada|half|आधा)\s*(?:kilo|kg|kilogram|किलो)?\b/giu, "500 gram"],
  [/\b(?:pauna|paunaa|pona|पौना)\s*(?:kilo|kg|kilogram|किलो)?\b/giu, "750 gram"],
  [/\b(?:sava|sawa|savaa|सवा)\s*(?:kilo|kg|kilogram|किलो)\b/giu, "1250 gram"],
  [/\b(?:dedh|derh|डेढ़|डेढ)\s*(?:kilo|kg|kilogram|किलो)\b/giu, "1500 gram"],
  [/\b(?:paune\s*do|pone\s*do|पौने\s*दो)\s*(?:kilo|kg|kilogram|किलो)\b/giu, "1750 gram"],
  [/\b(?:dhai|dhaai|ढाई)\s*(?:kilo|kg|kilogram|किलो)\b/giu, "2500 gram"],

  // Spoken metric units.
  [/\b(?:grams?|gms?|gm|grammes?|ग्राम)\b/giu, "gram"],
  [/\b(?:kilograms?|kgs?|kg|kilos?|किलो(?:ग्राम)?)\b/giu, "kg"],

  // Common Hindi/Hinglish count words.
  [/\b(?:ek|एक)\b/giu, "1"],
  [/\b(?:do|दो)\b/giu, "2"],
  [/\b(?:teen|तीन)\b/giu, "3"],
  [/\b(?:char|chaar|चार)\b/giu, "4"],
  [/\b(?:paanch|panch|पांच|पाँच)\b/giu, "5"],
  [/\b(?:chhe|cheh|छह|छः)\b/giu, "6"],
  [/\b(?:saat|सात)\b/giu, "7"],
  [/\b(?:aath|आठ)\b/giu, "8"],
  [/\b(?:nau|नौ)\b/giu, "9"],
  [/\b(?:das|दस)\b/giu, "10"],

  [/\b(?:gyarah|ग्यारह)\b/giu, "11"],
  [/\b(?:barah|baarah|बारह)\b/giu, "12"],
  [/\b(?:terah|तेरह)\b/giu, "13"],
  [/\b(?:chaudah|चौदह)\b/giu, "14"],
  [/\b(?:pandrah|pandra|पंद्रह|पन्द्रह)\b/giu, "15"],
  [/\b(?:bees|बीस)\b/giu, "20"],

  // Spoken volume units.
  [/\b(?:milliliters?|millilitres?|ml|मिलीलीटर|मिलिलीटर)\b/giu, "ml"],
  [/\b(?:liters?|litres?|ltrs?|ltr|litre|liter|लीटर|लिटर)\b/giu, "litre"],

  // Count-unit aliases.
  [/\b(?:piece|pieces|pcs?|पीस)\b/giu, "piece"],
  [/\b(?:packet|packets|pkt|pkts|पैकेट)\b/giu, "packet"],
  [/\b(?:bottle|bottles|बोतल)\b/giu, "bottle"],
  [/\b(?:bag|bags|बैग)\b/giu, "bag"],
  [/\b(?:box|boxes|बॉक्स)\b/giu, "box"],
  [/\b(?:pouch|pouches|पाउच)\b/giu, "pouch"],

  // Conversational filler that should not become part of the product query.
  [/\b(?:mujhe|muje|mereko|merko|please|plz|dikhao|dikhana|batao|batana|chahiye|chahie|wala|wali|wale|ka|ki|ke|milega|milegi|kitne|kitna|kitni|rate|price|cost|show|tell|give|for|of|hai|hain|he|kya|zara|jara|bhai|bhaiya|है|हैं|क्या|ज़रा|जरा|भाई|भैया)\b/giu, " "],
];

const normalizeFeaturedVoiceLocalSpeech = (value: unknown): string => {
  let text = String(value || "")
    .toLowerCase()
    .replace(/[,_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return "";

  for (const [pattern, replacement] of featuredVoiceLocalPhraseReplacements) {
    text = text.replace(pattern, ` ${replacement} `);
  }

  return text.replace(/\s+/g, " ").trim();
};

const featuredVoiceDevanagariConsonants: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
};

const featuredVoiceDevanagariVowelMarks: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u",
  "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
  "ं": "n", "ँ": "n", "ः": "h",
};

const featuredVoiceDevanagariIndependentVowels: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u",
  "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri",
};

const transliterateFeaturedVoiceDevanagari = (value: unknown): string => {
  const source = String(value || "");
  if (!/[\u0900-\u097f]/u.test(source)) return source;

  let output = "";

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (featuredVoiceDevanagariIndependentVowels[char]) {
      output += featuredVoiceDevanagariIndependentVowels[char];
      continue;
    }

    const consonant = featuredVoiceDevanagariConsonants[char];
    if (consonant) {
      const next = source[index + 1] || "";

      if (next === "्") {
        output += consonant;
        index += 1;
        continue;
      }

      if (featuredVoiceDevanagariVowelMarks[next]) {
        output += consonant + featuredVoiceDevanagariVowelMarks[next];
        index += 1;
        continue;
      }

      // Lightweight schwa: useful for grocery words such as "चना" -> "chana".
      output += consonant + "a";
      continue;
    }

    if (featuredVoiceDevanagariVowelMarks[char]) {
      output += featuredVoiceDevanagariVowelMarks[char];
      continue;
    }

    if (char === "्" || char === "़") continue;
    output += char;
  }

  return output
    .replace(/aa+/g, "a")
    .replace(/\s+/g, " ")
    .trim();
};

const normalizeFeaturedVoiceProductQuery = (value: unknown): string => {
  const local = normalizeFeaturedVoiceLocalSpeech(value);
  const romanized = transliterateFeaturedVoiceDevanagari(local);
  return normalizeVoiceSearchText(romanized);
};

const featuredVoiceCountUnitFamily = (
  value: unknown
): FeaturedVoicePackIntent["countUnit"] => {
  const text = normalizeVoiceSearchText(value);
  if (/\b(?:pc|pcs|piece|pieces|nos?|number|numbers)\b/.test(text)) return "piece";
  if (/\b(?:packet|packets|pkt|pkts|pack|packs|pkg|pkgs)\b/.test(text)) return "packet";
  if (/\b(?:bag|bags)\b/.test(text)) return "bag";
  if (/\b(?:bottle|bottles)\b/.test(text)) return "bottle";
  if (/\b(?:box|boxes)\b/.test(text)) return "box";
  if (/\b(?:pouch|pouches)\b/.test(text)) return "pouch";
  if (/\b(?:unit|units)\b/.test(text)) return "unit";
  return null;
};

const featuredVoiceCountLabel = (
  countValue: number,
  unitValue: FeaturedVoicePackIntent["countUnit"]
) => {
  const count = Math.max(1, Math.round(cleanNumberValue(countValue, 1)));
  const plural = count !== 1;
  const unit =
    unitValue === "piece"
      ? plural ? "pieces" : "piece"
      : unitValue === "packet"
        ? plural ? "packets" : "packet"
        : unitValue === "bag"
          ? plural ? "bags" : "bag"
          : unitValue === "bottle"
            ? plural ? "bottles" : "bottle"
            : unitValue === "box"
              ? plural ? "boxes" : "box"
              : unitValue === "pouch"
                ? plural ? "pouches" : "pouch"
                : plural ? "units" : "unit";
  return `${count} ${unit}`;
};

const parseFeaturedVoicePackIntent = (
  rawQuery: string
): FeaturedVoicePackIntent => {
  const raw = normalizeFeaturedVoiceLocalSpeech(rawQuery);

  const defaultIntent: FeaturedVoicePackIntent = {
    kind: "none",
    productQuery: normalizeFeaturedVoiceProductQuery(raw),
    grams: null,
    milliliters: null,
    count: 1,
    countUnit: null,
    requestedLabel: "",
    explicit: false,
  };

  if (!raw) return defaultIntent;

  const numberPattern =
    "(\\\\d+(?:\\\\.\\\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)";

  const weightRegex = new RegExp(
    `(?:^|\\\\s)${numberPattern}\\\\s*(kilograms?|kgs?|kg|kilo|grams?|gms?|gm|g)(?=\\\\s|$)`,
    "i"
  );
  const weightMatch = raw.match(weightRegex);

  if (weightMatch) {
    const amount = featuredVoiceParseSpokenNumber(weightMatch[1]);
    const unit = String(weightMatch[2] || "").toLowerCase();
    const grams =
      /^(?:kg|kgs|kilo|kilogram|kilograms)$/.test(unit)
        ? amount * 1000
        : amount;
    const roundedGrams = Math.round(grams);

    if (
      Number.isFinite(roundedGrams) &&
      roundedGrams >= 10 &&
      roundedGrams <= 50000
    ) {
      const productQuery = normalizeFeaturedVoiceProductQuery(
        raw.replace(weightMatch[0], " ")
      );

      return {
        kind: "weight",
        productQuery,
        grams: roundedGrams,
        milliliters: null,
        count: 1,
        countUnit: null,
        requestedLabel: formatPackLabel(roundedGrams),
        explicit: true,
      };
    }
  }

  const volumeRegex = new RegExp(
    `(?:^|\\s)${numberPattern}\\s*(milliliters?|millilitres?|ml|litres?|liters?|ltrs?|ltr|litre|liter|l)(?=\\s|$)`,
    "i"
  );
  const volumeMatch = raw.match(volumeRegex);

  if (volumeMatch) {
    const amount = featuredVoiceParseSpokenNumber(volumeMatch[1]);
    const unit = String(volumeMatch[2] || "").toLowerCase();
    const milliliters =
      /^(?:l|ltr|ltrs|litre|litres|liter|liters)$/.test(unit)
        ? amount * 1000
        : amount;
    const roundedMl = Math.round(milliliters);

    if (
      Number.isFinite(roundedMl) &&
      roundedMl >= 50 &&
      roundedMl <= 100000
    ) {
      const productQuery = normalizeFeaturedVoiceProductQuery(
        raw.replace(volumeMatch[0], " ")
      );

      return {
        kind: "volume",
        productQuery,
        grams: null,
        milliliters: roundedMl,
        count: 1,
        countUnit: null,
        requestedLabel:
          roundedMl % 1000 === 0
            ? `${roundedMl / 1000}L`
            : `${roundedMl}ml`,
        explicit: true,
      };
    }
  }

  const countRegex = new RegExp(
    `(?:^|\\\\s)${numberPattern}\\\\s*(pieces?|pcs?|pc|nos?|packets?|pkts?|pkt|packs?|pkgs?|pkg|bags?|bottles?|boxes?|pouches?|units?)(?=\\\\s|$)`,
    "i"
  );
  const countMatch = raw.match(countRegex);

  if (countMatch) {
    const count = Math.max(
      1,
      Math.min(99, Math.round(featuredVoiceParseSpokenNumber(countMatch[1])))
    );
    const countUnit = featuredVoiceCountUnitFamily(countMatch[2]) || "unit";
    const productQuery = normalizeFeaturedVoiceProductQuery(
      raw.replace(countMatch[0], " ")
    );

    return {
      kind: "count",
      productQuery,
      grams: null,
      milliliters: null,
      count,
      countUnit,
      requestedLabel: featuredVoiceCountLabel(count, countUnit),
      explicit: true,
    };
  }

  // A spoken singular unit without a number means one piece/packet/etc.
  const singularCountRegex =
    /(?:^|\s)(piece|pc|packet|pkt|pack|bag|bottle|box|pouch|unit)(?=\s|$)/i;
  const singularMatch = raw.match(singularCountRegex);

  if (singularMatch) {
    const countUnit = featuredVoiceCountUnitFamily(singularMatch[1]) || "unit";
    const productQuery = normalizeFeaturedVoiceProductQuery(
      raw.replace(singularMatch[0], " ")
    );

    return {
      kind: "count",
      productQuery,
      grams: null,
      milliliters: null,
      count: 1,
      countUnit,
      requestedLabel: featuredVoiceCountLabel(1, countUnit),
      explicit: true,
    };
  }

  return defaultIntent;
};


type FeaturedVoiceGeminiInterpretation = {
  productQuery: string;
  secondaryProductQuery: string;
  grams: number;
  milliliters: number;
  count: number;
  countUnit:
    | "piece"
    | "packet"
    | "bag"
    | "bottle"
    | "box"
    | "pouch"
    | "unit"
    | "none";
  usedPreviousProduct: boolean;
  intent:
    | "lookup"
    | "price"
    | "stock"
    | "availability"
    | "compare_price"
    | "payment_price"
    | "goni_price"
    | "add_to_cart"
    | "general";
  paymentMethod: "card" | "upi" | "none";
  confidence: number;
};

const normalizeFeaturedVoiceGeminiInterpretation = (
  value: unknown
): FeaturedVoiceGeminiInterpretation | null => {
  const raw = value && typeof value === "object" ? (value as any) : null;
  if (!raw) return null;

  const productQuery = normalizeFeaturedVoiceProductQuery(raw.productQuery);
  const secondaryProductQuery = normalizeFeaturedVoiceProductQuery(
    raw.secondaryProductQuery
  );
  const grams = Math.max(
    0,
    Math.min(50000, Math.round(cleanNumberValue(raw.grams, 0)))
  );
  const milliliters = Math.max(
    0,
    Math.min(100000, Math.round(cleanNumberValue(raw.milliliters, 0)))
  );
  const count = Math.max(
    0,
    Math.min(99, Math.round(cleanNumberValue(raw.count, 0)))
  );
  const countUnitRaw = String(raw.countUnit || "none").toLowerCase();
  const countUnit = (
    ["piece", "packet", "bag", "bottle", "box", "pouch", "unit", "none"] as const
  ).includes(countUnitRaw as any)
    ? (countUnitRaw as FeaturedVoiceGeminiInterpretation["countUnit"])
    : "none";
  const intentRaw = String(raw.intent || "lookup").toLowerCase();
  const intent = (
    [
      "lookup",
      "price",
      "stock",
      "availability",
      "compare_price",
      "payment_price",
      "goni_price",
      "add_to_cart",
      "general",
    ] as const
  ).includes(intentRaw as any)
    ? (intentRaw as FeaturedVoiceGeminiInterpretation["intent"])
    : "lookup";
  const paymentRaw = String(raw.paymentMethod || "none").toLowerCase();
  const paymentMethod = (["card", "cash", "upi", "none"] as const).includes(
    paymentRaw as any
  )
    ? (paymentRaw as FeaturedVoiceGeminiInterpretation["paymentMethod"])
    : "none";
  const confidence = Math.max(
    0,
    Math.min(100, Math.round(cleanNumberValue(raw.confidence, 0)))
  );

  if (
    !productQuery &&
    !secondaryProductQuery &&
    grams <= 0 &&
    milliliters <= 0 &&
    count <= 0
  ) {
    return null;
  }

  return {
    productQuery,
    secondaryProductQuery,
    grams,
    milliliters,
    count,
    countUnit,
    usedPreviousProduct: Boolean(raw.usedPreviousProduct),
    intent,
    paymentMethod,
    confidence,
  };
};

const buildFeaturedVoiceCanonicalTranscript = (
  interpretation: FeaturedVoiceGeminiInterpretation,
  previousProductName = ""
) => {
  const productQuery =
    interpretation.productQuery ||
    normalizeFeaturedVoiceProductQuery(previousProductName);

  if (!productQuery) return "";

  if (interpretation.grams > 0) {
    return `${productQuery} ${interpretation.grams} gram`;
  }

  if (interpretation.milliliters > 0) {
    const volumeLabel =
      interpretation.milliliters % 1000 === 0
        ? `${interpretation.milliliters / 1000} litre`
        : `${interpretation.milliliters} ml`;
    return `${productQuery} ${volumeLabel}`;
  }

  if (interpretation.count > 0 && interpretation.countUnit !== "none") {
    return `${productQuery} ${interpretation.count} ${interpretation.countUnit}`;
  }

  return productQuery;
};

type FeaturedVoiceRankedProduct = {
  product: Product;
  score: number;
};

const featuredVoiceCompactText = (value: unknown) =>
  normalizeVoiceSearchText(value).replace(/\s+/g, "");

const featuredVoiceLevenshtein = (leftValue: string, rightValue: string) => {
  const left = leftValue.slice(0, 64);
  const right = rightValue.slice(0, 64);
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost =
        left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + substitutionCost
      );
    }
    previous = current;
  }

  return previous[right.length];
};

const featuredVoiceSimilarity = (leftValue: string, rightValue: string) => {
  const left = featuredVoiceCompactText(leftValue);
  const right = featuredVoiceCompactText(rightValue);
  const maxLength = Math.max(left.length, right.length);
  if (!maxLength) return 1;
  return 1 - featuredVoiceLevenshtein(left, right) / maxLength;
};

const featuredVoiceNameVariants = (product: Product) =>
  [
    product.name,
    (product as any).clientName,
    (product as any).tallyGivenName,
  ]
    .map(normalizeVoiceSearchText)
    .filter(Boolean);

const rankFeaturedVoiceProductMatches = (
  catalog: Product[],
  rawQuery: string
): FeaturedVoiceRankedProduct[] => {
  const query = normalizeVoiceSearchText(rawQuery);
  if (!query) return [];

  const queryCompact = featuredVoiceCompactText(query);
  const queryTokens = query.split(/\s+/).filter((token) => token.length >= 2);
  const expandedTokens = expandVoiceSearchTokens(query);
  const strongMatches: FeaturedVoiceRankedProduct[] = [];
  const fuzzyMatches: FeaturedVoiceRankedProduct[] = [];

  for (const product of catalog) {
    const names = featuredVoiceNameVariants(product);
    if (!names.length) continue;

    const haystack = productSearchHaystack(product);
    let score = 0;

    for (const name of names) {
      const compactName = featuredVoiceCompactText(name);

      if (name === query) {
        score = Math.max(score, 1000);
      } else if (name.startsWith(`${query} `) || name.startsWith(query)) {
        score = Math.max(score, 930);
      } else if (name.includes(query)) {
        score = Math.max(score, 890);
      } else if (
        queryCompact.length >= 4 &&
        compactName.includes(queryCompact)
      ) {
        // Handles speech spacing such as "mata ji" -> "mataji".
        score = Math.max(score, 850);
      }
    }

    const directTokenHits = queryTokens.filter((token) => haystack.includes(token));
    if (queryTokens.length && directTokenHits.length === queryTokens.length) {
      score = Math.max(score, 800 + Math.min(40, queryTokens.length * 8));
    } else if (queryTokens.length > 1) {
      const ratio = directTokenHits.length / queryTokens.length;
      if (ratio >= 0.66) score = Math.max(score, 690 + Math.round(ratio * 70));
    }

    const expandedHits = expandedTokens.filter(
      (token) => token.length >= 2 && haystack.includes(token)
    );
    if (expandedTokens.length && expandedHits.length) {
      const ratio = expandedHits.length / expandedTokens.length;
      if (ratio >= 0.5) score = Math.max(score, 650 + Math.round(ratio * 60));
    }

    const keywordText = normalizeVoiceSearchText((product as any).relatedKeywords || "");
    if (keywordText && keywordText.includes(query)) {
      score = Math.max(score, 720);
    }

    const categoryTextValue = normalizeVoiceSearchText(product.category);
    if (categoryTextValue && categoryTextValue === query) {
      score = Math.max(score, 610);
    }

    if (score >= 600) {
      strongMatches.push({ product, score });
      continue;
    }

    // Conservative fuzzy fallback only. It is deliberately ignored whenever
    // any stronger catalog match exists for the spoken phrase.
    if (queryCompact.length < 4) continue;

    let bestSimilarity = 0;
    for (const name of names) {
      const nameTokens = name.split(/\s+/).filter(Boolean);
      for (const token of nameTokens) {
        if (token.length < 4) continue;
        bestSimilarity = Math.max(
          bestSimilarity,
          featuredVoiceSimilarity(query, token)
        );
      }
      bestSimilarity = Math.max(
        bestSimilarity,
        featuredVoiceSimilarity(query, name)
      );
    }

    const fuzzyThreshold = queryCompact.length >= 6 ? 0.68 : 0.74;
    if (bestSimilarity >= fuzzyThreshold) {
      fuzzyMatches.push({
        product,
        score: 450 + Math.round(bestSimilarity * 100),
      });
    }
  }

  const source = strongMatches.length ? strongMatches : fuzzyMatches;
  const seen = new Set<string>();

  return source
    .sort((left, right) =>
      right.score - left.score ||
      cleanTextValue(left.product.name, "").localeCompare(
        cleanTextValue(right.product.name, ""),
        undefined,
        { numeric: true, sensitivity: "base" }
      )
    )
    .filter((entry) => {
      if (seen.has(entry.product.id)) return false;
      seen.add(entry.product.id);
      return true;
    })
    // v50: keep a slightly wider candidate pool so an exact spoken pack
    // variant (for example "1kg") can be promoted before the final top 3.
    .slice(0, 12);
};

// v58: conservative token-level catalog rescue for speech-to-text spelling
// variations. It never invents products; it only ranks names already present in
// the loaded AmitRJMart catalog.
const rankFeaturedVoiceCatalogRescue = (
  catalog: Product[],
  rawQuery: string
): FeaturedVoiceRankedProduct[] => {
  const query = normalizeFeaturedVoiceProductQuery(rawQuery);
  const queryTokens = query
    .split(/\s+/)
    .filter((token) => token.length >= 2);
  if (!queryTokens.length) return [];

  const rescued: FeaturedVoiceRankedProduct[] = [];

  for (const product of catalog) {
    const nameText = normalizeVoiceSearchText(
      [
        product.name,
        (product as any).clientName,
        (product as any).tallyGivenName,
        (product as any).relatedKeywords,
        (product as any).imageAlt,
      ]
        .filter(Boolean)
        .join(" "),
    );
    const nameTokens = Array.from(
      new Set(nameText.split(/\s+/).filter((token) => token.length >= 2))
    );
    if (!nameTokens.length) continue;

    let matched = 0;
    let similarityTotal = 0;

    for (const queryToken of queryTokens) {
      let best = nameTokens.some(
        (token) => token === queryToken || token.includes(queryToken) || queryToken.includes(token)
      )
        ? 1
        : 0;

      if (best < 1 && queryToken.length >= 4) {
        for (const nameToken of nameTokens) {
          if (nameToken.length < 3) continue;
          best = Math.max(best, featuredVoiceSimilarity(queryToken, nameToken));
        }
      }

      const threshold = queryToken.length >= 7 ? 0.66 : queryToken.length >= 5 ? 0.7 : 0.76;
      if (best >= threshold) {
        matched += 1;
        similarityTotal += best;
      }
    }

    const required = queryTokens.length === 1
      ? 1
      : Math.max(1, Math.ceil(queryTokens.length * 0.67));
    if (matched < required) continue;

    const coverage = matched / queryTokens.length;
    const avgSimilarity = matched ? similarityTotal / matched : 0;
    const score = Math.round(560 + coverage * 90 + avgSimilarity * 80);
    rescued.push({ product, score });
  }

  return rescued
    .sort((left, right) =>
      right.score - left.score ||
      cleanTextValue(left.product.name, "").localeCompare(
        cleanTextValue(right.product.name, ""),
        undefined,
        { numeric: true, sensitivity: "base" }
      )
    )
    .slice(0, 12);
};

const formatPackLabel = (grams?: number | null) => {
  if (!grams) return "";
  if (grams >= 1000) {
    const kg = grams / 1000;
    return Number.isInteger(kg) ? `${kg}kg` : `${kg.toFixed(1)}kg`;
  }
  return `${grams}gm`;
};

const categoryKey = (category: unknown) => cleanTextValue(category, "").toLowerCase();

const isRiceCategoryProduct = (product?: Product | null) => {
  if (!product) return false;
  const values = [
    (product as any).category,
    (product as any).websiteCategory,
    (product as any).tallyGroup,
    (product as any).tallyCategory,
  ].map((value) => categoryKey(value));
  return values.some((value) =>
/\b(?:rice|chawal|chaval)\b|ચોખા|चावल/.test(value)
  );
};

const isPackManagedCategory = (category: unknown) => {
  const text = categoryKey(category);
  return (
    text.includes("dal") ||
    text.includes("rice") ||
    text.includes("khatol") ||
    text.includes("kathor") ||
    text.includes("dry") ||
    text.includes("fruit") ||
    text.includes("દાળ") ||
    text.includes("ચોખા") ||
    text.includes("ખટોળ") ||
    text.includes("કઠોળ") ||
    text.includes("दाल") ||
    text.includes("चावल") ||
    text.includes("खटोल") ||
    text.includes("कठोर")
  );
};

const defaultPackOptionsForProduct = (product?: Product | null): number[] => {
  const text = categoryKey(product?.category);

  if (text.includes("dal") || text.includes("દાળ") || text.includes("दाल")) {
    return [250, 500, 1000, 2000, 5000, 10000];
  }

  if (text.includes("dry") || text.includes("fruit")) {
    return [100, 250, 500, 1000, 5000];
  }

  if (text.includes("rice") || text.includes("ચોખા") || text.includes("चावल")) {
    return [250, 500, 1000, 5000, 10000];
  }

  if (
    text.includes("khatol") ||
    text.includes("kathor") ||
    text.includes("ખટોળ") ||
    text.includes("કઠોળ") ||
    text.includes("खटोल") ||
    text.includes("कठोर")
  ) {
    return [250, 500, 1000];
  }

  return [];
};

function customerKgPackOptions(product: any): number[] {
  if (!product || clientStockUnitKind(product.unit) !== "kg") return [];
  const categories = [product.category, product.websiteCategory, product.tallyGroup, product.tallyCategory]
    .map(value => String(value || "").toLowerCase());
  if (categories.some(text => /\b(?:rice|chawal|chaval)\b|ચોખા|चावल/.test(text))) {
    return [1000];
  }
  if (categories.some(text => /\b(?:kathor|khatol|kathol)\b|ખટોળ|કઠોળ|खटोल|कठोर|कठोल/.test(text))) {
    return [1000, 500];
  }
  return [];
}

const getPackOptions = (product?: Product | null): number[] => {
  if (!product) return [];
  const pricingBatch = String((product as any).pricingBatch || "A");
  const kgDefaults = customerKgPackOptions(product);
  if (kgDefaults.length) {
    // Non-B fractional packs require a price generated by the server's existing
    // Tally pack-pricing rules. Never charge a full kg for an unpriced 500gm pack.
    return kgDefaults.filter(grams => grams === 1000 || pricingBatch === "B" ||
      cleanNumberValue((product as any).packPrices?.[String(grams)], 0) > 0);
  }
  // Every kilogram-unit product keeps a safe 1kg customer choice. This uses
  // the existing base/pack price calculation and does not create a new price.
  if (clientStockUnitKind(product.unit) === "kg") return [1000];
  const isManaged = pricingBatch === "B";
  if (!isManaged || isClientSinglePackProduct(product)) return [];

  const fromAdmin: number[] = Array.isArray((product as any).packOptionsGrams)
    ? (product as any).packOptionsGrams
        .map((value: unknown) => Math.round(cleanNumberValue(value, 0)))
        .filter((value: number) => value >= 10 && value <= 50000)
    : [];

  const options: number[] = fromAdmin.length
    ? fromAdmin
    : defaultPackOptionsForProduct(product);

  return Array.from(new Set<number>(options)).sort((x, y) => x - y);
};

const normalizeClientGoniSizeKg = (value: unknown, fallback = 30) => {
  const numeric = cleanNumberValue(value, fallback);
  return Math.max(1, Math.min(50, Math.round(numeric * 100) / 100));
};

const inferClientGoniSizeKg = (product?: Product | null): number | null => {
  if (!product) return null;
  const texts = [
    String((product as any).tallyGivenName || ""),
    String((product as any).name || ""),
    String((product as any).tallyName || ""),
    String((product as any).description || ""),
  ];
  for (const text of texts) {
    const match = text.match(/(?:^|[^0-9])(\d+(?:\.\d+)?)\s*(?:KGS?|KG|KILOGRAMS?)(?=$|[^A-Z])/i);
    if (!match) continue;
    const size = Number(match[1]);
    if (Number.isFinite(size) && size >= 15 && size <= 50) return size;
  }
  return null;
};

const getGoniSizeKg = (product?: Product | null) => {
  const stored = cleanNumberValue((product as any)?.goniSizeKg, 0);
  if (stored > 0) return normalizeClientGoniSizeKg(stored);
  const inferred = inferClientGoniSizeKg(product);
  return normalizeClientGoniSizeKg(inferred || 30);
};

const getGoniGrams = (product?: Product | null) =>
  Math.round(getGoniSizeKg(product) * 1000);

const getRateDisplayPriority = (product?: Product | null): "one_kg" | "goni" =>
  String((product as any)?.rateDisplayPriority || "").toLowerCase() === "goni"
    ? "goni"
    : "one_kg";

const hasGoniOption = (product?: Product | null) => {
  if (!product) return false;

  // The server remains the source of truth for category/product visibility.
  // Customer UI can therefore support validated Rice, Wheat and Besan goni rates.
  if (clientStockUnitKind(product.unit) !== "kg" || (product as any).goniEnabled !== true ||
      (product as any).customerGoniEnabled === false) return false;

  const rawDiscount = (product as any).goniDiscountPercent;
  const discount =
    rawDiscount !== null && rawDiscount !== undefined && String(rawDiscount).trim() !== ""
      ? Number(rawDiscount)
      : NaN;
  return (
    Number.isFinite(discount) &&
    discount >= 0 &&
    discount <= 100 &&
    getGoniSizeKg(product) > 0 &&
    calculateGoniPrice(product) > 0
  );
};

const isSelectedGoniPack = (product?: Product | null, grams?: number | null) =>
  Boolean(
    product &&
    hasGoniOption(product) &&
    Math.round(cleanNumberValue(grams, 0)) === getGoniGrams(product)
  );

const calculateGoniPrice = (product: Product) => {
  const storedPrice = cleanNumberValue((product as any).goniPrice, 0);
  if (storedPrice > 0) {
    const normalizedStored = Math.round((storedPrice + Number.EPSILON) * 100) / 100;
    const storedFloor = Math.floor(normalizedStored);
    const storedDecimal = Math.round((normalizedStored - storedFloor + Number.EPSILON) * 100) / 100;
    return storedDecimal >= 0.5 ? storedFloor + 1 : normalizedStored;
  }

  const mrpPerKg = cleanNumberValue(
    (product as any).baseMrp,
    cleanNumberValue(product.price, 0)
  );
  const sizeKg = getGoniSizeKg(product);
  const discount = Math.max(
    0,
    Math.min(100, cleanNumberValue((product as any).goniDiscountPercent, 0))
  );
  const raw = Math.max(0, mrpPerKg * sizeKg * (1 - discount / 100));
  const normalized = Math.round((raw + Number.EPSILON) * 100) / 100;
  const floorValue = Math.floor(normalized);
  const decimalPart = Math.round((normalized - floorValue + Number.EPSILON) * 100) / 100;
  return Math.max(1, decimalPart >= 0.5 ? floorValue + 1 : normalized);
};

const formatProductPackLabel = (product: Product, grams?: number | null) =>
  isSelectedGoniPack(product, grams)
    ? `Goni ${getGoniSizeKg(product)}kg`
    : formatPackLabel(grams);

const roundQuantitySellingPrice = (value: number) => {
  const safe = Math.max(0, cleanNumberValue(value, 0));
  const normalized = Math.round((safe + Number.EPSILON) * 100) / 100;
  const floorValue = Math.floor(normalized);
  const decimalPart = Math.round((normalized - floorValue + Number.EPSILON) * 100) / 100;
  return decimalPart >= 0.5 ? floorValue + 1 : normalized;
};

const calculateQuantityMrpFromOneKg = (
  oneKgMrp: number,
  grams: number
) => {
  const mrp = Math.max(0, cleanNumberValue(oneKgMrp, 0));
  const requestedGrams = Math.round(cleanNumberValue(grams, 0));

  if (mrp <= 0 || requestedGrams <= 0) return 0;

  const divisorByWeight: Record<number, number> = {
    100: 10,
    250: 4,
    500: 2,
    1000: 1,
  };

  const divisor = divisorByWeight[requestedGrams];

  if (divisor) {
    return Math.round((mrp / divisor) * 100) / 100;
  }

  return Math.round((mrp * requestedGrams / 1000) * 100) / 100;
};

const calculateQuantitySellingPrice = (
  oneKgMrp: number,
  grams: number,
  discountPercent: number
) => {
  const quantityMrp = calculateQuantityMrpFromOneKg(oneKgMrp, grams);
  const discount = Math.max(0, Math.min(100, cleanNumberValue(discountPercent, 0)));
  return roundQuantitySellingPrice(
    quantityMrp - ((quantityMrp * discount) / 100)
  );
};

const calculatePackPrice = (product: Product, grams?: number | null) => {
  const basePrice = roundQuantitySellingPrice(cleanNumberValue(product.price, 0));
  if (!grams) return basePrice;

  if (isSelectedGoniPack(product, grams)) {
    return calculateGoniPrice(product);
  }

  const pricingBatch = String((product as any).pricingBatch || "A");
  if (pricingBatch !== "B") {
    if (grams === 500 && customerKgPackOptions(product).includes(500)) {
      const storedPackPrice = cleanNumberValue((product as any).packPrices?.["500"], 0);
      if (storedPackPrice > 0) return roundQuantitySellingPrice(storedPackPrice);
    }
    return basePrice;
  }

  const key = String(Math.round(cleanNumberValue(grams, 0)));
  const packPrices = (product as any).packPrices || {};
  const packPrice = cleanNumberValue(packPrices[key], 0);

  if (packPrice > 0) return roundQuantitySellingPrice(packPrice);

  const baseMrp = cleanNumberValue(
    (product as any).baseMrp,
    basePrice
  );
  const packDiscounts = (product as any).packDiscounts || {};
  const discount = cleanNumberValue(packDiscounts[key], 0);

  // Exact quantity formula:
  // 1kg = MRP
  // 500gm = MRP / 2
  // 250gm = MRP / 4
  // 100gm = MRP / 10
  // Then apply that quantity's Tally Disc% and round only .50-.99 upward.
  return Math.max(
    1,
    calculateQuantitySellingPrice(baseMrp, grams, discount)
  );
};

const getGoniRateBreakdown = (product?: Product | null) => {
  if (!product || !hasGoniOption(product)) return null;

  const sizeKg = getGoniSizeKg(product);
  const totalPrice = calculateGoniPrice(product);
  const retailOneKgPrice = calculatePackPrice(product, 1000);
  if (sizeKg <= 0 || totalPrice <= 0 || retailOneKgPrice <= 0) return null;

  return {
    sizeKg,
    totalPrice,
    goniPerKg: Math.round(((totalPrice / sizeKg) + Number.EPSILON) * 100) / 100,
    retailOneKgPrice,
  };
};

const hasDualPaymentPrice = (product?: Product | null) => {
  if (!product || (product as any).dualPaymentPricing !== true) return false;
  const cash = cleanNumberValue((product as any).cashPrice, 0);
  const upi = cleanNumberValue((product as any).upiPrice, 0);
  return cash > 0 && upi > 0 && Math.abs(cash - upi) >= 0.5;
};

const calculatePaymentPackPrice = (
  product: Product,
  grams: number | null | undefined,
  payment: PaymentChoice
) => {
  const fallback = calculatePackPrice(product, grams);
  if (isSelectedGoniPack(product, grams)) return fallback;
  if (grams === 500 && customerKgPackOptions(product).includes(500) &&
      String((product as any).pricingBatch || "A") !== "B") return fallback;
  if (!hasDualPaymentPrice(product)) return fallback;

  const base = payment === "Card"
    ? cleanNumberValue((product as any).cashPrice, 0)
    : cleanNumberValue((product as any).upiPrice, 0);
  if (base <= 0) return fallback;

  const requestedGrams = Math.max(0, Math.round(cleanNumberValue(grams, 0)));
  if (String((product as any).pricingBatch || "A") === "B" && requestedGrams > 0) {
    return Math.max(1, roundQuantitySellingPrice(base * (requestedGrams / 1000)));
  }

  return roundQuantitySellingPrice(base);
};

const calculatePaymentDisplayedDiscount = (
  product: Product,
  grams: number | null | undefined,
  payment: PaymentChoice
) => {
  const mrp = calculatePackMrp(product, grams);
  const price = calculatePaymentPackPrice(product, grams, payment);
  if (mrp <= 0 || price <= 0 || price >= mrp) return 0;
  return Math.round((((mrp - price) / mrp) * 100) * 100) / 100;
};

const calculatePackMrp = (product: Product, grams?: number | null) => {
  const baseMrp = cleanNumberValue(
    (product as any).baseMrp,
    cleanNumberValue(product.price, 0)
  );

  if (!grams) return baseMrp;
  if (isSelectedGoniPack(product, grams)) {
    return cleanNumberValue(
      (product as any).goniMrp,
      baseMrp * getGoniSizeKg(product)
    );
  }

  const key = String(Math.round(cleanNumberValue(grams, 0)));
  const packMrp = cleanNumberValue((product as any).packMrp?.[key], 0);
  return packMrp > 0
    ? packMrp
    : calculateQuantityMrpFromOneKg(baseMrp, grams);
};

const calculateDisplayedDiscount = (product: Product, grams?: number | null) => {
  const mrp = calculatePackMrp(product, grams);
  const price = calculatePackPrice(product, grams);
  if (mrp <= 0 || price <= 0 || price >= mrp) return 0;
  return Math.round((((mrp - price) / mrp) * 100) * 100) / 100;
};

type ClientStockUnitKind = "kg" | "gram" | "count" | "litre" | "other";

const clientStockUnitKind = (value: unknown): ClientStockUnitKind => {
  const rawUnit = cleanTextValue(value, "").toLocaleLowerCase("en-IN").trim();
  const unit = rawUnit.replace(/[^a-z]/g, "");

  if (
    ["kg", "kgs", "kilogram", "kilograms"].includes(unit) ||
    /(?:^|[^a-z])(?:kg|kgs|kilogram|kilograms)(?:$|[^a-z])/.test(rawUnit) ||
    /(?:किलो|किलोग्राम|किग्रा|કિલો|કિગ્રા)/.test(rawUnit)
  ) return "kg";
  if (
    ["g", "gm", "gms", "gram", "grams"].includes(unit) ||
    /(?:^|[^a-z])(?:g|gm|gms|gram|grams)(?:$|[^a-z])/.test(rawUnit) ||
    /(?:ग्राम|ग्रा|ગ્રામ)/.test(rawUnit)
  ) return "gram";
  if (
    ["l", "ltr", "ltrs", "litre", "litres", "liter", "liters"].includes(unit) ||
    /(?:^|[^a-z])(?:l|ltr|ltrs|litre|litres|liter|liters)(?:$|[^a-z])/.test(rawUnit) ||
    /(?:लीटर|लिटर|લિટર)/.test(rawUnit)
  ) return "litre";
  if (
    [
      "pc", "pcs", "piece", "pieces", "no", "nos", "number", "numbers",
      "bag", "bags", "pkt", "pkts", "packet", "packets", "pack", "packs",
      "pkg", "pkgs", "bottle", "bottles", "box", "boxes", "unit", "units", "doz", "dozen",
      "pair", "pairs", "case", "cases", "tin", "tins", "pouch", "pouches",
      "can", "cans", "jar", "jars",
    ].includes(unit) ||
    /(?:नग|पीस|पिस|નંગ|પીસ)/.test(rawUnit)
  ) return "count";

  return "other";
};

const clientFixedWeightPackGrams = (product?: Product | null): number | null => {
  if (!product) return null;
  const text = String((product as any).tallyGivenName || product.name || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const matches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(kilograms?|kgs?|kg|grams?|gms?|gm|g)(?![a-z])/gi)];
  if (!matches.length) return null;
  const match = matches[matches.length - 1];
  const amount = Number(match[1]);
  const unit = String(match[2] || "").toLowerCase();
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const grams = unit.startsWith("kg") || unit.startsWith("kilogram") ? amount * 1000 : amount;
  const rounded = Math.round(grams);
  return rounded >= 10 && rounded <= 50000 ? rounded : null;
};

const clientFixedVolumePackMl = (product?: Product | null): number | null => {
  if (!product) return null;

  const text = [
    (product as any).tallyGivenName,
    (product as any).clientName,
    product.name,
    product.unit,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const matches = Array.from(
    text.matchAll(
      /(?:^|\s)(\d+(?:\.\d+)?)\s*(ml|milliliters?|millilitres?|l|ltr|ltrs|litre|litres|liter|liters)(?=\s|$)/gi
    )
  );

  for (const match of matches) {
    const amount = Number(match[1]);
    const unit = String(match[2] || "").toLowerCase();
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const ml =
      /^(?:l|ltr|ltrs|litre|litres|liter|liters)$/.test(unit)
        ? amount * 1000
        : amount;
    const rounded = Math.round(ml);
    if (rounded >= 50 && rounded <= 100000) return rounded;
  }

  return null;
};

const formatFeaturedVoiceVolumeLabel = (milliliters: number) => {
  const ml = Math.max(0, Math.round(cleanNumberValue(milliliters, 0)));
  if (!ml) return "";
  if (ml % 1000 === 0) return `${ml / 1000}L`;
  return `${ml}ml`;
};

const isClientSinglePackProduct = (product?: Product | null) => {
  if (!product) return false;
  const kind = clientStockUnitKind(product.unit);
  if (kind === "count" || kind === "litre") return true;
  return (kind === "kg" || kind === "gram") && clientFixedWeightPackGrams(product) !== null;
};

const stockConsumedByPack = (product: Product, grams?: number | null) => {
  const kind = clientStockUnitKind(product.unit);
  const fixedPackGrams =
    kind === "kg" || kind === "gram"
      ? clientFixedWeightPackGrams(product)
      : null;
  const requestedGrams = Math.max(
    0,
    cleanNumberValue(grams, 0) || cleanNumberValue(fixedPackGrams, 0)
  );

  if (requestedGrams > 0 && kind === "kg") return requestedGrams / 1000;
  if (requestedGrams > 0 && kind === "gram") return requestedGrams;
  return 1;
};

const cartStockConsumptionForProduct = (
  items: any[],
  productId: string
) =>
  items.reduce((total, item) => {
    if (String(item?.product?.id || "") !== String(productId || "")) return total;
    const perPack = stockConsumedByPack(item.product, item.packGrams || null);
    const quantity = Math.max(0, cleanNumberValue(item.quantity, 0));
    return total + (perPack * quantity);
  }, 0);

const availableAdditionalPacks = (
  product: Product,
  grams: number | null | undefined,
  items: any[]
) => {
  const stock = Math.max(0, cleanNumberValue(product.stock, 0));
  const used = cartStockConsumptionForProduct(items, product.id);
  const remaining = Math.max(0, stock - used);
  const perPack = Math.max(0.000001, stockConsumedByPack(product, grams));

  return Math.max(0, Math.floor((remaining + 0.000001) / perPack));
};

const cartUnitPrice = (item: any) => roundQuantitySellingPrice(
  cleanNumberValue(item?.unitPrice, calculatePackPrice(item.product, item.packGrams))
);
const cartLineOriginalTotal = (item: any) => cartUnitPrice(item) * Math.max(1, cleanNumberValue(item?.quantity, 1));
const cartLineDiscount = (item: any) => Math.max(0, cleanNumberValue(item?.smartSavingLineDiscount, 0));
const cartLineTotal = (item: any) => Math.max(0, cartLineOriginalTotal(item) - cartLineDiscount(item));

const checkoutUnitPrice = (item: any, payment: PaymentChoice) => {
  // Smart Saving suggested products keep their negotiated offer price. For normal
  // cart lines, Cash/UPI Tally prices are selected only when both exist.
  if ((item as any).smartSavingSuggestedProduct) return cartUnitPrice(item);
  return calculatePaymentPackPrice(item.product, item.packGrams || null, payment);
};
const checkoutLineOriginalTotal = (item: any, payment: PaymentChoice) =>
  checkoutUnitPrice(item, payment) * Math.max(1, cleanNumberValue(item?.quantity, 1));
const checkoutLineTotal = (item: any, payment: PaymentChoice) =>
  Math.max(0, checkoutLineOriginalTotal(item, payment) - cartLineDiscount(item));

const cartKey = (productId: string, packGrams?: number | null) => `${productId}::${packGrams || 0}`;

const normalizeTallyCodeInput = (value: string | string[]) => {
  const output: string[] = [];
  const values = Array.isArray(value)
    ? value
    : String(value || "").split(/[,\s|]+/);

  values
    .map((item) => String(item || "").trim().toUpperCase())
    .filter(Boolean)
    .forEach((item) => {
      const cleanNumber = item.replace(/#/g, "");
      const code = /^\d+$/.test(cleanNumber) ? `##${cleanNumber}` : item;
      if (
        (/^##[A-Z0-9_-]+$/.test(code) || /^WG::[A-F0-9]{16}$/.test(code)) &&
        !output.includes(code)
      ) {
        output.push(code);
      }
    });

  return output;
};

const defaultCategoryForTallyCode = (code: string) => {
  const defaults: Record<string, string> = {
    "##1": "Khatol Group",
    "##2": "Dal Group",
    "##3": "Oil Group",
    "##4": "Rice Group",
    "##5": "Aata Group",
  };
  return defaults[code] || "";
};

const productStockRank = (product: Product) => (cleanNumberValue((product as any).stock, 0) > 0 ? 0 : 1);
const productPlacementRank = (product: Product, fallback: number) => {
  const saved = Number((product as any).storefrontSequence);
  return Number.isFinite(saved) && saved >= 0 ? saved : fallback;
};
const productPriceValue = (product: Product) => {
  const cash = cleanNumberValue((product as any).cashPrice, 0);
  const upi = cleanNumberValue((product as any).upiPrice, 0);
  if ((product as any).dualPaymentPricing === true && cash > 0 && upi > 0) {
    return Math.min(cash, upi);
  }
  return cleanNumberValue((product as any).price, 0);
};
const productPopularityScore = (product: Product) =>
  cleanNumberValue((product as any).popularityScore, cleanNumberValue((product as any).soldQuantity, 0));

const productUpdateTime = (product: Product) => {
  const dateValue =
    (product as any).updatedAt ||
    (product as any).lastUpdatedAt ||
    (product as any).lastSyncedFromTally ||
    (product as any).createdAt ||
    "";
  const timestamp = new Date(dateValue).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const compareProductsBySort = (
  left: { prod: Product; index: number },
  right: { prod: Product; index: number },
  sort: ProductSortOption
) => {
  const stockDiff = productStockRank(left.prod) - productStockRank(right.prod);
  if (stockDiff !== 0) return stockDiff;

  if (sort === "priceHigh") {
    return productPriceValue(right.prod) - productPriceValue(left.prod) || left.index - right.index;
  }

  if (sort === "priceLow") {
    return productPriceValue(left.prod) - productPriceValue(right.prod) || left.index - right.index;
  }

  if (sort === "popular") {
    return productPopularityScore(right.prod) - productPopularityScore(left.prod) || left.index - right.index;
  }

  if (sort === "lessPopular") {
    return productPopularityScore(left.prod) - productPopularityScore(right.prod) || left.index - right.index;
  }

  return left.index - right.index;
};

const STANDARD_DELIVERY_FEE = 20;
const DEFAULT_FREE_DELIVERY_THRESHOLD = 1999;
const getDeliveryLine = (cartLength: number, productSubtotal = 0, freeDeliveryThreshold = DEFAULT_FREE_DELIVERY_THRESHOLD) => {
  if (cartLength <= 0) return 0;
  const threshold = Math.max(0, cleanNumberValue(freeDeliveryThreshold, DEFAULT_FREE_DELIVERY_THRESHOLD));
  if (threshold <= 0) return 0;
  return productSubtotal + 0.000001 >= threshold ? 0 : STANDARD_DELIVERY_FEE;
};

const FEATURED_YOUTUBE_VIDEO_ID = "o3rwDVKSQU4";
const FEATURED_YOUTUBE_VIDEO_URL = `https://www.youtube.com/watch?v=${FEATURED_YOUTUBE_VIDEO_ID}`;
const FEATURED_YOUTUBE_INTERVAL_MS = 7 * 60 * 1000;

function FeaturedYouTubePromo({
  open,
  onEnded,
}: {
  open: boolean;
  onEnded: () => void;
}) {
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const onEndedRef = useRef(onEnded);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;

    let cancelled = false;

    const createPlayer = () => {
      if (cancelled || !playerMountRef.current) return;
      const YT = (window as any).YT;
      if (!YT?.Player) return;
      if (playerRef.current) return;

      playerRef.current = new YT.Player(playerMountRef.current, {
        videoId: FEATURED_YOUTUBE_VIDEO_ID,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          playsinline: 1,
          modestbranding: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            try {
              event.target.playVideo();
            } catch {
              // Browser autoplay policy may require a manual play click.
            }
          },
          onStateChange: (event: any) => {
            if (event?.data === 0) onEndedRef.current();
          },
        },
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-amitrj-youtube-iframe-api="1"]'
    );

    if ((window as any).YT?.Player) {
      createPlayer();
    } else if (existingScript) {
      const poll = window.setInterval(() => {
        if ((window as any).YT?.Player) {
          window.clearInterval(poll);
          createPlayer();
        }
      }, 100);
      return () => {
        cancelled = true;
        window.clearInterval(poll);
      };
    } else {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.setAttribute("data-amitrj-youtube-iframe-api", "1");
      document.head.appendChild(script);
      const previousReady = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        try {
          previousReady?.();
        } finally {
          createPlayer();
        }
      };
    }

    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy?.();
      } catch {
        // Ignore YouTube player cleanup errors.
      }
      playerRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="featured-youtube-promo-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Amit RJ Mart YouTube video"
    >
      <div className="featured-youtube-promo-card">
        <div className="featured-youtube-promo-header">
          <div>
            <strong>Amit RJ Mart</strong>
            <small>Watch our video</small>
          </div>
          <a
            href={FEATURED_YOUTUBE_VIDEO_URL}
            target="_blank"
            rel="noreferrer"
            className="featured-youtube-promo-link"
          >
            YouTube
          </a>
        </div>
        <div className="featured-youtube-promo-frame">
          <div ref={playerMountRef} className="featured-youtube-promo-player" />
        </div>
        <div className="featured-youtube-promo-footer">
          Video will close automatically when it ends, then Featured Products will continue.
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const {controls: storeControls, setControls: setStoreControls} = useStoreControls();
  const featuredPlaybackRef = useRef<{start:(i:number)=>void;stop:()=>void} | null>(null);
  const featuredCarouselManualResumeTimerRef = useRef<number | null>(null);
  const directFeaturedRouteOpenedRef = useRef("");
  const [user, setUser] = useState<User | null>(null);
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("store");
  const [publicThankYouReceipt, setPublicThankYouReceipt] = useState<PublicThankYouReceipt | null>(null);
  const [publicThankYouLoading, setPublicThankYouLoading] = useState(false);
  const [publicThankYouError, setPublicThankYouError] = useState("");
  const [directThankYouToken] = useState(() => {
    if (typeof window === "undefined") return "";
    const match = window.location.pathname.match(/^\/thank-you\/([A-Za-z0-9_-]+)\/?$/);
    return match?.[1] || "";
  });
  const [cartStage, setCartStage] = useState<CartStage>("review");
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode>(() => {
    if (typeof window === "undefined") return "gu";
    const saved = window.localStorage.getItem("amitrjmart-language") as LanguageCode | null;
    return saved === "hi" || saved === "en" || saved === "gu" ? saved : "gu";
  });
  const [languageReady, setLanguageReady] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("amitrjmart-language-ready") === "1";
  });

  const localizedAlert = (message: unknown) =>
    window.alert(translateSiteText(String(message ?? ""), selectedLanguage));

  const localizedConfirm = (message: unknown) =>
    window.confirm(translateSiteText(String(message ?? ""), selectedLanguage));

  const getAdminOrderAudio = () => {
    if (typeof window === "undefined") return null;

    if (!adminOrderAudioRef.current) {
      const audio = new Audio(ADMIN_ORDER_RINGTONE_PATH);
      audio.preload = "auto";
      audio.volume = 1;
      adminOrderAudioRef.current = audio;
    }

    return adminOrderAudioRef.current;
  };

  const primeAdminOrderRingtone = async (playPreview = false) => {
    const audio = getAdminOrderAudio();
    if (!audio) return false;

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = !playPreview;
      audio.volume = 1;

      await audio.play();

      if (!playPreview) {
        audio.pause();
        audio.currentTime = 0;
      }

      audio.muted = false;
      setAdminOrderSoundReady(true);
      return true;
    } catch {
      audio.muted = false;
      setAdminOrderSoundReady(false);
      return false;
    }
  };

  const playAdminOrderRingtone = async () => {
    if (adminOrderRingtonePlayingRef.current) return;

    const audio = getAdminOrderAudio();
    if (!audio) return;

    adminOrderRingtonePlayingRef.current = true;

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      audio.volume = 1;
      await audio.play();
      setAdminOrderSoundReady(true);

      await new Promise<void>((resolve) => {
        let resolved = false;
        const finish = () => {
          if (resolved) return;
          resolved = true;
          audio.removeEventListener("ended", finish);
          resolve();
        };

        audio.addEventListener("ended", finish, { once: true });
        window.setTimeout(finish, 4000);
      });
    } catch {
      setAdminOrderSoundReady(false);
      setAdminActionError(
        translateSiteText(
          "Your browser blocked the ringtone. Tap Enable order sound once.",
          selectedLanguage
        )
      );
    } finally {
      adminOrderRingtonePlayingRef.current = false;
    }
  };

  const showAdminOrderBrowserNotification = async (
    order: AdminOrderAlertSummary,
    count: number
  ) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const title =
      count > 1
        ? `${count} ${translateSiteText("New orders received", selectedLanguage)}`
        : translateSiteText("New order received", selectedLanguage);

    const body =
      selectedLanguage === "hi"
        ? `${order.customerName} का ऑर्डर ${order.orderNumber}, कुल ${INR.format(order.totalAmount)}।`
        : selectedLanguage === "gu"
          ? `${order.customerName}નો ઓર્ડર ${order.orderNumber}, કુલ ${INR.format(order.totalAmount)}.`
          : `${order.customerName} placed ${order.orderNumber} for ${INR.format(order.totalAmount)}.`;

    const options: NotificationOptions = {
      body,
      tag: `amitrjmart-order-${order.id}`,
      icon: "/amitrjmart-rj-logo.webp",
      badge: "/amitrjmart-rj-logo.webp",
    };

    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration?.showNotification) {
          await registration.showNotification(title, options);
          return;
        }
      }

      new Notification(title, options);
    } catch {
      // In-page alert and ringtone still notify the admin.
    }
  };

  const activateRequiredAdminAlerts = async () => {
    const ready = await primeAdminOrderRingtone(true);

    if ("Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Browser notification permission is controlled by the browser.
      }
    }

    setAdminActionError(
      translateSiteText(
        ready
          ? "Required order alerts active"
          : "Required alerts need one browser click before sound can play.",
        selectedLanguage
      )
    );
  };

  const markOrderSeen = async (orderId: string) => {
    try {
      await api.markAdminOrderSeen(orderId);
    } catch (error) {
      console.error("Order seen update failed:", error);
    }
  };

  const snoozeOrder = async (orderId: string, minutes = ADMIN_ORDER_SNOOZE_MINUTES) => {
    setOrderActionLoadingId(orderId);
    try {
      await api.snoozeAdminOrder(orderId, minutes);
      setAdminLatestOrderAlert((current) =>
        current?.order.id === orderId ? null : current
      );
      setAdminActionError(
        translateSiteText("Reminder snoozed", selectedLanguage)
      );
      await loadOrders();
      if (["admin", "supreme"].includes((user as any)?.role)) {
        const reportResponse = await api.getAdminOrderReport();
        setAdminOrderReport(reportResponse.report);
      }
    } catch (error: any) {
      localizedAlert(error?.message || "Order reminder could not be snoozed.");
    } finally {
      setOrderActionLoadingId("");
    }
  };

  const updateOrderStatus = async (
    orderId: string,
    status: Exclude<OrderFlowStatus, "placed">
  ) => {
    setOrderActionLoadingId(orderId);
    try {
      const response = await api.updateAdminOrderStatus(orderId, status);
      setAdminOrderReport(response.report);
      setOrders((current) =>
        current.map((order) =>
          String(order.id) === String(orderId)
            ? response.order
            : order
        )
      );
      setAdminLatestOrderAlert((current) =>
        current?.order.id === orderId && status === "taken"
          ? null
          : current
      );
      setAdminActionError(
        translateSiteText("Status update saved", selectedLanguage)
      );
    } catch (error: any) {
      localizedAlert(error?.message || "Order status could not be updated.");
    } finally {
      setOrderActionLoadingId("");
    }
  };
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [managementLoginMode, setManagementLoginMode] = useState(false);
  const [managementAuthBusy, setManagementAuthBusy] = useState(false);
  const [customerUsesLegacyPassword, setCustomerUsesLegacyPassword] = useState(false);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSuccessMsg, setAuthSuccessMsg] = useState("");
  // v38: customer must authenticate before entering checkout.
  const [checkoutAfterAuth, setCheckoutAfterAuth] = useState(false);

  // v41: isolated optional Google login state.
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState("");
  const [customerPrivacyAccepted, setCustomerPrivacyAccepted] = useState(false);
  const [customerPin, setCustomerPin] = useState("");
  const [customerAuthBusy, setCustomerAuthBusy] = useState(false);
  const [customerAuthStatus, setCustomerAuthStatus] = useState("");
  const [privacyNotice, setPrivacyNotice] = useState<any>(null);
  const [privacyAccount, setPrivacyAccount] = useState<any>(null);
  const [privacyForm, setPrivacyForm] = useState({ name: "", address: "", area: "" });
  const [privacyMessage, setPrivacyMessage] = useState("");
  const [privacyPhone, setPrivacyPhone] = useState("");
  const [privacyPhonePin, setPrivacyPhonePin] = useState("");
  const [privacyBusy, setPrivacyBusy] = useState(false);

  // v41: customer-controlled review maker state.
  const [reviewMakerOpen, setReviewMakerOpen] = useState(false);
  const [reviewExperienceIds, setReviewExperienceIds] = useState<string[]>([]);
  const [reviewSentenceSeed, setReviewSentenceSeed] = useState(() => Date.now());
  const [reviewTruthConfirmed, setReviewTruthConfirmed] = useState(false);
  const [reviewCopyStatus, setReviewCopyStatus] = useState("");

  const [products, setProducts] = useState<Product[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [voiceSearchText, setVoiceSearchText] = useState("");
  const [voiceSearchError, setVoiceSearchError] = useState("");

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [productSort, setProductSort] = useState<ProductSortOption>("default");

  const [adminSearchTerm, setAdminSearchTerm] = useState("");
  const [adminCategoryFilter, setAdminCategoryFilter] = useState<string>("All");
  const [adminSort, setAdminSort] = useState<AdminSortOption>("default");
  const [productPlacementSaving, setProductPlacementSaving] = useState(false);
  const [productPlacementDirty, setProductPlacementDirty] = useState(false);
  const [productPlacementStatus, setProductPlacementStatus] = useState("");
  const productsRef = useRef<Product[]>([]);
  const productPlacementDirtyRef = useRef(false);
  const productPlacementSaveBusyRef = useRef(false);
  const [productsLoading, setProductsLoading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [descriptionProduct, setDescriptionProduct] = useState<Product | null>(null);
  const [productSheetFullscreen, setProductSheetFullscreen] = useState(false);
  const [homeCarouselFullscreen, setHomeCarouselFullscreen] = useState(false);
  // v83: Featured Products speech/display uses 1kg retail rate + optional Goni total/per-kg rate; microphone removed from fullscreen feature.
  const [featuredCarouselIndex, setFeaturedCarouselIndex] = useState(0);
  const featuredCarouselPreloadedRef = useRef<Set<string>>(new Set());
  const featuredCarouselAnnouncementRef = useRef("");
  // v82: Featured Products uses its own deterministic TTS sequence. It never
  // touches the microphone / SpeechRecognition system used elsewhere on the site.
  const featuredCarouselSpeechTimerRef = useRef<number | null>(null);
  const featuredCarouselSpeechRunRef = useRef(0);
  const [featuredYoutubePromoOpen, setFeaturedYoutubePromoOpen] = useState(false);
  const featuredYoutubePromoTimerRef = useRef<number | null>(null);

  // v48: isolated voice finder state for the Featured Products fullscreen.
  // Match IDs are stored instead of copied product objects so live Tally price
  // and stock refreshes are reflected automatically in the spotlight.
  const [featuredVoiceListening, setFeaturedVoiceListening] = useState(false);
  // v49: this stays enabled while the Featured Products fullscreen is open.
  // Recognition auto-starts/restarts; the customer does not need to tap for every request.
  const [featuredVoiceContinuousEnabled, setFeaturedVoiceContinuousEnabled] = useState(false);
  const [featuredVoiceTranscript, setFeaturedVoiceTranscript] = useState("");
  // v52: raw speech remains customer-visible; resolved transcript is the canonical
  // local/Gemini interpretation used by pack/rate/cart logic.
  const [featuredVoiceResolvedTranscript, setFeaturedVoiceResolvedTranscript] = useState("");
  const [featuredVoiceMatchIds, setFeaturedVoiceMatchIds] = useState<string[]>([]);
  const [featuredVoiceError, setFeaturedVoiceError] = useState("");
  const [featuredVoiceSpeaking, setFeaturedVoiceSpeaking] = useState(false);
  const [featuredVoiceAiThinking, setFeaturedVoiceAiThinking] = useState(false);
  const [featuredVoiceInterpretationSource, setFeaturedVoiceInterpretationSource] =
    useState<"local" | "gemini" | "">("");
  // v58: full-catalog voice matching + robust pending-choice recovery.
  // v57: product/pack clarification + litre/ml follow-up support.
  // v56: natural conversational reply text shown in Featured Products.
  // Pricing/stock facts still come only from existing storefront calculations.
  const [featuredVoiceAssistantReply, setFeaturedVoiceAssistantReply] = useState("");
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const [pwaRuntimeReady, setPwaRuntimeReady] = useState(false);
  const [installMessage, setInstallMessage] = useState("");
  const [sheetQty, setSheetQty] = useState(1);
  const [selectedPackGrams, setSelectedPackGrams] = useState<number | null>(null);
  const [selectedPackIsGoni, setSelectedPackIsGoni] = useState(false);

  const [cart, setCart] = useState<{ product: Product; quantity: number }[]>([]);
  const [smartSavingOffer, setSmartSavingOffer] = useState<any>(null);
  const [smartSavingLoading, setSmartSavingLoading] = useState(false);
  const [declinedSmartSavingIds, setDeclinedSmartSavingIds] = useState<string[]>([]);
  const [paymentChoice, setPaymentChoice] = useState<PaymentChoice>("UPI");
  const [shippingMethod, setShippingMethod] = useState("standard");
  const [deliveryAddressInput, setDeliveryAddressInput] = useState(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem("amitrjmart-delivery-address") || "";
  });
  const [deliveryAreaInput, setDeliveryAreaInput] = useState(() => {
    if (typeof window === "undefined") return "";
    const savedArea = window.localStorage.getItem("amitrjmart-delivery-area") || "";
    return /silvassa/i.test(savedArea) ? savedArea : "";
  });
  const [deliveryPhoneInput, setDeliveryPhoneInput] = useState(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem("amitrjmart-delivery-phone") || "";
  });
  const [checkoutPolicyAccepted, setCheckoutPolicyAccepted] = useState(false);
  const [deliveryWithinFiveKmConfirmed, setDeliveryWithinFiveKmConfirmed] = useState(false);
  const [checkoutPolicy, setCheckoutPolicy] = useState<CheckoutPolicySettings>({
    title: "Order and delivery policy",
    checkboxLabel: "I have read and agree to the order, delivery, cancellation and return policy.",
    policyText: "Expected delivery is 24–48 hours.",
    version: "",
    updatedAt: "",
    updatedBy: "System",
  });
  const [checkoutPolicyLoading, setCheckoutPolicyLoading] = useState(false);
  const [checkoutPolicySaving, setCheckoutPolicySaving] = useState(false);
  const [upiOrderRef, setUpiOrderRef] = useState(() => `AMRJ-${Date.now()}`);
  const [checkoutRequestId, setCheckoutRequestId] = useState(() => `chk-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [orderSuccessDetails, setOrderSuccessDetails] = useState<{
    orderId?: string;
    orderNumber: string;
    orderStatus: OrderFlowStatus;
    totalAmount: number;
    tallyStatus: string;
    vouchId?: string;
    customerPhone?: string;
    expectedDelivery?: string;
    paymentMethod?: PaymentChoice;
    upiPaymentLink?: string;
    paymentStatus?: "paid" | "pay_on_delivery";
    paymentProviderOrderId?: string;
    receiptToken?: string;
    thankYouUrl?: string;
    whatsappConfirmation?: {
      redirectUrl: string;
      message: string;
      invoiceUrl: string;
      customerPhone: string;
      deliveryStatus: string;
    };
  } | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [adminOrderSoundReady, setAdminOrderSoundReady] = useState(false);
  const [adminLatestOrderAlert, setAdminLatestOrderAlert] = useState<{
    order: AdminOrderAlertSummary;
    count: number;
  } | null>(null);
  const [adminOrderReport, setAdminOrderReport] = useState<AdminOrderReport | null>(null);
  const [orderActionLoadingId, setOrderActionLoadingId] = useState("");

  const adminOrderAudioRef = useRef<HTMLAudioElement | null>(null);
  const adminOrderPollBusyRef = useRef(false);
  const featuredVoiceRecognitionRef = useRef<any>(null);
  const featuredVoiceUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const featuredVoiceAutoStartRef = useRef<(() => void) | null>(null);
  const featuredVoiceShouldListenRef = useRef(false);
  const featuredVoiceRestartTimerRef = useRef<number | null>(null);
  const featuredVoiceSpeechPauseRef = useRef(false);
  const featuredVoiceLastHandledRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const featuredVoiceGeminiAbortRef = useRef<AbortController | null>(null);
  const featuredVoiceGeminiRequestSeqRef = useRef(0);
  const featuredVoiceReplyAbortRef = useRef<AbortController | null>(null);
  const featuredVoiceTtsAbortRef = useRef<AbortController | null>(null);
  const featuredVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const featuredVoiceAudioUrlRef = useRef("");
  const featuredVoiceConversationRef = useRef<Array<{ role: "user" | "assistant"; text: string }>>([]);
  // v57: remembers only the current unresolved product/pack choices so a reply like
  // "5 litre" can select the correct item without repeating the brand name.
  const featuredVoicePendingChoiceRef = useRef<{
    productIds: string[];
    labels: string[];
    familyName: string;
    mode: "variant" | "pack" | "";
  }>({ productIds: [], labels: [], familyName: "", mode: "" });
  const featuredVoiceMountedRef = useRef(true);
  const adminOrderRingtonePlayingRef = useRef(false);
  const adminLastAlertSignatureRef = useRef("");
  const adminLastRingAtRef = useRef(0);

  const [supportChats, setSupportChats] = useState<any[]>([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportSubject, setSupportSubject] = useState("Complaint");
  const [supportMessage, setSupportMessage] = useState("");
  const [selectedSupportChatId, setSelectedSupportChatId] = useState<string | null>(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: "",
    clientName: "",
    imageUrl: "",
    hdImageUrl: "",
    imagePublicId: "",
    imageAlt: "",
    packOptionsGrams: [],
    goniEnabled: false,
    rateDisplayPriority: "one_kg" as "one_kg" | "goni",
    goniSizeKg: 30,
    goniDiscountPercent: null as number | null,
    tallyItemCode: "",
    category: "Khatol Group",
    price: 0,
    costPrice: 0,
    minOfferPrice: 0,
    minSmartSavingProfit: 10,
    maxSmartSavingDiscountPercent: 8,
    smartSavingEnabled: true,
    smartSavingFinalPrice: 0,
    smartSavingCartDiscount: 0,
    smartSavingDiscountPerLine: 10,
    smartSavingMaxDiscountLines: 3,
    smartSavingPlacement: "both",
    smartSavingMinCartLines: 1,
    smartSavingMinCartTotal: 0,
    smartSavingPriority: 0,
    smartSavingTriggerMatch: "all",
    smartSavingStartAt: "",
    smartSavingEndAt: "",
    relatedKeywords: "",
    relatedProductIds: "",
    expiryDate: "",
    stock: 0,
    unit: "Pcs",
    description: "",
  });
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adminActionError, setAdminActionError] = useState("");

  const [tallyConnectivity, setTallyConnectivity] = useState<TallyConnectivity>({
    status: "online",
    ipAddress: "127.0.0.1",
    port: 9000,
    companyName: "Tally Prime Gold Enterprise",
  });
  const [todayChangesCount, setTodayChangesCount] = useState(0);
  const [todayChangesList, setTodayChangesList] = useState<ChangeLog[]>([]);
  const [syncLogs, setSyncLogs] = useState<TallySyncLog[]>([]);
  const [tallyWebsiteRootGroup, setTallyWebsiteRootGroup] = useState("Website Items");
  const [tallyWebsiteSubgroups, setTallyWebsiteSubgroups] = useState<string[]>([]);
  const [availableTallyWebsiteSubgroups, setAvailableTallyWebsiteSubgroups] = useState<string[]>([]);
  const [tallyGroupPricingBatches, setTallyGroupPricingBatches] = useState<Record<string, TallyPricingBatch>>({});
  const [tallyGroupsLoading, setTallyGroupsLoading] = useState(false);
  const [lastTallySyncCompleted, setLastTallySyncCompleted] = useState(false);
  const [tallyInspectorQuery, setTallyInspectorQuery] = useState("");
  const [tallyInspectorLoading, setTallyInspectorLoading] = useState(false);
  const [tallyInspectorError, setTallyInspectorError] = useState("");
  const [tallyInspectorResult, setTallyInspectorResult] =
    useState<TallyPriceInspectionResult | null>(null);
  const [tallyPriceAuditLoading, setTallyPriceAuditLoading] = useState(false);
  const [tallyPriceAuditError, setTallyPriceAuditError] = useState("");
  const [tallyPriceAuditResult, setTallyPriceAuditResult] =
    useState<TallyPriceAuditResult | null>(null);
  const [tallyPriceAuditFilter, setTallyPriceAuditFilter] =
    useState<"all" | "problems" | "pass">("problems");
  const [activeTallyCodes, setActiveTallyCodes] = useState<string[]>([]);
  const [storefrontCategoryCodes, setStorefrontCategoryCodes] = useState<string[]>([]);
  const [tallyCodeCategories, setTallyCodeCategories] = useState<Record<string, string>>({});
  const [categoryButtonImages, setCategoryButtonImages] = useState<Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>>({});
  const [categoryButtonOrder, setCategoryButtonOrder] = useState<string[]>([]);
  const [categoryPackOptions, setCategoryPackOptions] = useState<Record<string, number[]>>({});
  const [tallyCodesSaving, setTallyCodesSaving] = useState(false);
  const [categoryButtonImagesSaving, setCategoryButtonImagesSaving] = useState(false);
  const [categoryPackOptionsSaving, setCategoryPackOptionsSaving] = useState(false);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<"daily" | "weekly" | "yearly">("daily");
  const [supremeAnalytics, setSupremeAnalytics] = useState<any>(null);
  const [customerData, setCustomerData] = useState<any>(null);
  const [customerDataLoading, setCustomerDataLoading] = useState(false);
  const [customerDetailsOpen, setCustomerDetailsOpen] = useState(false);
  const [customerDetails, setCustomerDetails] = useState<any>(null);
  const [customerDetailsLoading, setCustomerDetailsLoading] = useState(false);
  const [customerPinDrafts, setCustomerPinDrafts] = useState<Record<string, string>>({});
  const [customerPinSavingId, setCustomerPinSavingId] = useState("");
  const [customerImporting, setCustomerImporting] = useState(false);
  const [supremeAds, setSupremeAds] = useState<any[]>([]);
  const [homeAds, setHomeAds] = useState<any[]>([]);
  const [websiteNotifications, setWebsiteNotifications] = useState<any[]>([]);
  const noticeRequestId = useRef(0);
  const [deviceNotificationReady, setDeviceNotificationReady] = useState(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return false;
    return Notification.permission === "granted";
  });
  const [noticeActionVisible, setNoticeActionVisible] = useState(true);
  const [notificationDraft, setNotificationDraft] = useState({
    title: "Amit RJ Mart",
    message: "",
    channel: "website",
    audience: "all",
    targetEmail: "",
  });
  const [adDraft, setAdDraft] = useState({
    title: "",
    subtitle: "",
    imageUrl: "",
    link: "",
    productId: "",
    carouselRow: 1 as 1 | 2,
    isActive: true,
  });
  const [editingAdId, setEditingAdId] = useState<string | null>(null);

  const [aboutPolicy, setAboutPolicy] = useState<"privacy" | "terms" | "refund" | null>(null);
  const [tallyLoading, setTallyLoading] = useState(false);
  const [websiteMaintenance, setWebsiteMaintenance] = useState(false);
  const [maintenanceStatusReady, setMaintenanceStatusReady] = useState(false);
  const [maintenanceUpdatedAt, setMaintenanceUpdatedAt] = useState("");
  const [tallyAutoSyncMinutes, setTallyAutoSyncMinutes] =
    useState<5 | 10 | 30 | 60>(60);
  const [nextAutoTallySyncAt, setNextAutoTallySyncAt] = useState("");
  const [lastAutoTallySyncAt, setLastAutoTallySyncAt] = useState("");
  const [systemControlsLoading, setSystemControlsLoading] = useState(false);
  const [systemControlsSaving, setSystemControlsSaving] = useState(false);

  // v46: Supreme-controlled minimum product subtotal required for delivery.
  // Default is ₹1,999 until the public setting is loaded from the backend.
  const [minimumDeliveryOrderAmount, setMinimumDeliveryOrderAmount] = useState(1999);
  const [minimumDeliverySaving, setMinimumDeliverySaving] = useState(false);

  const [invoiceSettings, setInvoiceSettings] = useState<InvoiceSettings>({
    businessName: "Amit RJ Mart",
    invoiceTitle: "Tax Invoice",
    invoicePrefix: "INV",
    logoUrl: "",
    gstin: "",
    address: "",
    phone: "",
    email: "",
    website: "amitrjmart.com",
    terms: "Please verify the items and quantities at the time of delivery.",
    returnPolicy: "Report missing, damaged, expired, or incorrect items through Help Chat.",
    footerNote: "Thank you for shopping with Amit RJ Mart.",
    signatureLabel: "Authorized Signatory",
    layout: "modern",
    accentColor: "#145C35",
    showGstBreakup: false,
    defaultGstPercent: 0,
  });
  const [invoiceSettingsLoading, setInvoiceSettingsLoading] = useState(false);
  const [invoiceSettingsSaving, setInvoiceSettingsSaving] = useState(false);
  const [invoiceDownloadingId, setInvoiceDownloadingId] = useState("");
  const [rateListTitle, setRateListTitle] = useState("Amit RJ Mart Rate List");
  const [rateListSelectedProductIds, setRateListSelectedProductIds] = useState<string[]>([]);
  const [rateListFixedPhotoProductIds, setRateListFixedPhotoProductIds] = useState<string[]>([]);
  const [rateListLoading, setRateListLoading] = useState(false);
  const [rateListSaving, setRateListSaving] = useState(false);
  const [rateListSearch, setRateListSearch] = useState("");
  const [rateListUpdatedAt, setRateListUpdatedAt] = useState("");
  const [rateListUpdatedBy, setRateListUpdatedBy] = useState("");
  const [xmlPayloadText, setXmlPayloadText] = useState(
    `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Sales Order</REPORTNAME>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE>
          <SALESORDER>
            <VOUCHERTYPENAME>Sales Order</VOUCHERTYPENAME>
            <DATE>12/06/2026</DATE>
            <REFERENCE>ORD-XML-MOCK-999</REFERENCE>
            <PARTYNAME>Pathan Agency Mumbai</PARTYNAME>
            <AMOUNT>72500.00</AMOUNT>
            <NARRATION>Immediate Tally Inbound Integration XML Posting</NARRATION>
          </SALESORDER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`
  );
  const [xmlResponse, setXmlResponse] = useState<string>("");
  const [postingXml, setPostingXml] = useState(false);
  const [isOffline, setIsOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);
  const [audioGuideOn, setAudioGuideOn] = useState(false);

  const t = appText[selectedLanguage];

  useEffect(() => {
    if (typeof window === "undefined") return;

    const updateStandaloneState = () => {
      const mediaStandalone = typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)").matches
        : false;
      const iosStandalone = Boolean((window.navigator as any)?.standalone);
      setIsStandaloneApp(mediaStandalone || iosStandalone);
    };

    const captureInstallPrompt = (event?: any) => {
      const promptEvent = event || (window as any).__amitrjInstallPrompt;
      if (!promptEvent?.prompt) return;
      promptEvent.preventDefault?.();
      (window as any).__amitrjInstallPrompt = promptEvent;
      setDeferredInstallPrompt(promptEvent);
      setPwaRuntimeReady(true);
      setInstallMessage("");
    };

    const syncPwaStatus = () => {
      const status = (window as any).__amitrjPwaStatus || {};
      const controlled = typeof navigator !== "undefined" && "serviceWorker" in navigator
        ? Boolean(navigator.serviceWorker.controller)
        : false;
      setPwaRuntimeReady(Boolean(status.serviceWorkerReady || controlled || status.installPromptReady));
      captureInstallPrompt();
    };

    const handleBeforeInstallPrompt = (event: any) => captureInstallPrompt(event);
    const handleEarlyPromptReady = () => captureInstallPrompt();
    const handlePwaStatus = () => syncPwaStatus();
    const handleInstalled = () => {
      (window as any).__amitrjInstallPrompt = null;
      setDeferredInstallPrompt(null);
      setIsStandaloneApp(true);
      setPwaRuntimeReady(true);
      setInstallMessage("Installed successfully.");
    };

    updateStandaloneState();
    syncPwaStatus();
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
    window.addEventListener("amitrj-install-prompt-ready", handleEarlyPromptReady as EventListener);
    window.addEventListener("amitrj-pwa-status", handlePwaStatus as EventListener);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt as EventListener);
      window.removeEventListener("amitrj-install-prompt-ready", handleEarlyPromptReady as EventListener);
      window.removeEventListener("amitrj-pwa-status", handlePwaStatus as EventListener);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const installAmitRJMartShortcut = async () => {
    if (typeof window === "undefined") return;

    if (isStandaloneApp) {
      setInstallMessage("Amit RJ Mart is already installed on this device.");
      return;
    }

    setInstallMessage("");

    const navigatorWithInstall = window.navigator as any;
    const capturedPrompt =
      deferredInstallPrompt?.prompt
        ? deferredInstallPrompt
        : (window as any).__amitrjInstallPrompt?.prompt
          ? (window as any).__amitrjInstallPrompt
          : null;

    if (capturedPrompt?.prompt) {
      try {
        const result = await capturedPrompt.prompt();
        const choice = result?.outcome ? result : await capturedPrompt.userChoice;
        (window as any).__amitrjInstallPrompt = null;
        setDeferredInstallPrompt(null);
        if (choice?.outcome === "accepted") {
          setInstallMessage("Installing Amit RJ Mart…");
        } else {
          setInstallMessage("Installation was cancelled.");
        }
        return;
      } catch {
        (window as any).__amitrjInstallPrompt = null;
        setDeferredInstallPrompt(null);
      }
    }

    if (typeof navigatorWithInstall.install === "function") {
      try {
        await navigatorWithInstall.install();
        setInstallMessage("Installing Amit RJ Mart…");
        return;
      } catch {
        // Continue to platform handling below.
      }
    }

    const ua = String(window.navigator.userAgent || "").toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua) ||
      (/macintosh/.test(ua) && window.navigator.maxTouchPoints > 1);

    if (isIOS) {
      localizedAlert("On iPhone/iPad, Safari requires Share → Add to Home Screen. Apple does not expose a direct website install prompt.");
      return;
    }

    if (/macintosh/.test(ua) && /safari/.test(ua) && !/chrome|chromium|edg|opr/.test(ua)) {
      setInstallMessage("In Safari on Mac, use File → Add to Dock if available.");
      return;
    }

    setInstallMessage("Direct install is not available from this browser session yet. The Install app button will open the native dialog as soon as Chrome or Edge enables it.");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;

    // v81: Featured Products no longer starts microphone/listening when fullscreen opens.
    // The dedicated product announcement sequence below uses browser TTS only.
    if (homeCarouselFullscreen) return;

    if (featuredVoiceRestartTimerRef.current !== null) {
      window.clearTimeout(featuredVoiceRestartTimerRef.current);
      featuredVoiceRestartTimerRef.current = null;
    }

    featuredVoiceShouldListenRef.current = false;
    setFeaturedVoiceContinuousEnabled(false);
    featuredVoiceSpeechPauseRef.current = false;
    featuredVoiceGeminiRequestSeqRef.current += 1;
    featuredVoiceGeminiAbortRef.current?.abort();
    featuredVoiceGeminiAbortRef.current = null;
    featuredVoiceReplyAbortRef.current?.abort();
    featuredVoiceReplyAbortRef.current = null;
    featuredVoiceTtsAbortRef.current?.abort();
    featuredVoiceTtsAbortRef.current = null;
    if (featuredVoiceAudioRef.current) {
      try {
        featuredVoiceAudioRef.current.pause();
        featuredVoiceAudioRef.current.src = "";
      } catch {
        // Ignore optional audio cleanup failures.
      }
      featuredVoiceAudioRef.current = null;
    }
    if (featuredVoiceAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(featuredVoiceAudioUrlRef.current);
      } catch {
        // Ignore URL cleanup failures.
      }
      featuredVoiceAudioUrlRef.current = "";
    }
    setFeaturedVoiceAiThinking(false);
    setFeaturedVoiceAssistantReply("");
    featuredVoiceConversationRef.current = [];

    const recognition = featuredVoiceRecognitionRef.current;
    if (recognition) {
      try {
        recognition.onstart = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort?.();
      } catch {
        // Voice search is an optional enhancement; never affect the homepage.
      }
      featuredVoiceRecognitionRef.current = null;
      setFeaturedVoiceListening(false);
    }

    if (featuredVoiceUtteranceRef.current) {
      try {
        window.speechSynthesis?.cancel?.();
      } catch {
        // Ignore browser speech cleanup failures.
      }
      featuredVoiceUtteranceRef.current = null;
      setFeaturedVoiceSpeaking(false);
    }
  }, [homeCarouselFullscreen]);

  useEffect(() => {
    featuredVoiceMountedRef.current = true;
    return () => {
      featuredVoiceMountedRef.current = false;
      featuredVoiceGeminiRequestSeqRef.current += 1;
      featuredVoiceGeminiAbortRef.current?.abort();
      featuredVoiceGeminiAbortRef.current = null;
      featuredVoiceReplyAbortRef.current?.abort();
      featuredVoiceReplyAbortRef.current = null;
      featuredVoiceTtsAbortRef.current?.abort();
      featuredVoiceTtsAbortRef.current = null;
      if (featuredVoiceAudioRef.current) {
        try {
          featuredVoiceAudioRef.current.pause();
          featuredVoiceAudioRef.current.src = "";
        } catch {
          // Ignore optional audio cleanup failures.
        }
      }
      featuredVoiceAudioRef.current = null;
      if (featuredVoiceAudioUrlRef.current) {
        try {
          URL.revokeObjectURL(featuredVoiceAudioUrlRef.current);
        } catch {
          // Ignore URL cleanup failures.
        }
        featuredVoiceAudioUrlRef.current = "";
      }
      const recognition = featuredVoiceRecognitionRef.current;
      if (recognition) {
        try {
          recognition.onstart = null;
          recognition.onresult = null;
          recognition.onerror = null;
          recognition.onend = null;
          recognition.abort?.();
        } catch {
          // Ignore cleanup failures.
        }
      }
      featuredVoiceRecognitionRef.current = null;
      featuredVoiceShouldListenRef.current = false;
      featuredVoiceAutoStartRef.current = null;
      featuredVoiceSpeechPauseRef.current = false;
      if (featuredVoiceRestartTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(featuredVoiceRestartTimerRef.current);
        featuredVoiceRestartTimerRef.current = null;
      }

      if (featuredVoiceUtteranceRef.current) {
        try {
          window.speechSynthesis?.cancel?.();
        } catch {
          // Ignore cleanup failures.
        }
      }
      featuredVoiceUtteranceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const root = document.getElementById("root");
    if (!root) return;

    document.documentElement.lang =
      selectedLanguage === "hi" ? "hi-IN" :
      selectedLanguage === "gu" ? "gu-IN" :
      "en-IN";

    localizeSiteNode(root, selectedLanguage);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          localizeSiteNode(mutation.target, selectedLanguage);
          continue;
        }

        if (mutation.type === "attributes" && mutation.target instanceof Element) {
          localizeSiteElementAttributes(mutation.target, selectedLanguage);
          continue;
        }

        mutation.addedNodes.forEach((node) => localizeSiteNode(node, selectedLanguage));
      }
    });

    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: Array.from(fullSiteTranslatableAttributes),
    });

    return () => observer.disconnect();
  }, [selectedLanguage]);
  const currentLanguageOption = languageOptions.find((lang) => lang.code === selectedLanguage) || languageOptions[0];
  const showCategory = (category: unknown) => {
    const value = cleanTextValue(category, "Other");
    return categoryText[selectedLanguage][value] || value;
  };

  const speakText = (text: string, langCode: LanguageCode = selectedLanguage) => {
    const cleanText = String(text || "")
      .replace(/\s+/g, " ")
      .replace(/[{}]/g, "")
      .trim();

    if (!cleanText) return;

    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      return;
    }

    const option = languageOptions.find((lang) => lang.code === langCode) || currentLanguageOption;

    window.speechSynthesis.cancel();

    const spokenText = translateSiteText(cleanText, langCode);
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = option.speechLang;
    utterance.rate = 0.9;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const matchingVoice = voices.find((voice) =>
      voice.lang.toLowerCase().startsWith(option.speechLang.toLowerCase().slice(0, 2))
    );
    if (matchingVoice) utterance.voice = matchingVoice;

    window.speechSynthesis.speak(utterance);
  };

  const toggleAudioGuide = () => {
    const next = !audioGuideOn;
    setAudioGuideOn(next);

    const message =
      selectedLanguage === "hi"
        ? next
          ? "आवाज़ सहायता चालू है। अब केवल स्पीकर बटन दबाने पर आवाज़ सुनाई देगी।"
          : "आवाज़ सहायता बंद है।"
        : selectedLanguage === "gu"
          ? next
            ? "અવાજ સહાય ચાલુ છે. હવે ફક્ત સ્પીકર બટન દબાવશો ત્યારે અવાજ સંભળાશે."
            : "અવાજ સહાય બંધ છે."
          : next
            ? "Voice help is on. Audio will play only when you press a speaker button."
            : "Voice help is off.";

    speakText(message);
  };

  const saveLanguageAndContinue = () => {
    window.localStorage.setItem("amitrjmart-language", selectedLanguage);
    window.localStorage.setItem("amitrjmart-language-ready", "1");
    setLanguageReady(true);
  };

  const openLanguagePage = () => {
    window.speechSynthesis?.cancel?.();
    window.localStorage.removeItem("amitrjmart-language-ready");
    setIsAuthModalOpen(false);
    setActiveTab("store");
    setLanguageReady(false);
  };

  const speakLanguageIntro = (langCode: LanguageCode = selectedLanguage) => {
    const option = languageOptions.find((lang) => lang.code === langCode) || currentLanguageOption;
    speakText(option.speechText, langCode);
  };

  const speakProductDetails = (product: Product) => {
    window.speechSynthesis?.cancel?.();

    const productName = cleanTextValue(
      (product as any).clientName || product.name,
      selectedLanguage === "hi" ? "यह प्रोडक्ट" : selectedLanguage === "gu" ? "આ પ્રોડક્ટ" : "This product"
    );
    const hasPaymentPrices = hasDualPaymentPrice(product);
    const cashPrice = hasPaymentPrices
      ? INR.format(calculatePaymentPackPrice(product, null, "Card"))
      : "";
    const upiPrice = hasPaymentPrices
      ? INR.format(calculatePaymentPackPrice(product, null, "UPI"))
      : "";
    const price = INR.format(roundQuantitySellingPrice(cleanNumberValue(product.price, 0)));

    const line =
      selectedLanguage === "hi"
        ? hasPaymentPrices
          ? `${productName} की कार्ड कीमत ${cashPrice} और यूपीआई कीमत ${upiPrice} है।`
          : `${productName} की कीमत ${price} है।`
        : selectedLanguage === "gu"
          ? hasPaymentPrices
            ? `${productName}ની કાર્ડ કિંમત ${cashPrice} અને યુપીઆઈ કિંમત ${upiPrice} છે.`
            : `${productName}ની કિંમત ${price} છે.`
          : hasPaymentPrices
            ? `${productName} costs ${cashPrice} by card and ${upiPrice} by UPI.`
            : `${productName} costs ${price}.`;

    speakText(line);
  };

  const applyVoiceSearch = (rawText: string) => {
    const query = normalizeVoiceSearchText(rawText);
    if (!query) return;

    setSearchTerm(query);
    setSelectedCategory("All");
    setProductSort("default");
    setActiveTab("store");
    setVoiceSearchText(query);
    setVoiceSearchError("");

    trackCustomerEvent("VOICE_SEARCH", {
      page: "store",
      item: query,
      query,
    });

    const matchCount = storefrontProducts.filter((product) => productMatchesSearch(product, query)).length;
    const message =
      selectedLanguage === "hi"
        ? `${query} खोज रहा हूँ। मुझे ${matchCount} सामान मिले हैं।`
        : selectedLanguage === "gu"
          ? `${query} શોધી રહ્યો છું. મને ${matchCount} વસ્તુઓ મળી છે.`
          : `Searching for ${query}. I found ${matchCount} items.`;

    speakText(message);
    window.setTimeout(() => document.getElementById("store-search-field")?.focus(), 60);
  };

  const chooseBestVoiceTranscript = (options: string[]) => {
    const cleaned = options.map(normalizeVoiceSearchText).filter(Boolean);
    if (!cleaned.length) return "";

    return cleaned
      .map((option, index) => ({
        option,
        index,
        matches: storefrontProducts.filter((product) => productMatchesSearch(product, option)).length,
      }))
      .sort((a, b) => b.matches - a.matches || a.index - b.index)[0]?.option || cleaned[0];
  };

  const startVoiceSearch = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceSearchError("Voice search is not supported in this browser. Use Chrome on Android/Desktop for best result.");
      localizedAlert("Voice search is not supported in this browser. Use Chrome for best result.");
      return;
    }

    window.speechSynthesis?.cancel?.();

    const recognition = new SpeechRecognition();
    recognition.lang = selectedLanguage === "hi" ? "hi-IN" : selectedLanguage === "gu" ? "gu-IN" : "en-IN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;

    let finalOptions: string[] = [];

    recognition.onstart = () => {
      setIsVoiceListening(true);
      setVoiceSearchError("");
      setVoiceSearchText(selectedLanguage === "hi" ? "सुन रहा हूँ..." : selectedLanguage === "gu" ? "સાંભળી રહ્યો છું..." : "Listening...");
    };

    recognition.onresult = (event: any) => {
      const interimParts: string[] = [];

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const alternatives = Array.from(result).map((item: any) => item.transcript || "").filter(Boolean);

        if (result.isFinal) {
          finalOptions = [...finalOptions, ...alternatives];
        } else {
          interimParts.push(alternatives[0] || "");
        }
      }

      const interim = interimParts.join(" ").trim();
      if (interim) setVoiceSearchText(interim);
    };

    recognition.onerror = (event: any) => {
      const message =
        event?.error === "not-allowed"
          ? "Microphone permission blocked. Allow microphone permission and try again."
          : event?.error === "no-speech"
            ? "No voice detected. Please try again near the phone microphone."
            : "Voice search failed. Please try again.";

      setVoiceSearchError(message);
      setIsVoiceListening(false);
    };

    recognition.onend = () => {
      setIsVoiceListening(false);
      const finalText = chooseBestVoiceTranscript(finalOptions);
      if (finalText) {
        applyVoiceSearch(finalText);
      } else if (!voiceSearchError) {
        setVoiceSearchText("");
      }
    };

    try {
      recognition.start();
    } catch {
      setIsVoiceListening(false);
      setVoiceSearchError("Voice search is already running. Please try again.");
    }
  };

  const showDeviceNotification = async (notice: any, force = false) => {
    if (typeof window === "undefined" || !notice?.id || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const storageKey = "amitrjmart-last-device-notification-id";
    if (!force && window.localStorage.getItem(storageKey) === notice.id) return;

    const title = notice.title || "Amit RJ Mart";
    const body = notice.message || "";
    const options: NotificationOptions = {
      body,
      tag: "amitrjmart-website-notice",
      icon: "/amitrjmart-rj-logo.webp",
      badge: "/amitrjmart-rj-logo.webp",
    };

    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration?.showNotification) {
          const previousId = window.localStorage.getItem(storageKey);
          if (previousId && previousId !== notice.id) {
            const oldNotifications = await registration.getNotifications({ tag: `amitrjmart-${previousId}` });
            oldNotifications.forEach(notification => notification.close());
          }
          await registration.showNotification(title, options);
        } else {
          new Notification(title, options);
        }
      } else {
        new Notification(title, options);
      }

      window.localStorage.setItem(storageKey, notice.id);
    } catch {
      try {
        new Notification(title, options);
        window.localStorage.setItem(storageKey, notice.id);
      } catch {
        // Browser denied notification display.
      }
    }
  };

  const requestDeviceNotificationPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      localizedAlert("This browser does not support website notifications.");
      return;
    }

    const permission = await Notification.requestPermission();
    setDeviceNotificationReady(permission === "granted");

    if (permission === "granted") {
      const latest = websiteNotifications[0];
      if (latest) await showDeviceNotification(latest, true);
      localizedAlert("Device notifications enabled for Amit RJ Mart.");
    } else {
      localizedAlert("Device notification permission was not allowed.");
    }
  };

  const loadWebsiteNotifications = async () => {
    const requestId = ++noticeRequestId.current;
    try {
      const endpoint = user ? "/api/notifications" : "/api/public-notifications";
      let res = await fetch(endpoint, { cache: "no-store" });
      if (res.status === 401 && user) res = await fetch("/api/public-notifications", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Notifications fetch failed");
      if (requestId !== noticeRequestId.current) return;

      const latest = (Array.isArray(data.notifications) ? data.notifications : [])
        .find((notice: any) => notice.channel === "website");
      setWebsiteNotifications(latest ? [latest] : []);
      if (latest) void showDeviceNotification(latest);
      else if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        const previous = await registration?.getNotifications({ tag: "amitrjmart-website-notice" });
        if (requestId === noticeRequestId.current) previous?.forEach(notification => notification.close());
      }
    } catch {
      // Keep the current announcement while the network recovers.
    }
  };

  useEffect(() => {
    checkCurrentUser();
    loadPublicSystemStatus();
    loadCheckoutPolicy();
    loadCatalog();
    loadStorefrontCategoryButtons();

    const statusInterval = window.setInterval(loadPublicSystemStatus, 15000);
    return () => window.clearInterval(statusInterval);
  }, []);

  useEffect(() => {
    setWebsiteNotifications([]);
    loadWebsiteNotifications();
    const interval = window.setInterval(loadWebsiteNotifications, 30000);
    return () => {
      noticeRequestId.current++;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  useEffect(() => {
    if (user?.role !== "admin" && user?.role !== "supreme") return;
    let cancelled = false;
    const checkManagementSession = async () => {
      try {
        const { user: current } = await api.getCurrentUser();
        if (!cancelled && !current) {
          setUser(null);
          setActiveTab("store");
        }
      } catch {
        // Preserve the displayed session during a temporary network error.
      }
    };
    window.addEventListener("focus", checkManagementSession);
    const timer = window.setInterval(checkManagementSession, 15000);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", checkManagementSession);
      window.clearInterval(timer);
    };
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (deviceNotificationReady || websiteNotifications.length === 0) {
      setNoticeActionVisible(false);
      return;
    }

    let hideTimer: number | null = null;

    const showNoticeAction = () => {
      setNoticeActionVisible(true);

      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
      }

      hideTimer = window.setTimeout(() => {
        setNoticeActionVisible(false);
      }, 2800);
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      "scroll",
      "wheel",
      "touchstart",
      "pointermove",
      "keydown",
    ];

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, showNoticeAction, {
        passive: true,
      });
    });

    showNoticeAction();

    return () => {
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, showNoticeAction);
      });

      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
      }
    };
  }, [deviceNotificationReady, websiteNotifications.length]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const loadVoices = () => window.speechSynthesis.getVoices();
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.cancel();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    const setOnline = () => setIsOffline(false);
    const setOffline = () => setIsOffline(true);
    window.addEventListener("online", setOnline);
    window.addEventListener("offline", setOffline);
    return () => {
      window.removeEventListener("online", setOnline);
      window.removeEventListener("offline", setOffline);
    };
  }, []);

  useEffect(() => {
    if (user?.address && !deliveryAddressInput.trim()) {
      setDeliveryAddressInput(user.address);
    }
    if (
      (user as any)?.area &&
      !deliveryAreaInput.trim() &&
      /silvassa/i.test(String((user as any).area))
    ) {
      setDeliveryAreaInput((user as any).area);
    }
    if ((user as any)?.phone && !deliveryPhoneInput.trim()) {
      setDeliveryPhoneInput((user as any).phone);
    }
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("amitrjmart-delivery-address", deliveryAddressInput);
    window.localStorage.setItem("amitrjmart-delivery-area", deliveryAreaInput);
    window.localStorage.setItem("amitrjmart-delivery-phone", deliveryPhoneInput);
  }, [deliveryAddressInput, deliveryAreaInput, deliveryPhoneInput]);

  useEffect(() => {
    const isManager = ["admin", "supreme"].includes((user as any)?.role);
    if (!isManager) {
      setAdminOrderSoundReady(false);
      return;
    }

    // Browser autoplay rules require one user interaction before sound can play.
    // Alerts remain compulsory; this only unlocks the browser audio channel.
    const unlockOnFirstManagementInteraction = () => {
      void primeAdminOrderRingtone(false);
    };

    window.addEventListener("pointerdown", unlockOnFirstManagementInteraction, {
      once: true,
      capture: true,
    });

    return () => {
      window.removeEventListener(
        "pointerdown",
        unlockOnFirstManagementInteraction,
        true
      );
    };
  }, [user?.id, (user as any)?.role]);

  useEffect(() => {
    const isManager = ["admin", "supreme"].includes((user as any)?.role);
    if (!isManager) return;

    let cancelled = false;

    const pollForOrdersNeedingAction = async () => {
      if (cancelled || adminOrderPollBusyRef.current) return;
      adminOrderPollBusyRef.current = true;

      try {
        const response = await api.getAdminOrderAlerts(
          ADMIN_ORDER_ALERT_RECENT_LIMIT
        );
        if (cancelled) return;

        const attentionOrders = Array.isArray(response.orders)
          ? response.orders
          : [];

        if (!attentionOrders.length) {
          setAdminLatestOrderAlert(null);
          adminLastAlertSignatureRef.current = "";
          return;
        }

        const oldestWaitingOrder = attentionOrders[0];
        const signature = attentionOrders
          .map((order) => `${order.id}:${order.notificationSnoozedUntil || ""}`)
          .join("|");
        const now = Date.now();
        const isNewAttentionSet =
          signature !== adminLastAlertSignatureRef.current;
        const reminderDue =
          now - adminLastRingAtRef.current >= ADMIN_ORDER_ALERT_REMINDER_MS;

        setAdminLatestOrderAlert({
          order: oldestWaitingOrder,
          count: attentionOrders.length,
        });

        if (isNewAttentionSet || reminderDue) {
          adminLastAlertSignatureRef.current = signature;
          adminLastRingAtRef.current = now;

          void playAdminOrderRingtone();
          void showAdminOrderBrowserNotification(
            oldestWaitingOrder,
            attentionOrders.length
          );
        }

        if (activeTab === "orders") {
          void loadOrders();
        }
      } catch (error) {
        console.error("Compulsory admin order alert polling failed:", error);
      } finally {
        adminOrderPollBusyRef.current = false;
      }
    };

    void pollForOrdersNeedingAction();
    const interval = window.setInterval(
      pollForOrdersNeedingAction,
      ADMIN_ORDER_ALERT_POLL_MS
    );

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    user?.id,
    (user as any)?.role,
    selectedLanguage,
    activeTab,
    adminOrderSoundReady,
  ]);

  useEffect(() => {
    if (activeTab === "orders") {
      loadOrders();
    } else if (activeTab === "help") {
      loadSupportChats();
    } else if (activeTab === "admin" && (user as any)?.role === "admin") {
      loadCategoryPackOptions();
    } else if (activeTab === "tally" && (user as any)?.role === "supreme") {
      loadTallyStatus();
      void loadTallyCodes();
      loadSupremeSystemControls();
      loadInvoiceSettings();
      loadSupremeCheckoutPolicy();
      loadSupremeRateListConfig();
      loadSupremeAnalytics(analyticsPeriod);
      loadCustomerData(analyticsPeriod);
      loadSupremeAds();
    }
  }, [activeTab, user?.id, (user as any)?.role]);

  useEffect(() => {
    if (activeTab !== "orders" || !user) return;

    const refreshMs = ["admin", "supreme"].includes((user as any)?.role)
      ? 5000
      : 10000;

    const interval = window.setInterval(() => {
      void loadOrders();
    }, refreshMs);

    return () => window.clearInterval(interval);
  }, [activeTab, user?.id, (user as any)?.role]);

  useEffect(() => {
    if (activeTab === "tally" && (user as any)?.role === "supreme") {
      loadSupremeAnalytics(analyticsPeriod);
      loadCustomerData(analyticsPeriod);
    }
  }, [analyticsPeriod]);

  const checkCurrentUser = async () => {
    try {
      const res = await api.getCurrentUser();
      setUser(res.user);
    } catch (err) {
      setUser(null);
    } finally {
      setAuthCheckComplete(true);
    }
  };

  const loadCatalog = async () => {
    setProductsLoading(true);
    try {
      const res = await api.getProducts();
      const incomingProducts = res.products || [];

      // A catalog/Tally refresh must not wipe an arrangement that the admin is
      // still preparing. Merge fresh product data into the unsaved draft order.
      if (productPlacementDirtyRef.current && productsRef.current.length) {
        const incomingById = new Map(
          incomingProducts.map((product) => [String(product.id), product] as const)
        );
        const currentDraftOrder = productsRef.current
          .map((product, index) => ({ product, index }))
          .sort((left, right) =>
            productPlacementRank(left.product, left.index) - productPlacementRank(right.product, right.index) ||
            left.index - right.index
          )
          .map(({ product }) => String(product.id));
        const seen = new Set<string>();
        const mergedProducts: Product[] = [];

        currentDraftOrder.forEach((productId) => {
          const freshProduct = incomingById.get(productId);
          if (!freshProduct || seen.has(productId)) return;
          seen.add(productId);
          mergedProducts.push(freshProduct);
        });
        incomingProducts.forEach((product) => {
          const productId = String(product.id);
          if (seen.has(productId)) return;
          seen.add(productId);
          mergedProducts.push(product);
        });
        mergedProducts.forEach((product, index) => {
          (product as any).storefrontSequence = index;
        });

        productsRef.current = mergedProducts;
        setProducts(mergedProducts);
      } else {
        productsRef.current = incomingProducts;
        setProducts(incomingProducts);
      }

      try {
        const adsRes = await fetch("/api/ads");
        const adsJson = await adsRes.json();
        setHomeAds(adsJson.ads || []);
      } catch {
        setHomeAds([]);
      }

      loadWebsiteNotifications();
    } catch (err) {
      console.error(err);
    } finally {
      setProductsLoading(false);
    }
  };

  const loadOrders = async () => {
    if (!user) return;
    setOrdersLoading(true);
    try {
      const res = await api.getOrders();
      setOrders(res.orders);

      if (["admin", "supreme"].includes((user as any)?.role)) {
        const reportResponse = await api.getAdminOrderReport();
        setAdminOrderReport(reportResponse.report);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setOrdersLoading(false);
    }
  };

  const loadSupportChats = async () => {
    if (!user) {
      setSupportChats([]);
      return;
    }

    setSupportLoading(true);
    try {
      const res = await fetch("/api/support/chats");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load help chat.");
      setSupportChats(data.chats || []);
      if (!selectedSupportChatId && data.chats?.[0]?.id) {
        setSelectedSupportChatId(data.chats[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSupportLoading(false);
    }
  };

  const sendSupportMessage = async () => {
    if (!user) {
      openCustomerLogin();
      return;
    }

    if (!supportMessage.trim()) return;

    try {
      const res = await fetch("/api/support/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: selectedSupportChatId,
          subject: supportSubject,
          message: supportMessage,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send complaint.");

      setSupportMessage("");
      setSelectedSupportChatId(data.chat.id);
      await loadSupportChats();
    } catch (err: any) {
      localizedAlert(err.message || "Failed to send complaint.");
    }
  };

  const markSupportResolved = async (chatId: string) => {
    try {
      const res = await fetch(`/api/support/chats/${chatId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update chat.");
      await loadSupportChats();
    } catch (err: any) {
      localizedAlert(err.message || "Failed to update chat.");
    }
  };

  const loadPublicSystemStatus = async () => {
    try {
      const status = await api.getPublicSystemStatus();
      setWebsiteMaintenance(status.maintenance === true);
      setMaintenanceUpdatedAt(status.updatedAt || "");

      const publicMinimumDeliveryOrderAmount = Number(
        (status as any).minimumDeliveryOrderAmount
      );
      if (
        Number.isFinite(publicMinimumDeliveryOrderAmount) &&
        publicMinimumDeliveryOrderAmount >= 0
      ) {
        setMinimumDeliveryOrderAmount(publicMinimumDeliveryOrderAmount);
      }
    } catch {
      // Keep the current UI state when the status endpoint is temporarily unreachable.
    } finally {
      setMaintenanceStatusReady(true);
    }
  };

  const saveDownloadedBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename || "invoice.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const rateListDisplayName = (product: Product) => {
    return (
      cleanTextValue((product as any)?.clientName, "") ||
      cleanTextValue(product?.name, "") ||
      cleanTextValue((product as any)?.itemName, "") ||
      cleanTextValue((product as any)?.tallyGivenName, "") ||
      "Product"
    );
  };

  const rateListDisplayPrice = (product: Product) => {
    const candidates = [
      (product as any)?.totalPrice,
      (product as any)?.sellingPrice,
      (product as any)?.price,
      (product as any)?.rate,
    ];

    for (const candidate of candidates) {
      const numeric = Number(candidate);
      if (Number.isFinite(numeric) && numeric > 0) {
        return roundQuantitySellingPrice(numeric);
      }
    }

    return 0;
  };


  const selectedRateListProducts = useMemo(() => {
    const productMap = new Map(products.map((product) => [product.id, product]));
    return rateListSelectedProductIds
      .map((id) => productMap.get(id))
      .filter((product): product is Product => Boolean(product));
  }, [products, rateListSelectedProductIds]);

  const fixedPhotoRateListProducts = useMemo(() => {
    const productMap = new Map(products.map((product) => [product.id, product]));
    return rateListFixedPhotoProductIds
      .map((id) => productMap.get(id))
      .filter((product): product is Product => Boolean(product));
  }, [products, rateListFixedPhotoProductIds]);

  const photoRateListProducts = fixedPhotoRateListProducts.length
    ? fixedPhotoRateListProducts
    : selectedRateListProducts;

  const filteredRateListProducts = useMemo(() => {
    const query = cleanTextValue(rateListSearch, "").trim().toLowerCase();

    const sortedProducts = [...products].sort((left, right) =>
      rateListDisplayName(left).localeCompare(rateListDisplayName(right), undefined, {
        sensitivity: "base",
      })
    );

    if (!query) return sortedProducts;

    return sortedProducts.filter((product) =>
      [
        rateListDisplayName(product),
        cleanTextValue((product as any)?.category, ""),
        cleanTextValue((product as any)?.tallyGivenName, ""),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [products, rateListSearch, rateListSelectedProductIds]);

  const downloadOrderInvoice = async (orderId: string) => {
    if (!orderId || invoiceDownloadingId) return;
    setInvoiceDownloadingId(orderId);
    try {
      const download = await api.downloadOrderInvoice(orderId);
      saveDownloadedBlob(download.blob, download.filename);
    } catch (error: any) {
      localizedAlert(error?.message || "Invoice PDF could not be downloaded.");
    } finally {
      setInvoiceDownloadingId("");
    }
  };

  const loadCheckoutPolicy = async () => {
    setCheckoutPolicyLoading(true);
    try {
      const response = await api.getCheckoutPolicy();
      setCheckoutPolicy(response);
      setCheckoutPolicyAccepted(false);
    } catch (error) {
      console.error(error);
    } finally {
      setCheckoutPolicyLoading(false);
    }
  };

  const loadSupremeCheckoutPolicy = async () => {
    if ((user as any)?.role !== "supreme") return;
    setCheckoutPolicyLoading(true);
    try {
      const response = await api.getSupremeCheckoutPolicy();
      setCheckoutPolicy(response);
    } catch (error) {
      console.error(error);
    } finally {
      setCheckoutPolicyLoading(false);
    }
  };

  const saveSupremeCheckoutPolicy = async () => {
    setCheckoutPolicySaving(true);
    try {
      const response = await api.updateSupremeCheckoutPolicy({
        title: checkoutPolicy.title,
        checkboxLabel: checkoutPolicy.checkboxLabel,
        policyText: checkoutPolicy.policyText,
      });
      setCheckoutPolicy(response);
      localizedAlert("Checkout policy saved. Customers must accept the updated policy before ordering.");
    } catch (error: any) {
      localizedAlert(error?.message || "Checkout policy could not be saved.");
    } finally {
      setCheckoutPolicySaving(false);
    }
  };

  const loadInvoiceSettings = async () => {
    if ((user as any)?.role !== "supreme") return;
    setInvoiceSettingsLoading(true);
    try {
      const response = await api.getInvoiceSettings();
      setInvoiceSettings(response.settings);
    } catch (error) {
      console.error(error);
    } finally {
      setInvoiceSettingsLoading(false);
    }
  };

  const saveInvoiceLayout = async () => {
    setInvoiceSettingsSaving(true);
    try {
      const response = await api.updateInvoiceSettings(invoiceSettings);
      setInvoiceSettings(response.settings);
      localizedAlert("Invoice design and seller details were saved for future orders.");
    } catch (error: any) {
      localizedAlert(error?.message || "Invoice settings could not be saved.");
    } finally {
      setInvoiceSettingsSaving(false);
    }
  };

  const loadSupremeRateListConfig = async () => {
    if ((user as any)?.role !== "supreme") return;
    setRateListLoading(true);
    try {
      const response = await api.getSupremeRateListConfig();
      setRateListTitle(response.title || "Amit RJ Mart Rate List");
      setRateListSelectedProductIds(Array.isArray(response.selectedProductIds) ? response.selectedProductIds : []);
      setRateListFixedPhotoProductIds(Array.isArray(response.fixedPhotoProductIds) ? response.fixedPhotoProductIds : []);
      setRateListUpdatedAt(response.updatedAt || "");
      setRateListUpdatedBy(response.updatedBy || "");
    } catch (error) {
      console.error(error);
    } finally {
      setRateListLoading(false);
    }
  };

  const saveSupremeRateListConfig = async () => {
    setRateListSaving(true);
    try {
      const response = await api.updateSupremeRateListConfig({
        title: rateListTitle,
        selectedProductIds: rateListSelectedProductIds,
        selectedItems: selectedRateListProducts.map((product) => ({
          id: product.id,
          name: rateListDisplayName(product),
          price: rateListDisplayPrice(product),
        })),
        fixedPhotoProductIds: rateListFixedPhotoProductIds,
        fixedPhotoItems: fixedPhotoRateListProducts.map((product) => ({
          id: product.id,
          name: rateListDisplayName(product),
          price: rateListDisplayPrice(product),
        })),
      });
      setRateListTitle(response.title || "Amit RJ Mart Rate List");
      setRateListSelectedProductIds(Array.isArray(response.selectedProductIds) ? response.selectedProductIds : []);
      setRateListFixedPhotoProductIds(Array.isArray(response.fixedPhotoProductIds) ? response.fixedPhotoProductIds : []);
      setRateListUpdatedAt(response.updatedAt || "");
      setRateListUpdatedBy(response.updatedBy || "");
      localizedAlert("Excel rate list selection saved.");
    } catch (error: any) {
      localizedAlert(error?.message || "Excel rate list could not be saved.");
    } finally {
      setRateListSaving(false);
    }
  };

  const downloadSupremeRateListExcel = async () => {
    if (!selectedRateListProducts.length) {
      localizedAlert("Please select at least one item for the Excel rate list.");
      return;
    }

    setRateListSaving(true);
    try {
      const saved = await api.updateSupremeRateListConfig({
        title: rateListTitle,
        selectedProductIds: rateListSelectedProductIds,
        selectedItems: selectedRateListProducts.map((product) => ({
          id: product.id,
          name: rateListDisplayName(product),
          price: rateListDisplayPrice(product),
        })),
        fixedPhotoProductIds: rateListFixedPhotoProductIds,
        fixedPhotoItems: fixedPhotoRateListProducts.map((product) => ({
          id: product.id,
          name: rateListDisplayName(product),
          price: rateListDisplayPrice(product),
        })),
      });

      setRateListTitle(saved.title || rateListTitle);
      setRateListSelectedProductIds(saved.selectedProductIds || []);
      setRateListFixedPhotoProductIds(saved.fixedPhotoProductIds || []);
      setRateListUpdatedAt(saved.updatedAt || "");
      setRateListUpdatedBy(saved.updatedBy || "");

      const download = await api.downloadSupremeRateListExcel();
      saveDownloadedBlob(download.blob, download.filename || "rate-list.xlsx");
    } catch (error: any) {
      localizedAlert(error?.message || "Excel rate list could not be downloaded.");
    } finally {
      setRateListSaving(false);
    }
  };

  const toggleRateListProductSelection = (productId: string) => {
    setRateListSelectedProductIds((current) => (
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    ));
  };

  const toggleFixedPhotoProduct = (productId: string) => {
    setRateListFixedPhotoProductIds((current) => (
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    ));
  };

  const selectAllVisibleRateListProducts = () => {
    setRateListSelectedProductIds((current) => {
      const merged = new Set(current);
      filteredRateListProducts.forEach((product) => merged.add(product.id));
      return Array.from(merged);
    });
  };

  const clearAllRateListProducts = () => {
    setRateListSelectedProductIds([]);
  };

  const downloadRateListPhoto = async () => {
    if (!photoRateListProducts.length) {
      localizedAlert("Please fix or select at least one item for the rate list photo.");
      return;
    }

    const rows = photoRateListProducts.map((product) => ({
      name: rateListDisplayName(product),
      price: rateListDisplayPrice(product),
    }));

    const width = 1080;
    const height = 1350;
    const rowsPerPage = 22;
    const pageCount = Math.ceil(rows.length / rowsPerPage);
    const safeTitle =
      (rateListTitle || "rate-list")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "rate-list";

    const createPageBlob = (pageIndex: number): Promise<Blob> =>
      new Promise((resolve, reject) => {
        const pageRows = rows.slice(
          pageIndex * rowsPerPage,
          (pageIndex + 1) * rowsPerPage
        );

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Photo canvas is not available in this browser."));
          return;
        }

        ctx.fillStyle = "#F5FAF7";
        ctx.fillRect(0, 0, width, height);

        const headerGradient = ctx.createLinearGradient(0, 0, width, 0);
        headerGradient.addColorStop(0, "#0F4F31");
        headerGradient.addColorStop(1, "#1E8C53");
        ctx.fillStyle = headerGradient;
        ctx.fillRect(0, 0, width, 170);

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "700 42px Arial";
        ctx.textAlign = "left";
        ctx.fillText(
          rateListTitle || "Amit RJ Mart Rate List",
          64,
          72,
          width - 128
        );

        ctx.font = "500 20px Arial";
        ctx.fillStyle = "rgba(255,255,255,0.88)";
        ctx.fillText(
          `Price list • ${rows.length} selected item(s)`,
          64,
          111
        );

        ctx.textAlign = "right";
        ctx.fillText(
          `Page ${pageIndex + 1} of ${pageCount}`,
          width - 64,
          144
        );

        const cardX = 42;
        const cardY = 202;
        const cardWidth = width - 84;
        const cardHeight = 1068;

        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = "rgba(16, 72, 43, 0.14)";
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 8;
        ctx.fillRect(cardX, cardY, cardWidth, cardHeight);
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        const left = 82;
        const right = width - 82;
        const tableTop = 256;
        const rowHeight = 43;

        ctx.fillStyle = "#E5F1E9";
        ctx.fillRect(left - 18, tableTop - 30, right - left + 36, 50);

        ctx.fillStyle = "#145C35";
        ctx.font = "700 21px Arial";
        ctx.textAlign = "left";
        ctx.fillText("Name", left, tableTop + 3);
        ctx.textAlign = "right";
        ctx.fillText("Price", right, tableTop + 3);

        pageRows.forEach((row, index) => {
          const y = tableTop + 55 + index * rowHeight;

          if (index % 2 === 0) {
            ctx.fillStyle = "#F1F7F3";
            ctx.fillRect(left - 18, y - 29, right - left + 36, 38);
          }

          ctx.fillStyle = "#24382D";
          ctx.font = "600 19px Arial";
          ctx.textAlign = "left";
          const name =
            row.name.length > 52
              ? `${row.name.slice(0, 49)}...`
              : row.name;
          ctx.fillText(name, left, y, 720);

          ctx.fillStyle = "#145C35";
          ctx.font = "700 19px Arial";
          ctx.textAlign = "right";
          const priceText = `₹${Number(row.price || 0)
            .toFixed(2)
            .replace(/\.00$/, "")}`;
          ctx.fillText(priceText, right, y);
        });

        ctx.fillStyle = "#6A7D71";
        ctx.font = "500 16px Arial";
        ctx.textAlign = "left";
        ctx.fillText(
          `Generated ${new Date().toLocaleString("en-IN")}`,
          64,
          1317
        );

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Rate list photo could not be created."));
              return;
            }
            resolve(blob);
          },
          "image/jpeg",
          0.94
        );
      });

    try {
      for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
        const blob = await createPageBlob(pageIndex);
        const pageSuffix =
          pageCount > 1
            ? `-page-${pageIndex + 1}-of-${pageCount}`
            : "";
        saveDownloadedBlob(blob, `${safeTitle}${pageSuffix}.jpg`);

        if (pageIndex < pageCount - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 350));
        }
      }
    } catch (error: any) {
      localizedAlert(error?.message || "Rate list photo could not be downloaded.");
    }
  };

  const downloadInvoicePreview = async () => {
    setInvoiceSettingsSaving(true);
    try {
      const download = await api.downloadInvoicePreview();
      saveDownloadedBlob(download.blob, download.filename);
    } catch (error: any) {
      localizedAlert(error?.message || "Invoice preview could not be downloaded.");
    } finally {
      setInvoiceSettingsSaving(false);
    }
  };

  const loadSupremeSystemControls = async () => {
    if ((user as any)?.role !== "supreme") return;

    setSystemControlsLoading(true);
    try {
      const controls = await api.getSupremeSystemControls();
      setTallyAutoSyncMinutes(controls.autoSyncMinutes || 60);
      setNextAutoTallySyncAt(controls.nextAutoTallySyncAt || "");
      setLastAutoTallySyncAt(controls.lastAutoTallySyncAt || "");
      setWebsiteMaintenance(controls.maintenance === true);
      setMaintenanceUpdatedAt(controls.maintenanceUpdatedAt || "");

      const supremeMinimumDeliveryOrderAmount = Number(
        (controls as any).minimumDeliveryOrderAmount
      );
      if (
        Number.isFinite(supremeMinimumDeliveryOrderAmount) &&
        supremeMinimumDeliveryOrderAmount >= 0
      ) {
        setMinimumDeliveryOrderAmount(supremeMinimumDeliveryOrderAmount);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setSystemControlsLoading(false);
    }
  };

  const saveTallyAutoSyncMinutes = async () => {
    setSystemControlsSaving(true);
    try {
      const controls = await api.updateSupremeSystemControls({
        autoSyncMinutes: tallyAutoSyncMinutes,
      });

      setTallyAutoSyncMinutes(controls.autoSyncMinutes);
      setNextAutoTallySyncAt(controls.nextAutoTallySyncAt || "");
      setLastAutoTallySyncAt(controls.lastAutoTallySyncAt || "");
      localizedAlert(
        `Automatic Tally sync is now set to every ${controls.autoSyncMinutes} minutes.`
      );
    } catch (error: any) {
      localizedAlert(error?.message || "Failed to save automatic sync time.");
    } finally {
      setSystemControlsSaving(false);
    }
  };

  const saveMinimumDeliveryOrderAmount = async () => {
    const nextAmount = Number(minimumDeliveryOrderAmount);

    if (
      !Number.isFinite(nextAmount) ||
      nextAmount < 0 ||
      nextAmount > 1000000
    ) {
      localizedAlert(
        "Free delivery threshold must be between ₹0 and ₹10,00,000."
      );
      return;
    }

    setMinimumDeliverySaving(true);
    try {
      const controls = await api.updateSupremeSystemControls({
        minimumDeliveryOrderAmount: Math.round(nextAmount * 100) / 100,
      } as any);

      const savedAmount = Number(
        (controls as any).minimumDeliveryOrderAmount
      );

      if (Number.isFinite(savedAmount) && savedAmount >= 0) {
        setMinimumDeliveryOrderAmount(savedAmount);
      }

      localizedAlert(
        savedAmount > 0
          ? `Free delivery threshold is now ${INR.format(savedAmount)}. Orders at or above this product subtotal get FREE delivery; smaller orders have the standard delivery fee.`
          : "Free delivery threshold is disabled. Delivery is FREE on every order."
      );
    } catch (error: any) {
      localizedAlert(
        error?.message || "Failed to save the free delivery threshold."
      );
    } finally {
      setMinimumDeliverySaving(false);
    }
  };

  const toggleWebsiteMaintenance = async () => {
    const nextMaintenance = !websiteMaintenance;
    const confirmed = localizedConfirm(
      nextMaintenance
        ? "Turn on maintenance mode? Customers and Admin staff will be blocked until Supreme turns it off."
        : "Turn off maintenance mode and reopen the website?"
    );

    if (!confirmed) return;

    setSystemControlsSaving(true);
    try {
      const controls = await api.updateSupremeSystemControls({
        maintenance: nextMaintenance,
      });

      setWebsiteMaintenance(controls.maintenance === true);
      setMaintenanceUpdatedAt(controls.maintenanceUpdatedAt || "");

      localizedAlert(
        controls.maintenance
          ? "Maintenance mode is active. Only Supreme access remains available."
          : "Maintenance mode is off. The website is open again."
      );
    } catch (error: any) {
      localizedAlert(error?.message || "Failed to change maintenance mode.");
    } finally {
      setSystemControlsSaving(false);
    }
  };

  const loadTallyStatus = async () => {
    setTallyLoading(true);
    try {
      const res = await api.getTallyStatus();
      setTallyConnectivity(res.connectivity);
      setTodayChangesCount(res.todayChangesCount);
      setTodayChangesList(res.todayChangesList);
      setSyncLogs(res.syncStatsToday.logs);
      if ((res as any).autoSyncMinutes) {
        setTallyAutoSyncMinutes((res as any).autoSyncMinutes);
      }
      setNextAutoTallySyncAt((res as any).nextAutoTallySyncAt || "");
      setLastAutoTallySyncAt((res as any).lastAutoTallySyncAt || "");
      if ((res as any).websiteMaintenance !== undefined) {
        setWebsiteMaintenance((res as any).websiteMaintenance === true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTallyLoading(false);
    }
  };

  const loadSupremeAnalytics = async (period: "daily" | "weekly" | "yearly" = analyticsPeriod) => {
    try {
      const res = await fetch(`/api/supreme/analytics?period=${period}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analytics failed");
      setSupremeAnalytics(data);
    } catch (err) {
      console.error(err);
      setSupremeAnalytics(null);
    }
  };

  const loadCustomerData = async (period: "daily" | "weekly" | "yearly" = analyticsPeriod) => {
    setCustomerDataLoading(true);
    try {
      const res = await fetch(`/api/supreme/customer-data?period=${period}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Customer data failed");
      setCustomerData(data);
    } catch (err) {
      console.error(err);
      setCustomerData(null);
    } finally {
      setCustomerDataLoading(false);
    }
  };

  const loadCustomerDetails = async () => {
    setCustomerDetailsLoading(true);
    try {
      const res = await fetch("/api/supreme/customer-events");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Customer details failed");
      setCustomerDetails(data);
    } catch (err: any) {
      localizedAlert(err.message || "Customer details failed.");
      setCustomerDetails(null);
    } finally {
      setCustomerDetailsLoading(false);
    }
  };

  const saveCustomerPinFromSupreme = async (customer: any) => {
    const customerId = String(customer?.userId || "");
    const pin = String(customerPinDrafts[customerId] || "");
    if (!customerId || !/^\d{4}$/.test(pin) || customerPinSavingId) return;

    setCustomerPinSavingId(customerId);
    try {
      await api.setCustomerPin(customerId, pin);
      setCustomerPinDrafts((current) => ({ ...current, [customerId]: "" }));
      setCustomerDetails((current: any) => current ? ({
        ...current,
        customers: (current.customers || []).map((item: any) =>
          String(item.userId || "") === customerId ? { ...item, pinConfigured: true } : item
        ),
      }) : current);
      localizedAlert(`Customer PIN saved for ${customer?.name || customer?.loginNumber || "customer"}. Share it privately with the correct customer.`);
    } catch (error: any) {
      localizedAlert(error?.message || "Customer PIN could not be saved.");
    } finally {
      setCustomerPinSavingId("");
    }
  };

  const trackCustomerEvent = (eventType: string, details: Record<string, any> = {}) => {
    fetch("/api/customer-data/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: getCustomerAnalyticsSessionId(),
        userId: user?.id || "",
        customerName: user?.name || "Guest",
        email: user?.email || "",
        loginNumber: (user as any)?.phone || user?.email || getCustomerAnalyticsSessionId(),
        eventType,
        page: details.page || activeTab,
        item: details.item || "",
        details,
      }),
    }).catch(() => undefined);
  };

  const exportCustomerExcel = () => {
    window.location.href = "/api/supreme/customer-events/export";
  };

  const importCustomerExcel = async (file?: File | null) => {
    if (!file) return;

    setCustomerImporting(true);
    try {
      const text = await file.text();
      const res = await fetch("/api/supreme/customer-events/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Customer import failed");
      setCustomerDetails(data.dashboard || null);
      localizedAlert(`Import complete. Created: ${data.created || 0}, Updated: ${data.updated || 0}`);
    } catch (err: any) {
      localizedAlert(err.message || "Customer import failed.");
    } finally {
      setCustomerImporting(false);
    }
  };

  const loadSupremeAds = async () => {
    try {
      const res = await fetch("/api/supreme/ads");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ads fetch failed");
      setSupremeAds(data.ads || []);
    } catch (err) {
      console.error(err);
      setSupremeAds([]);
    }
  };

  const resetAdDraft = () => {
    setEditingAdId(null);
    setAdDraft({ title: "", subtitle: "", imageUrl: "", link: "", productId: "", carouselRow: 1, isActive: true });
  };

  const createHomeAd = async () => {
    try {
      const endpoint = editingAdId ? `/api/supreme/ads/${editingAdId}` : "/api/supreme/ads";
      const selectedSliderProduct = products.find((product) => String(product.id) === String(adDraft.productId));
      const adPayload = {
        ...adDraft,
        title: cleanTextValue(adDraft.title, selectedSliderProduct?.name || "").trim(),
        link: adDraft.productId ? `product:${adDraft.productId}` : adDraft.link,
        carouselRow: Number(adDraft.carouselRow) === 2 ? 2 : 1,
      };
      const res = await fetch(endpoint, {
        method: editingAdId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(adPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ad save failed");

      resetAdDraft();
      await loadSupremeAds();
      await loadCatalog();
      localizedAlert(editingAdId ? "Home page ad updated." : "Home page ad saved.");
    } catch (err: any) {
      localizedAlert(err.message || "Ad save failed.");
    }
  };

  const editHomeAd = (ad: any) => {
    setEditingAdId(ad.id);
    setAdDraft({
      title: ad.title || "",
      subtitle: ad.subtitle || "",
      imageUrl: ad.imageUrl || "",
      link: ad.link || "",
      productId: ad.productId || "",
      carouselRow: Number(ad.carouselRow) === 2 ? 2 : 1,
      isActive: ad.isActive !== false,
    });
  };

  const toggleHomeAd = async (ad: any) => {
    try {
      const res = await fetch(`/api/supreme/ads/${ad.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...ad, isActive: !ad.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ad update failed");

      await loadSupremeAds();
      await loadCatalog();
    } catch (err: any) {
      localizedAlert(err.message || "Ad update failed.");
    }
  };

  const deleteHomeAd = async (adId: string) => {
    if (!localizedConfirm("Delete this home page ad?")) return;

    try {
      const res = await fetch(`/api/supreme/ads/${adId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ad delete failed");

      if (editingAdId === adId) resetAdDraft();
      await loadSupremeAds();
      await loadCatalog();
      localizedAlert("Home page ad deleted.");
    } catch (err: any) {
      localizedAlert(err.message || "Ad delete failed.");
    }
  };

  const sendSupremeNotification = async () => {
    try {
      const res = await fetch("/api/supreme/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notificationDraft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Notification failed");

      setNotificationDraft({ ...notificationDraft, message: "" });
      await loadWebsiteNotifications();
      localizedAlert(data.note || "Notification saved.");
    } catch (err: any) {
      localizedAlert(err.message || "Notification failed.");
    }
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
    setCheckoutAfterAuth(false);
    setGoogleAuthError("");
    setCustomerPin("");
    setCustomerAuthStatus("");
  };

  const openCustomerLogin = () => {
    setManagementLoginMode(false);
    setCustomerUsesLegacyPassword(false);
    setAuthName("");
    setAuthPhone("");
    setAuthPassword("");
    setAuthError("");
    setAuthSuccessMsg("");
    setCustomerPin("");
    setCustomerAuthStatus("");
    setCustomerPrivacyAccepted(false);
    setIsAuthModalOpen(true);
  };

  const continueToCheckoutAfterCustomerAuth = (authenticatedUser: any) => {
    const role = String(authenticatedUser?.role || "customer").toLowerCase();
    if (!checkoutAfterAuth || role === "admin" || role === "supreme") return;

    setCheckoutAfterAuth(false);
    setActiveTab("cart");
    setCartStage("checkout");
  };

  const finishCustomerAuthenticationV41 = (authenticatedUser: any) => {
    setUser(authenticatedUser);
    continueToCheckoutAfterCustomerAuth(authenticatedUser);
    setAuthSuccessMsg("Login successful.");
    window.setTimeout(() => {
      setIsAuthModalOpen(false);
      setAuthName("");
      setAuthPhone("");
      setAuthEmail("");
      setAuthPassword("");
      setGoogleAuthError("");
      setCustomerPin("");
      setCustomerAuthStatus("");
    }, 450);
  };

  const submitCustomerPinLogin = async (event: React.FormEvent) => {
    event?.preventDefault();
    if (customerAuthBusy) return;
    setAuthError("");
    setCustomerAuthStatus("");
    setCustomerAuthBusy(true);
    try {
      const noticeResult = await fetch("/api/privacy/notice", { cache: "no-store" });
      const noticeResponse = await noticeResult.json();
      if (!noticeResult.ok) throw new Error(noticeResponse.error || "Unable to load the Privacy Policy.");
      setPrivacyNotice(noticeResponse);
      const data = await api.customerPinLogin(
        authName,
        authPhone,
        customerPin,
        customerPrivacyAccepted,
        String(noticeResponse.version || ""),
        customerUsesLegacyPassword ? authPassword : undefined
      );
      setCustomerAuthStatus(data.status === "created" ? "Account created. You are logged in." : "Login successful.");
      finishCustomerAuthenticationV41(data.user);
    } catch (error: any) {
      if (error?.code === "CUSTOMER_PASSWORD_REQUIRED") setCustomerUsesLegacyPassword(true);
      setAuthError(error?.message || "Customer login is temporarily unavailable.");
    } finally {
      setCustomerAuthBusy(false);
    }
  };

  const loadPrivacyCenter = async () => {
    try {
      const noticeResponse = await fetch("/api/privacy/notice", { cache: "no-store" });
      const noticeData = await noticeResponse.json();
      if (!noticeResponse.ok) throw new Error(noticeData.error || "Unable to load Privacy Policy.");
      setPrivacyNotice(noticeData);

      if (!user || String((user as any).role || "customer") !== "customer") {
        setPrivacyAccount(null);
        return;
      }

      const accountResponse = await fetch("/api/privacy/me", { cache: "no-store" });
      const accountData = await accountResponse.json();
      if (!accountResponse.ok) throw new Error(accountData.error || "Unable to load your privacy controls.");
      setPrivacyAccount(accountData);
      setPrivacyForm({
        name: String(accountData.profile?.name || ""),
        address: String(accountData.profile?.address || ""),
        area: String(accountData.profile?.area || ""),
      });
    } catch (error: any) {
      setPrivacyMessage(error?.message || "Privacy controls are temporarily unavailable.");
    }
  };

  const savePrivacyProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setPrivacyBusy(true);
    setPrivacyMessage("");
    try {
      const response = await fetch("/api/privacy/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(privacyForm),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save your details.");
      setUser((current) => current ? ({ ...current, ...data.profile } as User) : current);
      setPrivacyMessage("Your account details were saved.");
      await loadPrivacyCenter();
    } catch (error: any) {
      setPrivacyMessage(error?.message || "Unable to save your details.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const updateMarketingConsent = async (granted: boolean) => {
    setPrivacyBusy(true);
    setPrivacyMessage("");
    try {
      const response = await fetch("/api/privacy/marketing-consent", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ granted }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save your choice.");
      setPrivacyAccount((current: any) => ({ ...current, marketingConsent: data.marketingConsent }));
      setPrivacyMessage(granted ? "Optional offers are enabled." : "Optional offers are disabled.");
    } catch (error: any) {
      setPrivacyMessage(error?.message || "Unable to save your choice.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const submitPrivacyRequest = async (type: "access" | "correction" | "erasure") => {
    const labels = { access: "access", correction: "correction", erasure: "erasure" } as const;
    if (!localizedConfirm(`Submit a data ${labels[type]} request?`)) return;
    setPrivacyBusy(true);
    setPrivacyMessage("");
    try {
      const response = await fetch("/api/privacy/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit your request.");
      setPrivacyMessage(data.note || "Your request was submitted.");
      await loadPrivacyCenter();
    } catch (error: any) {
      setPrivacyMessage(error?.message || "Unable to submit your request.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const downloadMyData = async () => {
    setPrivacyBusy(true);
    setPrivacyMessage("");
    try {
      const response = await fetch("/api/privacy/export", { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Unable to prepare your data.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `amitrjmart-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setPrivacyMessage("Your data file was downloaded.");
    } catch (error: any) {
      setPrivacyMessage(error?.message || "Unable to prepare your data.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  const savePrivacyPhoneUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (privacyBusy) return;
    setPrivacyBusy(true);
    setPrivacyMessage("");
    try {
      const data = await api.updateCustomerPhone(privacyPhone, privacyPhonePin);
      setUser(data.user);
      setPrivacyPhone("");
      setPrivacyPhonePin("");
      setPrivacyMessage("Your WhatsApp mobile number was updated.");
      await loadPrivacyCenter();
    } catch (error: any) {
      setPrivacyMessage(error?.message || "Unable to update your mobile number.");
    } finally {
      setPrivacyBusy(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "about") return;
    void loadPrivacyCenter();
  }, [activeTab, (user as any)?.id]);

  const handleGoogleCredentialV41 = async (credential: string) => {
    if (!credential || googleAuthBusy) return;

    setGoogleAuthBusy(true);
    setGoogleAuthError("");
    setAuthError("");
    setAuthSuccessMsg("");

    try {
      const response = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });

      const raw = await response.text();
      let data: any = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || "Google authentication failed." };
      }

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(
            "Google login backend is not installed yet. Normal login still works."
          );
        }
        throw new Error(data?.error || "Google authentication failed.");
      }

      if (!data?.user) {
        throw new Error("Google login did not return a customer account.");
      }

      finishCustomerAuthenticationV41(data.user);
    } catch (error: any) {
      setGoogleAuthError(
        error?.message || "Google authentication could not be completed."
      );
    } finally {
      setGoogleAuthBusy(false);
    }
  };

  const reviewSentenceV41 = buildReviewSentenceV41(
    reviewExperienceIds,
    reviewSentenceSeed
  );

  const toggleReviewExperienceV41 = (id: string) => {
    setReviewCopyStatus("");
    setReviewExperienceIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id]
    );
  };

  const copyTextSafelyV41 = async (value: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }

    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  };

  const copyReviewAndOpenGoogleV41 = async () => {
    if (!reviewExperienceIds.length) {
      setReviewCopyStatus("Select at least one part of your actual experience.");
      return;
    }
    if (!reviewTruthConfirmed) {
      setReviewCopyStatus(
        "Please confirm that the selected points reflect your real experience."
      );
      return;
    }

    try {
      await copyTextSafelyV41(reviewSentenceV41);
      setReviewCopyStatus("Review sentence copied. Opening Google Reviews...");
      window.setTimeout(() => {
        window.location.assign(GOOGLE_REVIEW_URL);
      }, 350);
    } catch {
      setReviewCopyStatus(
        "Copy failed. Select the sentence manually, then open Google Reviews."
      );
    }
  };

  const openReviewMakerV41 = () => {
    setReviewSentenceSeed(Date.now());
    setReviewCopyStatus("");
    setReviewMakerOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (managementAuthBusy) return;
    setManagementAuthBusy(true);
    setAuthError("");
    setAuthSuccessMsg("");
    try {
      const { user: manager } = await api.login(authPhone, authPassword, true);
      if (manager.role !== "admin" && manager.role !== "supreme") throw new Error("A management account is required.");
      setUser(manager);
      setCheckoutAfterAuth(false);
      setLanguageReady(true);
      setActiveTab(manager.role === "admin" ? "admin" : "tally");
      setIsAuthModalOpen(false);
      setAuthPhone("");
      setAuthEmail("");
      setAuthPassword("");
    } catch (err: any) {
      setAuthError(err.message || "Login failed.");
    } finally {
      setManagementAuthBusy(false);
    }
  };

  const openManagementLogin = () => {
    setManagementLoginMode(true);
    setAuthError("");
    setAuthSuccessMsg("");
    setAuthPhone("");
    setAuthEmail("");
    setAuthPassword("");
    setIsAuthModalOpen(true);
  };

  const switchFromAdminToSupremeLogin = async () => {
    try {
      await api.logout();
    } catch (error) {
      console.error(error);
    }

    setUser(null);
    setManagementLoginMode(true);
    setAdminLatestOrderAlert(null);
    setAdminOrderReport(null);
    setAdminActionError("");
    setActiveTab("tally");
    setAuthPhone("");
    setAuthEmail("");
    setAuthPassword("");
    setAuthError("");
    setAuthSuccessMsg("");
    setIsAuthModalOpen(true);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      setUser(null);
      setCart([]);
      setSmartSavingOffer(null);
      setDeclinedSmartSavingIds([]);
      setActiveTab("store");
      setCartStage("review");
      setSupremeAnalytics(null);
      setCustomerData(null);
      setCustomerDetails(null);
      setCustomerDetailsOpen(false);
    } catch (err) {
      console.error(err);
    }
  };

  const clearAcceptedSmartSavingPricing = (items: any[]) =>
    items.map((item: any) => {
      if (!(item as any).smartSavingOfferId) return item;

      const restored = {
        ...item,
        unitPrice: calculatePackPrice(item.product, (item as any).packGrams || null),
      } as any;

      delete restored.smartSavingOfferId;
      delete restored.smartSavingLineDiscount;
      delete restored.smartSavingOriginalLineTotal;
      delete restored.smartSavingDiscountedLineTotal;
      delete restored.smartSavingSuggestedProduct;
      delete restored.smartSavingSaved;
      delete restored.smartSavingNormalPrice;
      return restored;
    });

  const addToCart = (product: Product, packGrams?: number | null) => {
    if (cleanNumberValue(product.stock, 0) <= 0) return;

    trackCustomerEvent("ADD_TO_CART", {
      page: "store",
      item: product.name,
      productId: product.id,
      packGrams: packGrams || "",
      price: calculatePackPrice(product, packGrams || null),
    });

    const normalizedPack = packGrams || null;
    const key = cartKey(product.id, normalizedPack);
    const packLabel = formatProductPackLabel(product, normalizedPack);
    const unitPrice = calculatePackPrice(product, normalizedPack);

    setCart((current) => {
      const prev = clearAcceptedSmartSavingPricing(current);
      if (availableAdditionalPacks(product, normalizedPack, prev) <= 0) return prev;

      const existing = prev.find((item) => cartKey(item.product.id, item.packGrams) === key);
      if (existing) {
        return prev.map((item) =>
          cartKey(item.product.id, item.packGrams) === key
            ? { ...item, quantity: item.quantity + 1, unitPrice, packLabel, packGrams: normalizedPack || undefined }
            : item
        );
      }

      return [...prev, { product, quantity: 1, packGrams: normalizedPack || undefined, packLabel, unitPrice }];
    });
  };

  const addManyToCart = (product: Product, quantity: number, packGrams?: number | null) => {
    for (let i = 0; i < quantity; i += 1) addToCart(product, packGrams);
  };

  const updateCartQuantity = (productId: string, delta: number, packGrams?: number | null) => {
    const found = cart.find((item) => item.product.id === productId && ((item as any).packGrams || 0) === (packGrams || 0));
    if (found) {
      trackCustomerEvent("CART_QTY_UPDATE", {
        page: "cart",
        item: found.product.name,
        productId,
        delta,
        packGrams: packGrams || "",
      });
    }

    const key = cartKey(productId, packGrams);

    setCart((current) => {
      const prev = clearAcceptedSmartSavingPricing(current);

      return prev
        .map((item) => {
          if (cartKey(item.product.id, item.packGrams) !== key) return item;

          const otherLines = prev.filter(
            (other) => cartKey(other.product.id, other.packGrams) !== key
          );
          const maxQuantity = availableAdditionalPacks(
            item.product,
            item.packGrams || null,
            otherLines
          );

          return {
            ...item,
            quantity: Math.max(
              0,
              Math.min(maxQuantity, item.quantity + delta)
            ),
          };
        })
        .filter((item) => item.quantity > 0);
    });
  };

  const removeCartItem = (productId: string, packGrams?: number | null) => {
    const key = cartKey(productId, packGrams);
    const found = cart.find(
      (item) => cartKey(item.product.id, (item as any).packGrams) === key
    );
    if (found) {
      trackCustomerEvent("REMOVE_FROM_CART", {
        page: "cart",
        item: found.product.name,
        productId,
        packGrams: packGrams || "",
      });
    }

    // Retail packs and Goni are separate cart lines for the same product.
    setCart((current) =>
      clearAcceptedSmartSavingPricing(current).filter(
        (item) => cartKey(item.product.id, (item as any).packGrams) !== key
      )
    );
  };

  const cartOriginalSubtotal = cart.reduce((acc, item) => acc + cartLineOriginalTotal(item), 0);
  const smartSavingCartDiscount = cart.reduce((acc, item) => acc + cartLineDiscount(item), 0);
  const cartSubtotal = cart.reduce((acc, item) => acc + cartLineTotal(item), 0);
  const deliveryFee = getDeliveryLine(cart.length, cartSubtotal, minimumDeliveryOrderAmount);
  const grandTotal = cartSubtotal + deliveryFee;
  const originalGrandTotal = cartOriginalSubtotal + deliveryFee;
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const cardCheckoutOriginalSubtotal = cart.reduce((acc, item) => acc + checkoutLineOriginalTotal(item, "Card"), 0);
  const upiCheckoutOriginalSubtotal = cart.reduce((acc, item) => acc + checkoutLineOriginalTotal(item, "UPI"), 0);
  const cardCheckoutSubtotal = cart.reduce((acc, item) => acc + checkoutLineTotal(item, "Card"), 0);
  const upiCheckoutSubtotal = cart.reduce((acc, item) => acc + checkoutLineTotal(item, "UPI"), 0);
  const selectedCheckoutOriginalSubtotal = paymentChoice === "Card" ? cardCheckoutOriginalSubtotal : upiCheckoutOriginalSubtotal;
  const selectedCheckoutSubtotal = paymentChoice === "Card" ? cardCheckoutSubtotal : upiCheckoutSubtotal;
  const checkoutDeliveryFee = getDeliveryLine(cart.length, selectedCheckoutSubtotal, minimumDeliveryOrderAmount);
  const cardCheckoutDeliveryFee = getDeliveryLine(cart.length, cardCheckoutSubtotal, minimumDeliveryOrderAmount);
  const upiCheckoutDeliveryFee = getDeliveryLine(cart.length, upiCheckoutSubtotal, minimumDeliveryOrderAmount);
  const cardCheckoutTotal = cardCheckoutSubtotal + cardCheckoutDeliveryFee;
  const upiCheckoutTotal = upiCheckoutSubtotal + upiCheckoutDeliveryFee;
  const paymentGrandTotal = paymentChoice === "Card" ? cardCheckoutTotal : upiCheckoutTotal;

  // v63: ₹1,999 is a FREE DELIVERY threshold, not a minimum-order blocker.
  const minimumDeliveryOrderEnabled = minimumDeliveryOrderAmount > 0;
  const minimumDeliveryEligible =
    !minimumDeliveryOrderEnabled ||
    selectedCheckoutSubtotal + 0.000001 >= minimumDeliveryOrderAmount;
  const minimumDeliveryShortfall = Math.max(
    0,
    Math.round(
      (minimumDeliveryOrderAmount - selectedCheckoutSubtotal) * 100
    ) / 100
  );

  const dualPaymentCartItems = cart.filter((item) => hasDualPaymentPrice(item.product));
  const upiPaymentLink = buildUpiPaymentLink(upiCheckoutTotal, upiOrderRef);
  const upiQrImageUrl = buildUpiQrImageUrl(upiPaymentLink);

  const openUpiApp = () => {
    if (isPlaceholderUpiId()) {
      localizedAlert("Set your real UPI QR first in .env as VITE_UPI_BASE_URI=upi://pay?pa=...&tr=...");
      return;
    }

    window.location.href = upiPaymentLink;
  };

  const sendCartAbandonSnapshot = () => {
    if (!cart.length) return;

    const payload = {
      sessionId: getCustomerAnalyticsSessionId(),
      userId: user?.id || "",
      customerName: user?.name || "Guest",
      totalAmount: grandTotal,
      items: cart.map((item) => ({
        productId: item.product.id,
        name: item.product.name,
        quantity: item.quantity,
        unitPrice: cartUnitPrice(item),
        originalTotal: cartLineOriginalTotal(item),
        discount: cartLineDiscount(item),
        total: cartLineTotal(item),
        packLabel: (item as any).packLabel || "",
      })),
    };

    const body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon("/api/customer-data/cart-abandon", blob);
        return;
      }
    } catch {
      // Fall back to fetch below.
    }

    fetch("/api/customer-data/cart-abandon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  };

  useEffect(() => {
    if (!cart.length) return;

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") sendCartAbandonSnapshot();
    };

    window.addEventListener("beforeunload", sendCartAbandonSnapshot);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("beforeunload", sendCartAbandonSnapshot);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [cart, grandTotal, user?.id, user?.name]);


  const loadSmartSavingSuggestion = async () => {
    if (!cart.length || cart.some((item: any) => item.smartSavingOfferId)) {
      setSmartSavingOffer(null);
      return;
    }

    setSmartSavingLoading(true);
    try {
      const itemsPayload = cart.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        packGrams: (item as any).packGrams || undefined,
        smartSavingOfferId: (item as any).smartSavingOfferId || undefined,
        smartSavingLineDiscount: (item as any).smartSavingLineDiscount || undefined,
        smartSavingSuggestedProduct: (item as any).smartSavingSuggestedProduct || undefined,
        paymentPricingUiVersion: "v14",
      }));

      const res = await fetch("/api/smart-saving/suggestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: getCustomerAnalyticsSessionId(),
          userId: user?.id || "",
          customerName: user?.name || "Guest",
          placement: cartStage === "checkout" ? "checkout" : "cart",
          items: itemsPayload,
          declinedOfferIds: declinedSmartSavingIds,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Smart Saving failed");
      setSmartSavingOffer(data.offer || null);
    } catch {
      setSmartSavingOffer(null);
    } finally {
      setSmartSavingLoading(false);
    }
  };

  const sendSmartSavingEvent = (eventType: string, offer = smartSavingOffer) => {
    if (!offer?.id) return;
    fetch("/api/smart-saving/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        offerId: offer.id,
        eventType,
        sessionId: getCustomerAnalyticsSessionId(),
      }),
    }).catch(() => undefined);
  };

  const acceptSmartSavingOffer = (offer = smartSavingOffer) => {
    if (!offer?.product) return;

    const product = offer.product;
    const normalizedPack = offer.grams || null;
    const key = cartKey(product.id, normalizedPack);
    const finalSellingPrice = cleanNumberValue(
      offer.finalSellingPrice || offer.offerPrice,
      calculatePackPrice(product, normalizedPack)
    );
    const discountRules = Array.isArray(offer.discountLines) ? offer.discountLines : [];

    setCart((prev) => {
      const discountedExistingItems = prev.map((item: any) => {
        const rule = discountRules.find((candidate: any) =>
          String(candidate.productId) === String(item.product.id) &&
          Number(candidate.packGrams || 0) === Number(item.packGrams || 0) &&
          Number(candidate.quantity || 0) === Number(item.quantity || 0)
        );

        if (!rule) return item;

        return {
          ...item,
          smartSavingOfferId: offer.id,
          smartSavingLineDiscount: cleanNumberValue(rule.discountAmount, 0),
          smartSavingOriginalLineTotal: cleanNumberValue(rule.originalLineTotal, cartLineOriginalTotal(item)),
          smartSavingDiscountedLineTotal: cleanNumberValue(rule.discountedLineTotal, cartLineTotal(item)),
        };
      });

      const existing = discountedExistingItems.find((item) =>
        cartKey(item.product.id, (item as any).packGrams) === key
      );

      if (existing) {
        return discountedExistingItems.map((item) =>
          cartKey(item.product.id, (item as any).packGrams) === key
            ? {
                ...item,
                quantity: Math.max(item.quantity, 1),
                unitPrice: finalSellingPrice,
                packGrams: normalizedPack || undefined,
                packLabel: offer.packLabel || formatProductPackLabel(product, normalizedPack),
                smartSavingOfferId: offer.id,
                smartSavingSuggestedProduct: true,
                smartSavingSaved: offer.totalCartDiscount || offer.saving,
                smartSavingNormalPrice: offer.normalPrice,
              }
            : item
        );
      }

      return [
        ...discountedExistingItems,
        {
          product,
          quantity: 1,
          packGrams: normalizedPack || undefined,
          packLabel: offer.packLabel || formatProductPackLabel(product, normalizedPack),
          unitPrice: finalSellingPrice,
          smartSavingOfferId: offer.id,
          smartSavingSuggestedProduct: true,
          smartSavingSaved: offer.totalCartDiscount || offer.saving,
          smartSavingNormalPrice: offer.normalPrice,
        } as any,
      ];
    });

    sendSmartSavingEvent("SMART_SAVING_ACCEPTED", offer);
    setDeclinedSmartSavingIds((current) => [...current, String(product.id)]);
    setSmartSavingOffer(null);
  };

  const declineSmartSavingOffer = (offer = smartSavingOffer) => {
    if (offer?.product?.id) {
      setDeclinedSmartSavingIds((current) => [...current, String(offer.product.id)]);
      sendSmartSavingEvent("SMART_SAVING_DECLINED", offer);
    }
    setSmartSavingOffer(null);
  };

  useEffect(() => {
    if (activeTab !== "cart" || !cart.length) return;

    const handle = window.setTimeout(() => {
      loadSmartSavingSuggestion();
    }, 450);

    return () => window.clearTimeout(handle);
  }, [
    activeTab,
    cartStage,
    cart.map((item: any) => `${item.product.id}:${item.quantity}:${item.packGrams || 0}:${item.smartSavingOfferId || ""}`).join("|"),
    user?.id,
    declinedSmartSavingIds.join("|"),
  ]);

  const requestCheckoutAccess = () => {
    if (user) {
      setCartStage("checkout");
      return;
    }

    // v38: never expose address/payment/UPI UI to a guest.
    setCheckoutAfterAuth(true);
    openCustomerLogin();
  };

  const applyCheckoutSuccess = (
    res: any,
    completedPaymentMethod: PaymentChoice,
    draft?: CheckoutDraft
  ) => {
    if (!res?.success) return;

    trackCustomerEvent("ORDER_PLACED", {
      page: "checkout",
      orderNumber: res.orderNumber,
      totalAmount: res.totalAmount,
      paymentChoice: completedPaymentMethod,
      deliveryAddress: draft?.deliveryAddress || res.deliveryAddress || "",
      deliveryArea: draft?.deliveryArea || "Silvassa",
      customerPhone: draft?.customerPhone || res.customerPhone || "",
      policyVersion: draft?.policyVersion || checkoutPolicy.version,
      paymentStatus: res.paymentStatus || "",
    });

    setPaymentChoice(completedPaymentMethod);
    setOrderSuccessDetails({
      orderId: res.orderId,
      orderNumber: res.orderNumber,
      orderStatus: normalizeOrderFlowStatus(res.orderStatus),
      totalAmount: res.totalAmount,
      tallyStatus: res.tallyStatus,
      vouchId: res.vouchId,
      customerPhone: res.customerPhone,
      expectedDelivery: res.expectedDelivery,
      paymentMethod: completedPaymentMethod,
      paymentStatus: res.paymentStatus,
      paymentProviderOrderId: res.paymentProviderOrderId,
      receiptToken: res.receiptToken,
      thankYouUrl: res.thankYouUrl,
      whatsappConfirmation: res.whatsappConfirmation,
    });
    setUser((current: any) => current ? {
      ...current,
      address: draft?.deliveryAddress || res.deliveryAddress || current.address,
      area: draft?.deliveryArea || current.area,
      phone: draft?.customerPhone || res.customerPhone || current.phone,
    } : current);
    setCart([]);
    setSmartSavingOffer(null);
    setDeclinedSmartSavingIds([]);
    setCheckoutPolicyAccepted(false);
    setDeliveryWithinFiveKmConfirmed(false);
    setCartStage("review");
    setUpiOrderRef(`AMRJ-${Date.now()}`);
    setCheckoutRequestId(`chk-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    loadCatalog();

    if (res.receiptToken && typeof window !== "undefined") {
      window.history.replaceState({}, "", `/thank-you/${encodeURIComponent(res.receiptToken)}`);
    }

    if (res.whatsappConfirmation?.redirectUrl) {
      window.setTimeout(() => {
        window.location.assign(res.whatsappConfirmation.redirectUrl);
      }, 900);
    }
  };

  const submitCheckoutDraft = async (draft: CheckoutDraft) => {
    const res = await api.checkout(
      draft.items,
      draft.paymentMethod,
      draft.sessionId,
      draft.checkoutRequestId,
      draft.deliveryAddress,
      draft.deliveryArea,
      draft.customerPhone,
      draft.policyAccepted,
      draft.policyVersion,
      draft.deliveryWithinFiveKmConfirmed
    );
    applyCheckoutSuccess(res, draft.paymentMethod, draft);
    return res;
  };

  useEffect(() => {
    if (!directThankYouToken) return;
    let cancelled = false;
    setPublicThankYouLoading(true);
    setPublicThankYouError("");
    api.getPublicThankYou(directThankYouToken)
      .then((response) => {
        if (!cancelled) setPublicThankYouReceipt(response.receipt);
      })
      .catch((error: any) => {
        if (!cancelled) setPublicThankYouError(error?.message || "Thank-you page could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setPublicThankYouLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [directThankYouToken]);

  const triggerCheckout = async () => {
    if (!user) {
      openCustomerLogin();
      return;
    }
    if (!cart.length) return;

    const safeDeliveryAddress = deliveryAddressInput.trim();
    const safeDeliveryPhone = deliveryPhoneInput.replace(/\D/g, "");
    const safeDeliveryArea = deliveryAreaInput.trim() || "Silvassa";

    if (safeDeliveryAddress.length < 8) {
      localizedAlert("Please add complete delivery address with house number, area and landmark.");
      return;
    }
    if (!/silvassa/i.test(safeDeliveryArea)) {
      localizedAlert("Delivery is available only in Silvassa and within 5 km of the store.");
      return;
    }
    if (!deliveryWithinFiveKmConfirmed) {
      localizedAlert("Please confirm that your delivery address is within 5 km of the store.");
      return;
    }
    if (safeDeliveryPhone.length < 10 || safeDeliveryPhone.length > 15) {
      localizedAlert("Enter a valid WhatsApp number with at least 10 digits.");
      return;
    }
    if (!checkoutPolicyAccepted) {
      localizedAlert("Please read and agree to the order and delivery policy before placing the order.");
      return;
    }

    const draft: CheckoutDraft = {
      items: cart.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
        packGrams: (item as any).packGrams || undefined,
        smartSavingOfferId: (item as any).smartSavingOfferId || undefined,
        smartSavingLineDiscount: (item as any).smartSavingLineDiscount || undefined,
        smartSavingSuggestedProduct: (item as any).smartSavingSuggestedProduct || undefined,
        paymentPricingUiVersion: "v14",
      })),
      paymentMethod: paymentChoice,
      sessionId: getCustomerAnalyticsSessionId(),
      checkoutRequestId,
      deliveryAddress: safeDeliveryAddress,
      deliveryArea: safeDeliveryArea,
      customerPhone: safeDeliveryPhone,
      policyAccepted: checkoutPolicyAccepted,
      policyVersion: checkoutPolicy.version,
      deliveryWithinFiveKmConfirmed,
    };

    trackCustomerEvent("CHECKOUT_STARTED", {
      page: "checkout",
      totalAmount: paymentGrandTotal,
      paymentChoice,
      items: cart.map((item) => item.product.name).join(", "),
    });

    setCheckoutLoading(true);
    setOrderSuccessDetails(null);
    try {
      await submitCheckoutDraft(draft);
    } catch (err: any) {
      localizedAlert(err.message || "Failed to complete checkout.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminActionError("");
    try {
      const productToCreate: any = { ...newProduct };
      delete productToCreate.packOptionsInputDraft;
      const res = await api.createProduct(productToCreate);
      if (res.success) {
        setIsCreateModalOpen(false);
        setNewProduct({
          name: "",
          clientName: "",
          imageUrl: "",
          hdImageUrl: "",
          imagePublicId: "",
          imageAlt: "",
          packOptionsGrams: [],
          goniEnabled: false,
          rateDisplayPriority: "one_kg",
          goniSizeKg: 30,
          goniDiscountPercent: null,
          tallyItemCode: "",
          category: "Khatol Group",
          price: 0,
          costPrice: 0,
          minOfferPrice: 0,
          minSmartSavingProfit: 10,
          maxSmartSavingDiscountPercent: 8,
          smartSavingEnabled: true,
          relatedKeywords: "",
          expiryDate: "",
          stock: 0,
          unit: "Pcs",
          description: "",
        });
        loadCatalog();
      }
    } catch (err: any) {
      setAdminActionError(err.message || "Failed to create product.");
    }
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setAdminActionError("");
    try {
      const productToSave: any = { ...editingProduct };
      delete productToSave.packOptionsInputDraft;
      const isKgGoniProduct =
        /^(kg|kgs|kilogram|kilograms)$/i.test(String(productToSave.unit || "").trim()) &&
        (
          String(productToSave.pricingBatch || "").toUpperCase() === "C" ||
          productToSave.goniFromDescription === true ||
          productToSave.goniEnabled === true
        );
      if (isKgGoniProduct && productToSave.goniManualOverride !== true) {
        const sourceText = [
          productToSave.tallyGivenName,
          productToSave.name,
          productToSave.tallyName,
          productToSave.description,
        ].filter(Boolean).join(" ");
        const sizeMatch = sourceText.match(/\b(26|30)\s*(?:kg|kgs|kilogram|kilograms)\b/i);
        const inferredSize = sizeMatch ? Number(sizeMatch[1]) : 30;
        if (inferredSize === 26 || inferredSize === 30) {
          productToSave.goniSizeKg = inferredSize;
        }
      }
      const res = await api.updateProduct(productToSave.id, productToSave);
      if (res.success) {
        setEditingProduct(null);
        loadCatalog();
      }
    } catch (err: any) {
      setAdminActionError(err.message || "Failed to update product.");
    }
  };

  const handleDeleteProduct = async (id: string, code: string) => {
    if (!localizedConfirm(`Delete product "${code}" from catalog?`)) return;
    try {
      await api.deleteProduct(id);
      loadCatalog();
    } catch (err: any) {
      localizedAlert(err.message || "Failed to delete item.");
    }
  };

  const loadTallyCodes = async () => {
    if ((user as any)?.role !== "supreme") return;

    try {
      const res = await api.getTallyCodes();
      setTallyWebsiteRootGroup(res.rootGroup || "Website Items");
      setTallyWebsiteSubgroups(res.subgroups || []);
      setAvailableTallyWebsiteSubgroups(
        res.availableSubgroups?.length ? res.availableSubgroups : (res.subgroups || [])
      );
      setActiveTallyCodes(res.codes || []);
      setStorefrontCategoryCodes(res.codes || []);
      setTallyCodeCategories(res.categoryMap || {});
      setCategoryButtonImages(res.imageMap || {});
      setCategoryButtonOrder(normalizeCategoryButtonOrder(res.codes || [], res.categoryOrder || []));
      setCategoryPackOptions((current) => ({
        ...current,
        ...((res as any).packOptionMap || {}),
      }));
      setTallyGroupPricingBatches(
        mergeTallyPricingBatchMap(
          res.subgroups || [],
          (res as any).pricingBatchMap
        )
      );
    } catch (err) {
      console.error(err);
    }
  };

  const loadStorefrontCategoryButtons = async () => {
    try {
      const res = await api.getStorefrontCategoryButtons();
      setStorefrontCategoryCodes(res.codes || []);
      setTallyCodeCategories((current) => ({ ...current, ...(res.categoryMap || {}) }));
      setCategoryButtonImages(res.imageMap || {});
      setCategoryButtonOrder(normalizeCategoryButtonOrder(res.codes || [], res.categoryOrder || []));
      setCategoryPackOptions((current) => ({ ...current, ...((res as any).packOptionMap || {}) }));
    } catch (err) {
      console.error(err);
    }
  };

  const saveCategoryButtonImages = async () => {
    setCategoryButtonImagesSaving(true);
    try {
      const activeCodes = storefrontCategoryCodes.length ? storefrontCategoryCodes : activeTallyCodes;
      const res = await api.saveCategoryButtonImages(
        categoryButtonImages,
        normalizeCategoryButtonOrder(activeCodes, categoryButtonOrder)
      );
      setStorefrontCategoryCodes(res.codes || []);
      setTallyCodeCategories((current) => ({ ...current, ...(res.categoryMap || {}) }));
      setCategoryButtonImages(res.imageMap || {});
      setCategoryButtonOrder(normalizeCategoryButtonOrder(res.codes || [], res.categoryOrder || []));
      localizedAlert("Category button images and sequence saved.");
      loadStorefrontCategoryButtons();
    } catch (err: any) {
      localizedAlert(err.message || "Failed to save category button images.");
    } finally {
      setCategoryButtonImagesSaving(false);
    }
  };

  const moveCategoryButton = (code: string, direction: -1 | 1) => {
    const activeCodes = storefrontCategoryCodes.length ? storefrontCategoryCodes : activeTallyCodes;
    setCategoryButtonOrder((current) => {
      const next = normalizeCategoryButtonOrder(activeCodes, current);
      const currentIndex = next.indexOf(code);
      const targetIndex = currentIndex + direction;
      if (currentIndex < 0 || targetIndex < 0 || targetIndex >= next.length) return next;
      [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
      return [...next];
    });
  };

  const parsePackOptionsInput = (value: string) => {
    return [...new Set(
      String(value || "")
        .split(/[,\s|]+/)
        .map(item => Math.round(cleanNumberValue(item, 0)))
        .filter(value => value >= 10 && value <= 50000)
    )].sort((a, b) => a - b);
  };

  const formatPackOptionsInput = (options?: number[]) => {
    return Array.isArray(options) ? options.join(", ") : "";
  };

  const loadCategoryPackOptions = async () => {
    if ((user as any)?.role !== "admin") return;

    try {
      const res = await api.getCategoryPackOptions();
      setStorefrontCategoryCodes(res.codes || []);
      setTallyCodeCategories((current) => ({ ...current, ...(res.categoryMap || {}) }));
      setCategoryPackOptions(res.packOptionMap || {});
    } catch (err) {
      console.error(err);
    }
  };

  const saveCategoryPackOptions = async () => {
    setCategoryPackOptionsSaving(true);
    try {
      const res = await api.saveCategoryPackOptions(categoryPackOptions);
      setStorefrontCategoryCodes(res.codes || []);
      setTallyCodeCategories((current) => ({ ...current, ...(res.categoryMap || {}) }));
      setCategoryPackOptions(res.packOptionMap || {});
      localizedAlert(`Category pack sizes saved.${(res as any).updatedProductsCount !== undefined ? ` Applied to ${(res as any).updatedProductsCount} products.` : ""}`);
      loadStorefrontCategoryButtons();
      loadCatalog();
    } catch (err: any) {
      localizedAlert(err.message || "Failed to save category pack sizes.");
    } finally {
      setCategoryPackOptionsSaving(false);
    }
  };

  const discoverWebsiteItemGroups = async (mode: "load" | "add" = "load") => {
    setTallyGroupsLoading(true);
    try {
      const res = await api.discoverTallyWebsiteGroups("All Tally Groups");
      const incoming = Array.from(new Set(res.subgroups || []))
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));

      setTallyWebsiteRootGroup(res.rootGroup || "All Tally Groups");
      setAvailableTallyWebsiteSubgroups((current) =>
        Array.from(new Set([...current, ...incoming]))
          .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
      );
      setTallyGroupPricingBatches((current) =>
        mergeTallyPricingBatchMap(
          incoming,
          current,
          (res as any).pricingBatchMap
        )
      );

      // Loading/adding groups must never silently select every group. Supreme
      // explicitly chooses the groups that should sync.
      // Discovery updates available options only. Saved/unsaved selections
      // survive a partial response or temporarily unavailable Tally group.


      if (!incoming.length) {
        localizedAlert("No Tally stock groups were returned. Check Tally and port 9000.");
      } else if (mode === "add") {
        localizedAlert(`${incoming.length} Tally groups are available. Check the new groups you want, then save.`);
      }
    } catch (err: any) {
      localizedAlert(err.message || "Failed to read Tally stock groups.");
    } finally {
      setTallyGroupsLoading(false);
    }
  };

  const selectAllTallyGroups = () => {
    const groups = [...(availableTallyWebsiteSubgroups || [])];
    setTallyWebsiteSubgroups(groups);
    setTallyGroupPricingBatches((current) =>
      mergeTallyPricingBatchMap(groups, current)
    );
  };

  const uncheckAllTallyGroups = () => {
    setTallyWebsiteSubgroups([]);
  };

  const toggleWebsiteSubgroup = (group: string) => {
    setTallyWebsiteSubgroups((current) =>
      current.includes(group)
        ? current.filter(item => item !== group)
        : [...current, group]
    );
    setTallyGroupPricingBatches((current) => ({
      ...current,
      [group]: normalizeTallyPricingBatch(
        current[group],
        defaultTallyPricingBatch(group)
      ),
    }));
  };

  const setTallyGroupPricingBatch = (
    group: string,
    batch: TallyPricingBatch
  ) => {
    setTallyGroupPricingBatches((current) => ({
      ...current,
      [group]: normalizeTallyPricingBatch(
        batch,
        defaultTallyPricingBatch(group)
      ),
    }));
  };

  const saveTallyCodes = async () => {
    const rootGroup = "All Tally Groups";
    if (!tallyWebsiteSubgroups.length) {
      localizedAlert("Select at least one Tally group.");
      return;
    }

    setTallyCodesSaving(true);
    try {
      const selectedPricingBatchMap = mergeTallyPricingBatchMap(
        tallyWebsiteSubgroups,
        tallyGroupPricingBatches
      );
      const res = await api.saveTallyCodes(
        rootGroup,
        tallyWebsiteSubgroups,
        selectedPricingBatchMap
      );
      setTallyWebsiteRootGroup(res.rootGroup || rootGroup);
      setTallyWebsiteSubgroups(res.subgroups || []);
      setTallyGroupPricingBatches(
        mergeTallyPricingBatchMap(
          res.subgroups || [],
          (res as any).pricingBatchMap,
          selectedPricingBatchMap
        )
      );
      setAvailableTallyWebsiteSubgroups((current) =>
        current.length ? current : (res.subgroups || [])
      );
      setActiveTallyCodes(res.codes || []);
      setStorefrontCategoryCodes(res.codes || []);
      setTallyCodeCategories(res.categoryMap || {});
      if (res.imageMap) setCategoryButtonImages(res.imageMap);
      setCategoryButtonOrder(normalizeCategoryButtonOrder(res.codes || [], res.categoryOrder || []));
      if (res.packOptionMap) setCategoryPackOptions(res.packOptionMap);

      localizedAlert(
        `Selected Tally groups saved: ${(res.subgroups || []).join(", ")}\n` +
        `Pricing batches: ${(res.subgroups || []).map((group: string) =>
          `${group}=${((res as any).pricingBatchMap || selectedPricingBatchMap)[group] || "A"}`
        ).join(", ")}${
          res.removedProductsCount !== undefined
            ? `\\nRemoved products from homepage: ${res.removedProductsCount}`
            : ""
        }`
      );

      await loadCatalog();
      loadTallyStatus();
      loadStorefrontCategoryButtons();
    } catch (err: any) {
      localizedAlert(err.message || "Failed to save selected Tally groups.");
    } finally {
      setTallyCodesSaving(false);
    }
  };

  const inspectTallyPriceValues = async (overrideQuery?: string) => {
    const query = cleanTextValue(
      overrideQuery ?? tallyInspectorQuery,
      ""
    ).trim();

    if (query.length < 2) {
      setTallyInspectorError(
        "Enter at least 2 characters from the Tally stock-item name."
      );
      return;
    }

    setTallyInspectorQuery(query);
    setTallyInspectorLoading(true);
    setTallyInspectorError("");

    try {
      const result = await api.inspectTallyPriceValues(query);
      setTallyInspectorResult(result);
    } catch (error: any) {
      setTallyInspectorResult(null);
      setTallyInspectorError(
        error?.message || "Failed to inspect Tally pricing values."
      );
    } finally {
      setTallyInspectorLoading(false);
    }
  };


  const runTallyPriceAudit = async (repair = false) => {
    if (!tallyWebsiteSubgroups.length) {
      localizedAlert("Select and save at least one Tally group before running the price audit.");
      return;
    }

    setTallyPriceAuditLoading(true);
    setTallyPriceAuditError("");

    try {
      if (repair) {
        setTallyLoading(true);
        try {
          await api.triggerTallySync(
            "All Tally Groups",
            tallyWebsiteSubgroups,
            mergeTallyPricingBatchMap(
              tallyWebsiteSubgroups,
              tallyGroupPricingBatches
            )
          );
          await loadCatalog();
          loadTallyStatus();
          loadTallyCodes();
          loadStorefrontCategoryButtons();
        } finally {
          setTallyLoading(false);
        }
      }

      const result = await api.auditTallyPrices();
      setTallyPriceAuditResult(result);
      setTallyPriceAuditFilter(
        result.summary.mismatch || result.summary.review || result.summary.missing
          ? "problems"
          : "all"
      );
    } catch (error: any) {
      setTallyPriceAuditResult(null);
      setTallyPriceAuditError(
        error?.message || "Failed to recheck Tally Description prices."
      );
    } finally {
      setTallyPriceAuditLoading(false);
    }
  };

  const forceTallySync = async () => {
    const rootGroup = "All Tally Groups";
    if (!tallyWebsiteSubgroups.length) {
      localizedAlert("Select and save at least one Tally group before syncing.");
      return;
    }

    setTallyLoading(true);
    try {
      const res = await api.triggerTallySync(
        rootGroup,
        tallyWebsiteSubgroups,
        mergeTallyPricingBatchMap(
          tallyWebsiteSubgroups,
          tallyGroupPricingBatches
        )
      );
      localizedAlert(
        `Tally sync completed from "${res.rootGroup || rootGroup}". ` +
        `Validated: ${res.count}. Updated: ${res.updatedCount}.`
      );
      setLastTallySyncCompleted(true);
      loadTallyStatus();
      loadCatalog();
      loadTallyCodes();
      loadStorefrontCategoryButtons();
    } catch (err: any) {
      localizedAlert(err.message || "Failed manual sync.");
    } finally {
      setTallyLoading(false);
    }
  };

  const handleToggleConnectivity = async () => {
    try {
      await api.toggleTallyConnection();
      loadTallyStatus();
    } catch (err: any) {
      localizedAlert(err.message || "Command failed.");
    }
  };

  const handleDirectXmlPost = async () => {
    setPostingXml(true);
    setXmlResponse("");
    try {
      const res = await api.postDirectXML(xmlPayloadText);
      setXmlResponse(res);
      loadTallyStatus();
    } catch (err: any) {
      setXmlResponse(`<?xml version="1.0" encoding="UTF-8"?>\n<ERROR>${err.message}</ERROR>`);
    } finally {
      setPostingXml(false);
    }
  };

  const featuredVoiceSearchableProducts = useMemo(() => {
    // v58: the voice assistant searches the FULL catalog already loaded from
    // /api/products, not only products that currently carry a Website/Tally code.
    // This matters for Featured Products, ads, manually managed items and older
    // catalog rows that are customer-facing but may not have a website code yet.
    // Internal @@@ rows remain excluded by isCustomerVoiceSearchableProduct.
    const unique = new Map<string, Product>();
    for (const product of products) {
      if (!isCustomerVoiceSearchableProduct(product)) continue;
      const id = String(product.id || "").trim();
      if (!id) continue;
      unique.set(id, product);
    }
    return Array.from(unique.values());
  }, [products]);

  const storefrontProducts = useMemo(() => {
    const tallyCodeProducts = products.filter(
      (product) => productWebsiteCodes(product).length > 0
    );

    // Customer storefront rules:
    // 1. Keep the existing Website Items / Tally category selection.
    // 2. Never show zero-stock products.
    // 3. Never show internal/disabled products marked with @@@.
    // 4. Admin and Supreme catalog lists remain unchanged.
    const sourceProducts = tallyCodeProducts.length
      ? tallyCodeProducts
      : products;

    return sourceProducts.filter(isCustomerVisibleProduct);
  }, [products]);

  const dynamicQuickCategories = useMemo(() => {
    const output: { label: string; icon: string; category: string; value: string; code?: string; count: number; imageConfig?: { imageUrl?: string; imagePublicId?: string; alt?: string } }[] = [];
    const byCode = new Map<string, { category: string; count: number }>();

    for (const product of storefrontProducts) {
      const codes = productWebsiteCodes(product);
      if (!codes.length) continue;

      const category = cleanTextValue(product.category, "Other");

      for (const code of codes) {
        const existing = byCode.get(code);
        if (!existing) {
          byCode.set(code, { category, count: 1 });
        } else {
          existing.count += 1;
          if (category.length > existing.category.length) existing.category = category;
        }
      }
    }

    const orderedCodes = normalizeCategoryButtonOrder(
      Array.from(byCode.keys()),
      categoryButtonOrder
    );
    const sequence = new Map(orderedCodes.map((code, index) => [code, index]));

    Array.from(byCode.entries())
      .sort((left, right) =>
        (sequence.get(left[0]) ?? Number.MAX_SAFE_INTEGER) -
        (sequence.get(right[0]) ?? Number.MAX_SAFE_INTEGER)
      )
      .forEach(([code, data]) => {
        output.push({
          label: data.category,
          icon: categoryIconFor(data.category),
          category: data.category,
          value: categoryCodeValue(code),
          code,
          count: data.count,
          imageConfig: categoryButtonImageConfigForCode(code, categoryButtonImages),
        });
      });

    return output;
  }, [storefrontProducts, categoryButtonImages, categoryButtonOrder]);

  const orderedCategoryButtonCodes = normalizeCategoryButtonOrder(
    storefrontCategoryCodes.length ? storefrontCategoryCodes : activeTallyCodes,
    categoryButtonOrder
  );

  const categories = useMemo(() => {
    return ["All", ...dynamicQuickCategories.map((item) => item.value)];
  }, [dynamicQuickCategories]);

  const selectedCategoryTitle = useMemo(() => {
    if (selectedCategory === "All") return t.buyAgain;
    const selectedCode = selectedCategoryCode(selectedCategory);
    if (selectedCode) {
      const found = dynamicQuickCategories.find((item) => item.value === selectedCategory);
      return showCategory(found?.category || selectedCode);
    }
    return showCategory(selectedCategory);
  }, [selectedCategory, dynamicQuickCategories, selectedLanguage]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const selectedCode = selectedCategoryCode(selectedCategory);

    return storefrontProducts
      .map((prod, index) => ({ prod, index }))
      .filter(({ prod }) => {
        const matchesSearch = productMatchesSearch(prod, q);
        const matchesCategory =
          selectedCategory === "All"
            ? true
            : selectedCode
              ? productWebsiteCodes(prod).includes(selectedCode)
              : cleanTextValue(prod.category, "Other") === selectedCategory;

        return matchesSearch && matchesCategory;
      })
      .sort((left, right) => compareProductsBySort(left, right, productSort))
      .map(({ prod }) => prod);
  }, [storefrontProducts, searchTerm, selectedCategory, productSort]);

  const adminCategories = useMemo(() => {
    const present: string[] = Array.from(
      new Set<string>(
        products
          .map((product) => cleanTextValue((product as any).category, ""))
          .filter((value): value is string => Boolean(value))
      )
    );
    return ["All", ...present.sort((a, b) => a.localeCompare(b))];
  }, [products]);

  const adminProducts = useMemo(() => {
    const query = adminSearchTerm.trim().toLowerCase();

    return products
      .map((prod, index) => ({ prod, index }))
      .filter(({ prod }) => {
        const matchesSearch =
          !query ||
          cleanTextValue(prod.name, "").toLowerCase().includes(query) ||
          cleanTextValue((prod as any).tallyGivenName, "").toLowerCase().includes(query) ||
          cleanTextValue(prod.tallyItemCode, "").toLowerCase().includes(query) ||
          cleanTextValue(prod.category, "").toLowerCase().includes(query);

        const matchesCategory =
          adminCategoryFilter === "All" ||
          cleanTextValue(prod.category, "Other") === adminCategoryFilter;

        return matchesSearch && matchesCategory;
      })
      .sort((left, right) => {
        if (adminSort === "updatedNewest") {
          return productUpdateTime(right.prod) - productUpdateTime(left.prod) || left.index - right.index;
        }

        if (adminSort === "updatedOldest") {
          return productUpdateTime(left.prod) - productUpdateTime(right.prod) || left.index - right.index;
        }

        if (adminSort === "stockHigh") {
          return cleanNumberValue(right.prod.stock, 0) - cleanNumberValue(left.prod.stock, 0) || left.index - right.index;
        }

        if (adminSort === "stockLow") {
          return cleanNumberValue(left.prod.stock, 0) - cleanNumberValue(right.prod.stock, 0) || left.index - right.index;
        }

        if (adminSort === "priceHigh") {
          return cleanNumberValue(right.prod.price, 0) - cleanNumberValue(left.prod.price, 0) || left.index - right.index;
        }

        if (adminSort === "priceLow") {
          return cleanNumberValue(left.prod.price, 0) - cleanNumberValue(right.prod.price, 0) || left.index - right.index;
        }

        return productPlacementRank(left.prod, left.index) - productPlacementRank(right.prod, right.index) || left.index - right.index;
      })
      .map(({ prod }) => prod);
  }, [products, adminSearchTerm, adminCategoryFilter, adminSort]);

  const saveAllProductPlacement = async () => {
    if (productPlacementSaveBusyRef.current) return;

    const currentProductSource = productsRef.current.length ? productsRef.current : products;
    const orderedProducts = currentProductSource
      .map((product, index) => ({ product, index }))
      .sort((left, right) =>
        productPlacementRank(left.product, left.index) - productPlacementRank(right.product, right.index) ||
        left.index - right.index
      )
      .map(({ product }) => product);
    const completeOrder = orderedProducts.map((product) => String(product.id));
    if (!completeOrder.length) return;

    productPlacementSaveBusyRef.current = true;
    setProductPlacementSaving(true);
    setProductPlacementStatus("Saving complete product placement…");
    setAdminActionError("");

    try {
      const result = await api.saveProductPlacement(completeOrder);
      const savedOrder: string[] = Array.isArray(result.productOrder) && result.productOrder.length
        ? result.productOrder.map((productId) => String(productId))
        : completeOrder;
      const savedRank = new Map<string, number>(
        savedOrder.map((productId, index): [string, number] => [productId, index])
      );
      const savedProducts = [...orderedProducts].sort((left, right) =>
        (savedRank.get(String(left.id)) ?? Number.MAX_SAFE_INTEGER) -
          (savedRank.get(String(right.id)) ?? Number.MAX_SAFE_INTEGER)
      );
      savedProducts.forEach((product, index) => {
        (product as any).storefrontSequence = index;
      });

      productsRef.current = savedProducts;
      setProducts(savedProducts);
      productPlacementDirtyRef.current = false;
      setProductPlacementDirty(false);
      setProductPlacementStatus("All product placement saved permanently.");
    } catch (error: any) {
      productPlacementDirtyRef.current = true;
      setProductPlacementDirty(true);
      setProductPlacementStatus("Placement is still unsaved. Please try Save Product Placement again.");
      setAdminActionError(error?.message || "Failed to save customer product placement.");
    } finally {
      productPlacementSaveBusyRef.current = false;
      setProductPlacementSaving(false);
    }
  };

  const moveProductPlacement = (productId: string, direction: -1 | 1) => {
    if (adminSort !== "default") return;

    const currentProductSource = productsRef.current.length ? productsRef.current : products;
    const currentProducts = currentProductSource
      .map((product, index) => ({ product, index }))
      .sort((left, right) =>
        productPlacementRank(left.product, left.index) - productPlacementRank(right.product, right.index) ||
        left.index - right.index
      )
      .map(entry => entry.product);
    const query = adminSearchTerm.trim().toLowerCase();
    const currentAdminProducts = currentProducts
      .map((prod, index) => ({ prod, index }))
      .filter(({ prod }) => {
        const matchesSearch =
          !query ||
          cleanTextValue(prod.name, "").toLowerCase().includes(query) ||
          cleanTextValue((prod as any).tallyGivenName, "").toLowerCase().includes(query) ||
          cleanTextValue(prod.tallyItemCode, "").toLowerCase().includes(query) ||
          cleanTextValue(prod.category, "").toLowerCase().includes(query);
        const matchesCategory =
          adminCategoryFilter === "All" ||
          cleanTextValue(prod.category, "Other") === adminCategoryFilter;
        return matchesSearch && matchesCategory;
      })
      .sort((left, right) => left.index - right.index)
      .map(({ prod }) => prod);

    const currentProduct = currentAdminProducts.find(product => product.id === productId);
    if (!currentProduct) return;

    // Stock changes must never alter the saved customer placement sequence.
    const placementPeers = currentAdminProducts;
    const currentPeerIndex = placementPeers.findIndex(product => product.id === productId);
    const targetProduct = placementPeers[currentPeerIndex + direction];
    if (!targetProduct) return;

    const nextOrder = currentProducts.map(product => product.id);
    const currentIndex = nextOrder.indexOf(productId);
    const targetIndex = nextOrder.indexOf(targetProduct.id);
    if (currentIndex < 0 || targetIndex < 0) return;

    [nextOrder[currentIndex], nextOrder[targetIndex]] = [nextOrder[targetIndex], nextOrder[currentIndex]];
    const nextProducts = [...currentProducts];
    [nextProducts[currentIndex], nextProducts[targetIndex]] = [nextProducts[targetIndex], nextProducts[currentIndex]];
    nextProducts.forEach((product, index) => {
      (product as any).storefrontSequence = index;
    });

    productsRef.current = nextProducts;
    setProducts(nextProducts);
    productPlacementDirtyRef.current = true;
    setProductPlacementDirty(true);
    setProductPlacementStatus("Placement changed. Click Save Product Placement when finished.");
    setAdminActionError("");
  };

  useEffect(() => {
    if (!productPlacementDirty) return;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [productPlacementDirty]);

  useEffect(() => {
    const query = searchTerm.trim();
    if (activeTab !== "store" || query.length < 2) return;

    const handle = window.setTimeout(() => {
      const matchedProducts = filteredProducts.slice(0, 20).map((product) => ({
        id: product.id,
        name: product.name,
        category: product.category,
      }));

      fetch("/api/customer-data/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: getCustomerAnalyticsSessionId(),
          userId: user?.id || "",
          customerName: user?.name || "Guest",
          query,
          resultCount: filteredProducts.length,
          matchedProducts,
        }),
      }).catch(() => undefined);
    }, 900);

    return () => window.clearTimeout(handle);
  }, [searchTerm, activeTab, filteredProducts, user?.id, user?.name]);


  // v60: Store carousel effects MUST live at App hook level.
  // StoreView() is invoked conditionally from the main render, so placing useEffect
  // inside StoreView made React's hook count change whenever the user navigated,
  // logged in to a role that changes tabs, or opened another activity. That caused
  // the white/blank screen with a hook-order runtime error.
  const normalizeStorePromoTarget = (value: unknown) =>
    cleanTextValue(value, "")
      .toLocaleLowerCase("en-IN")
      .replace(/^product\s*[:=]\s*/i, "")
      .replace(/https?:\/\/[^/]+/gi, "")
      .replace(/[?#].*$/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const resolveStorePromoProduct = (ad: any): Product | null => {
    const explicitCandidates = [
      ad?.productId,
      ad?.productID,
      ad?.tallyItemCode,
      ad?.link,
    ]
      .map((value) => cleanTextValue(value, "").trim())
      .filter(Boolean);

    for (const candidate of explicitCandidates) {
      const direct = products.find((product) =>
        [
          product.id,
          (product as any).tallyItemCode,
          (product as any).tallyName,
          product.name,
        ].some((value) =>
          normalizeStorePromoTarget(value) === normalizeStorePromoTarget(candidate)
        )
      );
      if (direct) return direct;
    }

    const rawLinkTarget = cleanTextValue(ad?.link, "").trim();
    const descriptiveTarget = normalizeStorePromoTarget(
      /^product\s*[:=]/i.test(rawLinkTarget)
        ? rawLinkTarget
        : [ad?.title, ad?.subtitle].filter(Boolean).join(" ")
    );
    if (!descriptiveTarget) return null;

    const targetTokens = descriptiveTarget
      .split(/\s+/)
      .filter((token) => token.length >= 3);

    let best: Product | null = null;
    let bestScore = 0;
    products.forEach((product) => {
      const productText = normalizeStorePromoTarget(
        [product.name, product.category, (product as any).tallyName]
          .filter(Boolean)
          .join(" ")
      );
      if (!productText) return;

      if (
        productText.includes(descriptiveTarget) ||
        descriptiveTarget.includes(normalizeStorePromoTarget(product.name))
      ) {
        best = product;
        bestScore = 1000;
        return;
      }

      const score = targetTokens.reduce(
        (sum, token) => sum + (productText.includes(token) ? 1 : 0),
        0
      );
      if (score > bestScore) {
        best = product;
        bestScore = score;
      }
    });

    return bestScore >= Math.min(2, Math.max(1, targetTokens.length)) ? best : null;
  };

  const configuredStorePromoSlides = homeAds
    .filter((ad) => ad?.isActive !== false)
    .map((ad) => {
      const product = resolveStorePromoProduct(ad);
      return {
        id: `ad-${ad.id}`,
        title: cleanTextValue(ad.title, product?.name || "Featured product"),
        subtitle: cleanTextValue(ad.subtitle, "Tap to view product"),
        imagePublicId: cleanTextValue(ad.imagePublicId, product ? productImagePublicId(product) : ""),
        imageUrl: cleanTextValue(ad.imageUrl, product ? productImageUrl(product) : ""),
        product,
        carouselRow: Number(ad.carouselRow) === 2 ? 2 : 1,
      };
    })
    .filter((slide) => Boolean(slide.product));

  const featuredProductsById = storeControls.featured.managed
    ? new Map<string, Product>(products.map(product => [product.id, product]))
    : null;
  const managedStorePromoSlides = storeControls.featured.entries.flatMap(entry => {
    const product = entry.enabled ? featuredProductsById?.get(entry.productId) : undefined;
    if (!product || !isCustomerVisibleProduct(product)) return [];
    return [{
      id: `product-${product.id}`,
      title: cleanTextValue(product.name, "Featured product"),
      subtitle: `${showCategory(product.category)} • Tap to shop`,
      imagePublicId: productImagePublicId(product),
      imageUrl: productImageUrl(product),
      product,
      carouselRow: 1 as 1 | 2,
    }];
  });

  // v81: Keep configured featured products first, but always fill the carousel
  // with additional distinct in-stock products so one configured ad cannot collapse
  // the fullscreen experience to a single product.
  const featuredSeenProductIds = new Set<string>();
  const dedupedConfiguredStorePromoSlides = configuredStorePromoSlides.filter((slide: any) => {
    const productId = String(slide?.product?.id || slide?.id || "");
    if (!productId || featuredSeenProductIds.has(productId)) return false;
    featuredSeenProductIds.add(productId);
    return true;
  });
  // v98: Featured Products is driven ONLY by active Home Page Ads.
  // Do not append unrelated catalog products to the Featured carousel.
  // Featured Products must come only from the current Home Page Ads.
  // The configured slide list already comes directly from homeAds, so do not
  // apply a second client-side ID filter that can temporarily blank the app
  // while the Home Ads request is refreshing.
  const storePromoSlides = !storeControls.featured.enabled ? [] : storeControls.featured.managed
    ? managedStorePromoSlides
    : dedupedConfiguredStorePromoSlides;

  const storeFeaturedCarouselSafeIndex = storePromoSlides.length
    ? ((featuredCarouselIndex % storePromoSlides.length) + storePromoSlides.length) % storePromoSlides.length
    : 0;

  useEffect(() => {
    if (typeof window === "undefined" || !storePromoSlides.length) return;
    const match = window.location.pathname.match(/^\/featured(?:\/([^/?#]+))?\/?$/);
    if (!match) return;

    const requestedProductId = match[1] ? decodeURIComponent(match[1]) : "";
    const routeKey = `${window.location.pathname}|${storePromoSlides.map((slide: any) => slide.product?.id || "").join(",")}`;
    if (directFeaturedRouteOpenedRef.current === routeKey) return;
    directFeaturedRouteOpenedRef.current = routeKey;

    const requestedIndex = requestedProductId
      ? storePromoSlides.findIndex((slide: any) => String(slide.product?.id || "") === requestedProductId)
      : 0;
    const nextIndex = requestedIndex >= 0 ? requestedIndex : 0;
    setActiveTab("store");
    setFeaturedCarouselIndex(nextIndex);
    setHomeCarouselFullscreen(true);
    const timer = window.setTimeout(() => {
      featuredPlaybackRef.current?.start(nextIndex);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [storePromoSlides.map((slide: any) => String(slide.product?.id || "")).join("|")]);

  const storeFeaturedCarouselImageSrc = (slide: any): string => {
    const product = slide?.product as Product | undefined;
    return (
      productImageUrl(product) ||
      cleanTextValue(slide?.imageUrl, "") ||
      productHighQualityImageUrl(product) ||
      "/rj-group-logo.png"
    );
  };

  // v81: Preload nearby images only. Speech sequencing is driven by the utterance
  // completion callback below, so the next card cannot appear before the current
  // product name/price has finished speaking.
  useEffect(() => {
    if (!homeCarouselFullscreen || !storePromoSlides.length || typeof window === "undefined") return;

    const count = storePromoSlides.length;
    const offsets = [-2, -1, 0, 1, 2];
    for (const offset of offsets) {
      const index = ((storeFeaturedCarouselSafeIndex + offset) % count + count) % count;
      const src = storeFeaturedCarouselImageSrc(storePromoSlides[index]);
      if (!src || featuredCarouselPreloadedRef.current.has(src)) continue;

      featuredCarouselPreloadedRef.current.add(src);
      const image = new Image();
      image.decoding = "async";
      image.src = src;
      image.decode?.().catch(() => undefined);
    }
  }, [homeCarouselFullscreen, storeFeaturedCarouselSafeIndex, storePromoSlides.length]);

  useEffect(() => {
    if (!homeCarouselFullscreen || activeTab !== "store" || featuredYoutubePromoOpen || typeof window === "undefined") {
      if (featuredYoutubePromoTimerRef.current !== null) {
        window.clearTimeout(featuredYoutubePromoTimerRef.current);
        featuredYoutubePromoTimerRef.current = null;
      }
      return;
    }

    const scheduleNextVideo = () => {
      if (featuredYoutubePromoTimerRef.current !== null) {
        window.clearTimeout(featuredYoutubePromoTimerRef.current);
      }
      featuredYoutubePromoTimerRef.current = window.setTimeout(() => {
        featuredYoutubePromoTimerRef.current = null;
        if (!homeCarouselFullscreen || activeTab !== "store") return;
        featuredPlaybackRef.current?.stop();
        setFeaturedYoutubePromoOpen(true);
      }, FEATURED_YOUTUBE_INTERVAL_MS);
    };

    // v85: Show channel video after 7 minutes of Featured Products, then resume
    // the same featured-product speech sequence after the video finishes.
    scheduleNextVideo();

    return () => {
      if (featuredYoutubePromoTimerRef.current !== null) {
        window.clearTimeout(featuredYoutubePromoTimerRef.current);
        featuredYoutubePromoTimerRef.current = null;
      }
    };
  }, [homeCarouselFullscreen, activeTab, featuredYoutubePromoOpen]);

  const handleFeaturedYoutubeEnded = () => {
    setFeaturedYoutubePromoOpen(false);
    window.setTimeout(() => {
      if (!homeCarouselFullscreen || activeTab !== "store") return;
      featuredPlaybackRef.current?.start(storeFeaturedCarouselSafeIndex);
      if (featuredYoutubePromoTimerRef.current !== null) {
        window.clearTimeout(featuredYoutubePromoTimerRef.current);
      }
      featuredYoutubePromoTimerRef.current = window.setTimeout(() => {
        featuredYoutubePromoTimerRef.current = null;
        if (!homeCarouselFullscreen || activeTab !== "store") return;
        featuredPlaybackRef.current?.stop();
        setFeaturedYoutubePromoOpen(true);
      }, FEATURED_YOUTUBE_INTERVAL_MS);
    }, 150);
  };

  useEffect(() => {
    if (!featuredYoutubePromoOpen) return;
    featuredPlaybackRef.current?.stop();
  }, [featuredYoutubePromoOpen]);

  const openProductSheet = (product: Product, fullscreen = false) => {
    trackCustomerEvent("PRODUCT_VIEW", {
      page: "store",
      item: product.name,
      productId: product.id,
      category: product.category,
      price: product.price,
    });

    const options = getPackOptions(product);
    const defaultIsGoni =
      getRateDisplayPriority(product) === "goni" && hasGoniOption(product);
    const defaultPack = defaultIsGoni
      ? getGoniGrams(product)
      : (options.includes(1000) ? 1000 : options[0] || null);
    const stockLimit = availableAdditionalPacks(
      product,
      defaultPack,
      cart
    );
    setProductSheetFullscreen(fullscreen);
    setSelectedProduct(product);
    setSelectedPackGrams(defaultPack);
    setSelectedPackIsGoni(defaultIsGoni);
    setSheetQty(stockLimit > 0 ? 1 : 0);
  };

  const goToCart = (stage: CartStage = "review") => {
    setCartStage(stage);
    setActiveTab("cart");
    setOrderSuccessDetails(null);
  };

  const shareCustomerLink = async (url: string, title: string) => {
    if (!url || typeof window === "undefined") return;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      localizedAlert("Link copied. You can now share it with customers.");
    } catch (error: any) {
      if (String(error?.name || "") === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        localizedAlert("Link copied. You can now share it with customers.");
      } catch {
        localizedAlert(url);
      }
    }
  };

  if (directThankYouToken) {
    return PublicThankYouView();
  }

  const directFeaturedPath =
    typeof window !== "undefined" && /^\/featured(?:\/[^/?#]+)?\/?$/.test(window.location.pathname);

  if (
    maintenanceStatusReady &&
    websiteMaintenance &&
    (user as any)?.role !== "supreme"
  ) {
    return (
      <div className="mobile-canvas maintenance-canvas">
        <section className="phone-shell maintenance-shell">
          <div className="status-line">
            <span>Amit RJ Mart</span>
            <span>Maintenance</span>
          </div>

          <div className="maintenance-icon-wrap">
            <RefreshCw className="h-10 w-10" />
          </div>

          <span className="maintenance-label">Website under maintenance</span>
          <h1>We’ll be back shortly.</h1>
          <p>
            Amit RJ Mart is temporarily unavailable while the store is being
            updated. Ordering, customer accounts and Admin access are paused.
          </p>

          {maintenanceUpdatedAt && (
            <small>
              Updated: {new Date(maintenanceUpdatedAt).toLocaleString("en-IN")}
            </small>
          )}

          <button
            className="primary-action"
            type="button"
            onClick={openManagementLogin}
          >
            Supreme login
          </button>

          <button
            className="secondary-action"
            type="button"
            onClick={loadPublicSystemStatus}
          >
            Check again
          </button>
        </section>
        {AuthModal()}
      </div>
    );
  }

  if (!languageReady && user?.role !== "admin" && !directFeaturedPath) {
    return (
      <div className="mobile-canvas">
        <section className="phone-shell language-shell">
          <div className="status-line">
            <span>9:41</span>
            <span>5G ▮</span>
          </div>
<div className="brand-orb">
            <ShoppingCart className="h-9 w-9" />
          </div>
          <h1 className="screen-title text-center">{t.chooseTitle}</h1>
          <p className="screen-subtitle text-center">{t.chooseSubtitle}</p>

          <div className="mt-7 space-y-3">
            {languageOptions.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setSelectedLanguage(lang.code)}
                className={`language-card ${selectedLanguage === lang.code ? "selected" : ""}`}
              >
                <span>
                  <strong>{lang.top}</strong>
                  <small>{lang.bottom}</small>
                </span>
                <span
                  className="audio-dot"
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    speakLanguageIntro(lang.code);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      speakLanguageIntro(lang.code);
                    }
                  }}
                >
                  <Volume2 className="h-4 w-4" />
                </span>
              </button>
            ))}
          </div>

          <button className="primary-action mt-5" onClick={saveLanguageAndContinue}>
            {t.continue}
          </button>
          <button className="support-link" onClick={openCustomerLogin}>
            {t.needHelp}
          </button>
        </section>
        {AuthModal()}
      </div>
    );
  }

  return (
    <div className="app-bg">
      <div className={activeTab === "admin" || activeTab === "tally" ? "wide-shell" : "phone-shell"}>
        {StatusBar()}
        {TopBar()}

        {(user as any)?.role === "supreme" && tallyConnectivity.status === "offline" && (
          <div className="soft-alert amber mb-3">
            <AlertTriangle className="h-4 w-4" />
            <span>Tally is offline. Orders will queue safely until connection is restored.</span>
          </div>
        )}

        {isOffline && cart.length > 0 && OfflineSavedCard()}

        <main
          className="screen-body"
          style={{
            // v45: reserve a real no-overlap zone for the fixed bottom navigation.
            // Store needs extra room for both View Cart and the navigation bar.
            paddingBottom:
              activeTab === "store" && cart.length > 0
                ? "calc(196px + env(safe-area-inset-bottom))"
                : "calc(132px + env(safe-area-inset-bottom))",
          }}
        >
          {activeTab === "store" && !orderSuccessDetails && StoreView()}
          {activeTab === "cart" && !orderSuccessDetails && CartView()}
          {orderSuccessDetails && SuccessView()}
          {activeTab === "orders" && !orderSuccessDetails && OrdersView()}
          {activeTab === "help" && !orderSuccessDetails && HelpView()}
          {activeTab === "about" && !orderSuccessDetails && AboutView()}
          {activeTab === "admin" && !orderSuccessDetails && AdminView()}
          {activeTab === "tally" && !orderSuccessDetails && TallyView()}
        </main>

        {!orderSuccessDetails && BottomNav()}
      </div>

      {ProductBottomSheet()}
      {ProductDescriptionModal()}
      {AuthModal()}
      {ReviewMakerModalV41()}
      {ProductFormModal({ mode: "create" })}
      {ProductFormModal({ mode: "edit" })}
    </div>
  );

  function StatusBar() {
    return (
      <div className="status-line">
        <span>9:41</span>
        <span>{isOffline ? "△" : "5G"} ▮</span>
      </div>
    );
  }

  function TopBar() {
    const title =
      activeTab === "store"
        ? "Amitrjmart"
        : activeTab === "cart"
          ? cartStage === "checkout"
            ? "Checkout"
            : "Your cart"
          : activeTab === "orders"
            ? "Orders"
            : activeTab === "help"
              ? "Help chat"
              : activeTab === "about"
                ? "About"
                : activeTab === "admin"
              ? "Admin catalog"
              : (user as any)?.role === "supreme" ? "Supreme Hub" : "Tally Hub";

    return (
      <header className="topbar">
        <div className="flex items-center gap-2 min-w-0">
          {activeTab !== "store" ? (
            <button className="icon-btn" onClick={() => setActiveTab("store")} aria-label="Back home">
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <button className="home-logo-pill" onClick={() => setSelectedCategory("All")} aria-label="Amit RJ Mart home">
              <img src="/amitrjmart-rj-logo.webp" alt="Amit RJ Mart RJ Group logo" />
              <span>Amitrjmart</span>
            </button>
          )}
          {activeTab !== "store" && <h2 className="topbar-title">{title}</h2>}
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "store" && (
            <button className="icon-btn" onClick={() => loadCatalog()} aria-label="Refresh catalog">
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          <button
            className={`speaker-btn audio-guide-toggle ${audioGuideOn ? "active" : ""}`}
            aria-label={audioGuideOn ? "Voice help enabled" : "Voice help disabled"}
            title={audioGuideOn ? "Voice help enabled" : "Voice help disabled"}
            onClick={toggleAudioGuide}
          >
            <Volume2 className="h-4 w-4" />
          </button>
          {user?.role !== "admin" && (
            <button className="profile-btn" onClick={() => setActiveTab("help")} title="Help chat" aria-label="Help chat">
              <HelpCircle className="h-4 w-4" />
            </button>
          )}
          {user?.role !== "admin" && (
            <button className="language-switch-btn" onClick={openLanguagePage} title="Change language">
              {currentLanguageOption.top}
            </button>
          )}
          {user ? (
            <button className="profile-btn" onClick={handleLogout} title="Logout">
              <UserRound className="h-4 w-4" />
            </button>
          ) : (
            <button className="profile-btn" onClick={openCustomerLogin} title="Login">
              <KeyRound className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>
    );
  }


  function StoreView() {
    // v60: carousel hooks were moved to App level to keep hook order stable.
    const promoSlides = storePromoSlides;
    const featuredCarouselSafeIndex = storeFeaturedCarouselSafeIndex;
    const featuredCarouselImageSrc = storeFeaturedCarouselImageSrc;

    const featuredCarouselOffset = (index: number): number => {
      const count = promoSlides.length;
      if (count <= 1) return 0;
      let offset = index - featuredCarouselSafeIndex;
      if (offset > count / 2) offset -= count;
      if (offset < -count / 2) offset += count;
      return offset;
    };

    const featuredCarouselClass = (offset: number): string => {
      if (offset === 0) return "is-center";
      if (offset === -1) return "is-left";
      if (offset === 1) return "is-right";
      if (offset === -2) return "is-far-left";
      if (offset === 2) return "is-far-right";
      return "is-hidden";
    };

    const configuredRowOneSlides = promoSlides.filter((slide: any) => Number(slide.carouselRow) !== 2);
    const configuredRowTwoSlides = promoSlides.filter((slide: any) => Number(slide.carouselRow) === 2);
    // Fullscreen is always two lines. When one line has no configured products yet,
    // mirror the available set so the full-screen experience never collapses back
    // to a single line. As soon as Supreme assigns products to both lines, each
    // line shows only its assigned products.
    const fullscreenRowOneSlides = configuredRowOneSlides.length ? configuredRowOneSlides : promoSlides;
    const fullscreenRowTwoSlides = configuredRowTwoSlides.length ? configuredRowTwoSlides : promoSlides;

    // Always render two identical groups. The track moves exactly one group
    // width and restarts at the identical second copy, producing a seamless loop
    // even when only one promotional slide is configured.
    const promoGroups = [0, 1];

    const rotatePromoSlides = <T,>(items: T[], offset = 0): T[] => {
      if (!items.length) return items;
      const safeOffset = ((offset % items.length) + items.length) % items.length;
      if (safeOffset === 0) return items;
      return [...items.slice(safeOffset), ...items.slice(0, safeOffset)];
    };

    const fullscreenBaseLaneOneSlides = fullscreenRowOneSlides.length ? fullscreenRowOneSlides : promoSlides;
    const fullscreenBaseLaneTwoSlides = fullscreenRowTwoSlides.length ? fullscreenRowTwoSlides : promoSlides;

    // v37: normalize every lane to the exact same number of fixed-ratio cards.
    // Equal card count + equal card geometry + one shared duration gives every
    // lane the same physical scroll speed and the same animation phase.
    const fullscreenSharedLaneCount = Math.max(
      4,
      fullscreenBaseLaneOneSlides.length,
      fullscreenBaseLaneTwoSlides.length
    );

    const normalizeLaneSlides = <T,>(items: T[], targetCount: number): T[] => {
      if (!items.length || targetCount <= 0) return [];
      return Array.from(
        { length: targetCount },
        (_, index) => items[index % items.length]
      );
    };

    const normalizedLaneOneSlides = normalizeLaneSlides(
      fullscreenBaseLaneOneSlides,
      fullscreenSharedLaneCount
    );
    const normalizedLaneTwoSlides = normalizeLaneSlides(
      fullscreenBaseLaneTwoSlides,
      fullscreenSharedLaneCount
    );

    const fullscreenLaneOffsetOne = Math.max(
      1,
      Math.floor(fullscreenSharedLaneCount / 2)
    );
    const fullscreenLaneOffsetTwo = Math.max(
      1,
      Math.floor(fullscreenSharedLaneCount / 2)
    );

    const fullscreenSharedLaneDuration = Math.max(
      24,
      fullscreenSharedLaneCount * 6.4
    );

    const fullscreenLaneConfigs = [
      { lane: 1, slides: rotatePromoSlides(normalizedLaneOneSlides, 0), label: "Lane 1" },
      { lane: 2, slides: rotatePromoSlides(normalizedLaneOneSlides, fullscreenLaneOffsetOne), label: "Lane 2" },
      { lane: 3, slides: rotatePromoSlides(normalizedLaneTwoSlides, 0), label: "Lane 3" },
      { lane: 4, slides: rotatePromoSlides(normalizedLaneTwoSlides, fullscreenLaneOffsetTwo), label: "Lane 4" },
    ];


    const isOilFeaturedProduct = (product: Product) => {
      if (!product) return false;
      const values = [
        (product as any).category,
        (product as any).websiteCategory,
        (product as any).tallyGroup,
        (product as any).tallyCategory,
        (product as any).unit,
      ].map((value) => categoryKey(value));
      return values.some((value) =>
        value === "oil group" ||
        value === "oil" ||
        value.includes("oil group") ||
        value.includes("oil") ||
        value.includes("tel") ||
        value.includes("tail") ||
        value.includes("તેલ") ||
        value.includes("तेल")
      );
    };

    const getFeaturedOilDualPrices = (product: Product, grams?: number | null) => {
      if (!isOilFeaturedProduct(product)) return null;
      const cash = cleanNumberValue((product as any).cashPrice, 0);
      const upi = cleanNumberValue((product as any).upiPrice, 0);
      if (cash <= 0 || upi <= 0) return null;

      const requestedGrams = Math.max(0, Math.round(cleanNumberValue(grams, 0)));
      const pricingBatch = String((product as any).pricingBatch || "A");
      const scale = pricingBatch === "B" && requestedGrams > 0
        ? requestedGrams / 1000
        : 1;

      return {
        cashPrice: Math.max(1, roundQuantitySellingPrice(cash * scale)),
        upiPrice: Math.max(1, roundQuantitySellingPrice(upi * scale)),
      };
    };

    // v29: use the same storefront pricing engine as the product sheet/checkout
    // so fullscreen promotional cards never show a stale raw product.price value.
    const getFullscreenSliderPrice = (
      product: Product,
      requestedPackGrams?: number | null
    ) => {
      const packOptions = getPackOptions(product);
      const requested = Math.round(cleanNumberValue(requestedPackGrams, 0));
      const grams =
        requested > 0 && packOptions.includes(requested)
          ? requested
          : packOptions.length > 0
            ? packOptions[0]
            : null;
      const fixedPackGrams = clientFixedWeightPackGrams(product);
      const packLabel = grams
        ? formatProductPackLabel(product, grams)
        : fixedPackGrams
          ? formatPackLabel(fixedPackGrams)
          : "";
      const mrp = calculatePackMrp(product, grams);
      const oilDualPrices = getFeaturedOilDualPrices(product, grams);

      if (oilDualPrices || hasDualPaymentPrice(product)) {
        const cardPrice = oilDualPrices
          ? oilDualPrices.cashPrice
          : calculatePaymentPackPrice(product, grams, "Card");
        const upiPrice = oilDualPrices
          ? oilDualPrices.upiPrice
          : calculatePaymentPackPrice(product, grams, "UPI");
        return {
          isDual: true,
          packLabel,
          mrp,
          cashPrice: cardPrice,
          upiPrice,
          cashDiscount: mrp > cardPrice ? Math.round((((mrp - cardPrice) / mrp) * 100) * 100) / 100 : 0,
          upiDiscount: mrp > upiPrice ? Math.round((((mrp - upiPrice) / mrp) * 100) * 100) / 100 : 0,
          sellingPrice: 0,
          discount: 0,
        };
      }

      return {
        isDual: false,
        packLabel,
        mrp,
        cashPrice: 0,
        upiPrice: 0,
        cashDiscount: 0,
        upiDiscount: 0,
        sellingPrice: calculatePackPrice(product, grams),
        discount: calculateDisplayedDiscount(product, grams),
      };
    };

    const featuredVoiceMatches = featuredVoiceMatchIds
      .map((productId) =>
        featuredVoiceSearchableProducts.find(
          (product) => product.id === productId
        )
      )
      .filter((product): product is Product => Boolean(product));

    const featuredVoicePrimaryProduct = featuredVoiceMatches[0] || null;
    // v56: Featured Products is Hindi-first even when the surrounding storefront
    // is English. Gujarati selection keeps Gujarati voice behavior.
    const featuredVoiceConversationLanguage: LanguageCode =
      selectedLanguage === "gu" ? "gu" : "hi";
    const featuredVoiceEffectiveTranscript =
      featuredVoiceResolvedTranscript || featuredVoiceTranscript;
    const featuredVoiceIntent = parseFeaturedVoicePackIntent(
      featuredVoiceEffectiveTranscript
    );

    function featuredVoiceProductIntentBoost(
      product: Product,
      intent: FeaturedVoicePackIntent
    ) {
      if (!intent.explicit) return 0;

      if (intent.kind === "weight" && intent.grams) {
        const fixedPack = clientFixedWeightPackGrams(product);
        const options = getPackOptions(product);

        if (fixedPack === intent.grams) return 360;
        if (options.includes(intent.grams)) return 310;

        if (fixedPack && fixedPack !== intent.grams) return -140;
        if (
          String((product as any).pricingBatch || "A") === "B" &&
          !isClientSinglePackProduct(product)
        ) {
          return 120;
        }
        return -40;
      }

      if (intent.kind === "volume" && intent.milliliters) {
        const fixedVolume = clientFixedVolumePackMl(product);
        if (fixedVolume === intent.milliliters) return 420;
        if (fixedVolume && fixedVolume !== intent.milliliters) return -180;

        const searchable = normalizeVoiceSearchText(
          [
            shortUnit(product.unit),
            product.name,
            (product as any).clientName,
            (product as any).tallyGivenName,
          ]
            .filter(Boolean)
            .join(" ")
        );
        const requestedLabel = formatFeaturedVoiceVolumeLabel(
          intent.milliliters
        ).toLowerCase();
        if (
          requestedLabel &&
          searchable.replace(/\s+/g, "").includes(requestedLabel)
        ) {
          return 360;
        }
        return clientStockUnitKind(product.unit) === "litre" ? 80 : -100;
      }

      if (intent.kind === "count") {
        const unitKind = clientStockUnitKind(product.unit);
        if (unitKind !== "count") return -80;

        const searchable = normalizeVoiceSearchText(
          [
            shortUnit(product.unit),
            product.name,
            (product as any).clientName,
            (product as any).tallyGivenName,
          ]
            .filter(Boolean)
            .join(" ")
        );
        const family = featuredVoiceCountUnitFamily(searchable);

        if (intent.countUnit && family === intent.countUnit) return 280;
        if (intent.countUnit && searchable.includes(intent.countUnit)) return 220;
        return 120;
      }

      return 0;
    }

    function rankFeaturedVoiceMatchesWithIntent(rawTranscript: string) {
      const intent = parseFeaturedVoicePackIntent(rawTranscript);
      const searchText = intent.explicit
        ? intent.productQuery
        : intent.productQuery || normalizeFeaturedVoiceProductQuery(rawTranscript);

      const pendingIds = featuredVoicePendingChoiceRef.current.productIds;
      const usePendingChoices =
        intent.explicit &&
        !searchText &&
        pendingIds.length > 0;

      let ranked = usePendingChoices
        ? pendingIds
            .map((productId) =>
              featuredVoiceSearchableProducts.find(
                (product) => product.id === productId
              )
            )
            .filter((product): product is Product => Boolean(product))
            .map((product) => ({ product, score: 1000 }))
        : rankFeaturedVoiceProductMatches(
            featuredVoiceSearchableProducts,
            searchText
          );

      // v58: when exact/token matching misses a spoken brand spelling, retry only
      // against the real loaded catalog with conservative fuzzy token coverage.
      if (!ranked.length && searchText) {
        ranked = rankFeaturedVoiceCatalogRescue(
          featuredVoiceSearchableProducts,
          searchText
        );
      }

      return ranked
        .map((entry) => ({
          ...entry,
          score: entry.score + featuredVoiceProductIntentBoost(entry.product, intent),
        }))
        .sort((left, right) =>
          right.score - left.score ||
          cleanTextValue(left.product.name, "").localeCompare(
            cleanTextValue(right.product.name, ""),
            undefined,
            { numeric: true, sensitivity: "base" }
          )
        )
        .slice(0, 8);
    }

    function featuredVoiceVariantFamilyKey(product: Product) {
      return normalizeVoiceSearchText(
        cleanTextValue(
          (product as any).clientName ||
            (product as any).tallyGivenName ||
            product.name,
          ""
        )
      )
        .replace(
          /\b\d+(?:\.\d+)?\s*(?:ml|milliliters?|millilitres?|l|ltr|ltrs|litre|litres|liter|liters|g|gm|gms|gram|grams|kg|kgs|kilo|kilogram|kilograms)\b/g,
          " "
        )
        .replace(/\b(?:bottle|tin|jar|pouch|pack|packet|piece|pcs?)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function featuredVoiceChoiceLabel(product: Product) {
      const volume = clientFixedVolumePackMl(product);
      if (volume) return formatFeaturedVoiceVolumeLabel(volume);

      const fixedWeight = clientFixedWeightPackGrams(product);
      if (fixedWeight) return formatPackLabel(fixedWeight);

      return "";
    }

    function featuredVoiceSpokenChoiceLabel(label: string) {
      const text = String(label || "").trim();
      const volumeMatch = text.match(/^(\d+(?:\.\d+)?)L$/i);
      if (volumeMatch) {
        return featuredVoiceConversationLanguage === "gu"
          ? `${volumeMatch[1]} લિટર`
          : `${volumeMatch[1]} लीटर`;
      }

      const mlMatch = text.match(/^(\d+(?:\.\d+)?)ml$/i);
      if (mlMatch) {
        return featuredVoiceConversationLanguage === "gu"
          ? `${mlMatch[1]} મિલીલીટર`
          : `${mlMatch[1]} मिलीलीटर`;
      }

      const kgMatch = text.match(/^(\d+(?:\.\d+)?)\s*kg$/i);
      if (kgMatch) {
        return featuredVoiceConversationLanguage === "gu"
          ? `${kgMatch[1]} કિલો`
          : `${kgMatch[1]} किलो`;
      }

      const gramMatch = text.match(/^(\d+(?:\.\d+)?)\s*(?:g|gm|gram)$/i);
      if (gramMatch) {
        return featuredVoiceConversationLanguage === "gu"
          ? `${gramMatch[1]} ગ્રામ`
          : `${gramMatch[1]} ग्राम`;
      }

      return text;
    }

    function featuredVoiceJoinChoices(labels: string[]) {
      const spoken = labels
        .map(featuredVoiceSpokenChoiceLabel)
        .filter(Boolean);
      if (spoken.length <= 1) return spoken[0] || "";
      if (spoken.length === 2) {
        return featuredVoiceConversationLanguage === "gu"
          ? `${spoken[0]} અથવા ${spoken[1]}`
          : `${spoken[0]} या ${spoken[1]}`;
      }
      const last = spoken[spoken.length - 1];
      const head = spoken.slice(0, -1).join(", ");
      return featuredVoiceConversationLanguage === "gu"
        ? `${head} અથવા ${last}`
        : `${head} या ${last}`;
    }

    function resolveFeaturedVoicePendingChoiceFromSpeech(rawTranscript: string) {
      const pending = featuredVoicePendingChoiceRef.current;
      if (!pending.productIds.length) return null;

      const normalized = normalizeFeaturedVoiceLocalSpeech(rawTranscript);
      const intent = parseFeaturedVoicePackIntent(normalized);

      const candidates = pending.productIds
        .map((productId) =>
          featuredVoiceSearchableProducts.find((product) => product.id === productId)
        )
        .filter((product): product is Product => Boolean(product));
      if (!candidates.length) return null;

      if (intent.kind === "volume" && intent.milliliters) {
        const product = candidates.find(
          (item) => clientFixedVolumePackMl(item) === intent.milliliters
        );
        if (product) {
          return {
            product,
            canonical: `${pending.familyName} ${formatFeaturedVoiceVolumeLabel(intent.milliliters)}`.trim(),
          };
        }
      }

      if (intent.kind === "weight" && intent.grams) {
        const product = candidates.find((item) => {
          const fixed = clientFixedWeightPackGrams(item);
          return fixed === intent.grams || getPackOptions(item).includes(intent.grams as number);
        });
        if (product) {
          return {
            product,
            canonical: `${pending.familyName} ${formatPackLabel(intent.grams)}`.trim(),
          };
        }
      }

      // SpeechRecognition sometimes returns "5 L" as "5 एल", "five wala",
      // etc. If we already asked 1L/5L/15L, the numeric choice itself is enough
      // to resolve safely because we constrain it to those pending catalog IDs.
      let numericText = normalized;
      for (const [word, number] of Object.entries(featuredVoiceNumberWords)) {
        numericText = numericText.replace(
          new RegExp(`\\b${word}\\b`, "gi"),
          String(number)
        );
      }
      const numbers = Array.from(numericText.matchAll(/\b(\d+(?:\.\d+)?)\b/g))
        .map((match) => Number(match[1]))
        .filter((value) => Number.isFinite(value) && value > 0);

      if (numbers.length) {
        for (const product of candidates) {
          const label = featuredVoiceChoiceLabel(product);
          const labelNumber = Number(String(label).match(/\d+(?:\.\d+)?/)?.[0] || 0);
          if (!labelNumber || !numbers.some((value) => Math.abs(value - labelNumber) < 0.001)) continue;
          return {
            product,
            canonical: `${pending.familyName} ${label}`.trim(),
          };
        }
      }

      const ordinalMap: Array<[RegExp, number]> = [
        [/(?:first|pehla|पहला)/i, 0],
        [/(?:second|dusra|doosra|दूसरा)/i, 1],
        [/(?:third|teesra|तीसरा)/i, 2],
      ];
      for (const [pattern, index] of ordinalMap) {
        if (!pattern.test(String(rawTranscript || ""))) continue;
        const product = candidates[index];
        if (!product) break;
        return {
          product,
          canonical: `${pending.familyName} ${featuredVoiceChoiceLabel(product)}`.trim(),
        };
      }

      return null;
    }

    function findFeaturedVoiceClarification(
      ranked: FeaturedVoiceRankedProduct[],
      resolvedTranscript: string
    ) {
      const intent = parseFeaturedVoicePackIntent(resolvedTranscript);
      if (intent.explicit || !ranked.length) return null;

      const primary = ranked[0].product;

      // One weighted product can itself expose several pack rates.
      const packOptions = getPackOptions(primary);
      if (packOptions.length > 1 && !isClientSinglePackProduct(primary)) {
        const labels = Array.from(
          new Set(packOptions.slice(0, 8).map((grams) => formatPackLabel(grams)))
        ).filter(Boolean);

        if (labels.length > 1) {
          return {
            productIds: [primary.id],
            labels,
            familyName: cleanTextValue(
              (primary as any).clientName || primary.name,
              "यह प्रोडक्ट"
            ),
            mode: "pack" as const,
          };
        }
      }

      // Separate catalog variants such as Peanutji Oil 1L / 5L / 15L.
      const topScore = ranked[0].score;
      const closeMatches = ranked.filter(
        (entry) => entry.score >= topScore - 140
      );
      if (closeMatches.length < 2) return null;

      const familyKey = featuredVoiceVariantFamilyKey(closeMatches[0].product);
      if (!familyKey) return null;

      const sameFamily = closeMatches.filter(
        (entry) => featuredVoiceVariantFamilyKey(entry.product) === familyKey
      );
      if (sameFamily.length < 2) return null;

      const choices = sameFamily
        .map((entry) => ({
          product: entry.product,
          label: featuredVoiceChoiceLabel(entry.product),
        }))
        .filter((item) => Boolean(item.label));

      const labels = Array.from(new Set(choices.map((item) => item.label)));
      if (labels.length < 2) return null;

      return {
        productIds: choices.map((item) => item.product.id),
        labels,
        familyName:
          familyKey ||
          cleanTextValue((primary as any).clientName || primary.name, "यह प्रोडक्ट"),
        mode: "variant" as const,
      };
    }

    async function askFeaturedVoiceClarification(
      userText: string,
      clarification: {
        productIds: string[];
        labels: string[];
        familyName: string;
        mode: "variant" | "pack";
      }
    ) {
      featuredVoicePendingChoiceRef.current = clarification;
      setFeaturedVoiceMatchIds(clarification.productIds);

      const choices = featuredVoiceJoinChoices(clarification.labels);
      const reply =
        featuredVoiceConversationLanguage === "gu"
          ? `${clarification.familyName} માટે ${choices} વિકલ્પ છે. તમને કયું જોઈએ?`
          : `${clarification.familyName} में ${choices} के विकल्प हैं। आपको कौन सा चाहिए?`;

      setFeaturedVoiceAssistantReply(reply);
      featuredVoiceConversationRef.current = [
        ...featuredVoiceConversationRef.current,
        { role: "user" as const, text: String(userText || "").slice(0, 260) },
        { role: "assistant" as const, text: reply.slice(0, 260) },
      ].slice(-8);

      await speakFeaturedVoiceText(reply);
    }

    function shouldUseFeaturedVoiceGeminiFallback(
      rawTranscript: string,
      ranked: FeaturedVoiceRankedProduct[]
    ) {
      const bestScore = ranked[0]?.score || 0;
      if (!ranked.length) return true;
      if (bestScore < 800) return true;

      const localIntent = parseFeaturedVoicePackIntent(rawTranscript);
      const rawNormalized = normalizeVoiceSearchText(rawTranscript);

      // v56: conversational follow-ups/comparisons/actions need context even when
      // one product token locally scores well. Keep simple direct product+pack
      // requests local, but send pronouns and shopping questions to the intent model.
      if (
        /\b(?:iska|iski|iske|uska|uski|uske|wahi|same|compare|sasta|mehnga|stock|available|availability|goni|card|upi|cart|add|daal|dalo|kitna|kitni|rate|price)\b/.test(
          rawNormalized
        )
      ) {
        return true;
      }

      const rawTokenCount = rawNormalized.split(/\s+/).filter(Boolean).length;
      const localQueryTokenCount = localIntent.productQuery
        .split(/\s+/)
        .filter(Boolean).length;

      // A long sentence that collapsed to a weak/partial product query is exactly
      // where Gemini adds value. Simple "chana dhaiso gram" stays entirely local.
      return rawTokenCount >= 6 && localQueryTokenCount >= 2 && bestScore < 930;
    }

    async function interpretFeaturedVoiceWithGemini(
      rawTranscript: string,
      previousProductName: string
    ): Promise<FeaturedVoiceGeminiInterpretation | null> {
      const text = String(rawTranscript || "").trim().slice(0, 320);
      if (!text) return null;

      const requestSeq = featuredVoiceGeminiRequestSeqRef.current + 1;
      featuredVoiceGeminiRequestSeqRef.current = requestSeq;

      featuredVoiceGeminiAbortRef.current?.abort();
      const controller = new AbortController();
      featuredVoiceGeminiAbortRef.current = controller;

      const timeoutId = window.setTimeout(() => controller.abort(), 6500);

      try {
        if (featuredVoiceMountedRef.current) {
          setFeaturedVoiceAiThinking(true);
        }

        const response = await fetch("/api/voice-assistant/interpret", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            language: featuredVoiceConversationLanguage,
            previousProductName: String(previousProductName || "").slice(0, 120),
          }),
          signal: controller.signal,
        });

        if (
          requestSeq !== featuredVoiceGeminiRequestSeqRef.current ||
          !featuredVoiceMountedRef.current
        ) {
          return null;
        }

        if (!response.ok) {
          return null;
        }

        const payload = await response.json().catch(() => null);
        const interpretation = normalizeFeaturedVoiceGeminiInterpretation(
          payload?.interpretation
        );

        if (!interpretation || interpretation.confidence < 45) {
          return null;
        }

        return interpretation;
      } catch {
        return null;
      } finally {
        window.clearTimeout(timeoutId);
        if (featuredVoiceGeminiAbortRef.current === controller) {
          featuredVoiceGeminiAbortRef.current = null;
        }
        if (
          requestSeq === featuredVoiceGeminiRequestSeqRef.current &&
          featuredVoiceMountedRef.current
        ) {
          setFeaturedVoiceAiThinking(false);
        }
      }
    }

    function resolveFeaturedVoicePackGrams(
      product: Product,
      intent: FeaturedVoicePackIntent
    ): number | null {
      if (intent.kind !== "weight" || !intent.grams) return null;
      const options = getPackOptions(product);
      return options.includes(intent.grams) ? intent.grams : null;
    }

    function scaleFeaturedVoicePricing(
      pricing: ReturnType<typeof getFullscreenSliderPrice>,
      quantityValue: number
    ) {
      const quantity = Math.max(1, Math.round(cleanNumberValue(quantityValue, 1)));
      return {
        ...pricing,
        mrp: pricing.mrp * quantity,
        cashPrice: pricing.cashPrice * quantity,
        upiPrice: pricing.upiPrice * quantity,
        sellingPrice: pricing.sellingPrice * quantity,
      };
    }

    function featuredVoiceRateRows(
      product: Product,
      intent: FeaturedVoicePackIntent
    ) {
      const packOptions = getPackOptions(product);

      if (packOptions.length) {
        const requested =
          intent.kind === "weight" &&
          intent.grams &&
          packOptions.includes(intent.grams)
            ? intent.grams
            : null;
        const ordered = requested
          ? [requested, ...packOptions.filter((grams) => grams !== requested)]
          : packOptions;

        return ordered.slice(0, 8).map((grams, index) => ({
          key: `weight-${grams}`,
          label: formatProductPackLabel(product, grams),
          packGrams: grams,
          quantity: 1,
          requested: Boolean(requested && grams === requested),
          pricing: getFullscreenSliderPrice(product, grams),
          index,
        }));
      }

      const basePricing = getFullscreenSliderPrice(product, null);
      const fixedPack = clientFixedWeightPackGrams(product);

      if (intent.kind === "count" && clientStockUnitKind(product.unit) === "count") {
        const requestedQuantity = Math.max(1, intent.count);
        const unitFamily =
          intent.countUnit ||
          featuredVoiceCountUnitFamily(
            `${shortUnit(product.unit)} ${product.name}`
          ) ||
          "unit";
        const quantities =
          requestedQuantity === 1 ? [1] : [requestedQuantity, 1];

        return quantities.map((quantity, index) => ({
          key: `count-${quantity}`,
          label: featuredVoiceCountLabel(quantity, unitFamily),
          packGrams: null,
          quantity,
          requested: quantity === requestedQuantity,
          pricing: scaleFeaturedVoicePricing(basePricing, quantity),
          index,
        }));
      }

      return [
        {
          key: "single",
          label:
            fixedPack
              ? formatPackLabel(fixedPack)
              : intent.explicit && intent.requestedLabel
                ? intent.requestedLabel
                : basePricing.packLabel || shortUnit(product.unit) || "1 unit",
          packGrams: null,
          quantity: 1,
          requested:
            intent.kind === "weight" &&
            Boolean(fixedPack && intent.grams === fixedPack),
          pricing: basePricing,
          index: 0,
        },
      ];
    }

    const featuredVoicePrimaryPackGrams = featuredVoicePrimaryProduct
      ? resolveFeaturedVoicePackGrams(
          featuredVoicePrimaryProduct,
          featuredVoiceIntent
        )
      : null;

    const featuredVoicePrimaryRateRows = featuredVoicePrimaryProduct
      ? featuredVoiceRateRows(
          featuredVoicePrimaryProduct,
          featuredVoiceIntent
        )
      : [];

    const featuredVoicePrimaryPricing =
      featuredVoicePrimaryRateRows[0]?.pricing ||
      (featuredVoicePrimaryProduct
        ? getFullscreenSliderPrice(
            featuredVoicePrimaryProduct,
            featuredVoicePrimaryPackGrams
          )
        : null);

    function clearFeaturedVoiceRestartTimer() {
      if (featuredVoiceRestartTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(featuredVoiceRestartTimerRef.current);
        featuredVoiceRestartTimerRef.current = null;
      }
    }

    function abortFeaturedVoiceRecognitionOnly() {
      const recognition = featuredVoiceRecognitionRef.current;
      if (!recognition) return;

      try {
        recognition.abort?.();
      } catch {
        // Optional browser API. Never affect Featured Products.
      }
    }

    function scheduleFeaturedVoiceRestart(delayMs = 450) {
      if (typeof window === "undefined") return;
      if (!featuredVoiceShouldListenRef.current) return;
      if (featuredVoiceRecognitionRef.current) return;
      if (
        featuredVoiceSpeechPauseRef.current ||
        featuredVoiceUtteranceRef.current ||
        featuredVoiceAudioRef.current
      ) return;

      clearFeaturedVoiceRestartTimer();
      featuredVoiceRestartTimerRef.current = window.setTimeout(() => {
        featuredVoiceRestartTimerRef.current = null;
        if (!featuredVoiceShouldListenRef.current) return;
        if (featuredVoiceRecognitionRef.current) return;
        if (
        featuredVoiceSpeechPauseRef.current ||
        featuredVoiceUtteranceRef.current ||
        featuredVoiceAudioRef.current
      ) return;
        featuredVoiceAutoStartRef.current?.();
      }, Math.max(120, delayMs));
    }

    function stopFeaturedVoiceSearch(cancelSpeech = false) {
      featuredVoiceShouldListenRef.current = false;
      setFeaturedVoiceContinuousEnabled(false);
      featuredVoiceSpeechPauseRef.current = false;
      clearFeaturedVoiceRestartTimer();

      const recognition = featuredVoiceRecognitionRef.current;
      if (recognition) {
        try {
          recognition.onstart = null;
          recognition.onresult = null;
          recognition.onerror = null;
          recognition.onend = null;
          recognition.abort?.();
        } catch {
          // Browser speech recognition is optional. Never affect the carousel.
        }
      }
      featuredVoiceRecognitionRef.current = null;
      setFeaturedVoiceListening(false);

      if (cancelSpeech) {
        featuredVoiceTtsAbortRef.current?.abort();
        featuredVoiceTtsAbortRef.current = null;
        if (featuredVoiceAudioRef.current) {
          try {
            featuredVoiceAudioRef.current.pause();
            featuredVoiceAudioRef.current.src = "";
          } catch {
            // Ignore optional audio cleanup failures.
          }
          featuredVoiceAudioRef.current = null;
        }
        if (featuredVoiceAudioUrlRef.current) {
          try {
            URL.revokeObjectURL(featuredVoiceAudioUrlRef.current);
          } catch {
            // Ignore optional URL cleanup failures.
          }
          featuredVoiceAudioUrlRef.current = "";
        }
        if (featuredVoiceUtteranceRef.current) {
          try {
            window.speechSynthesis?.cancel?.();
          } catch {
            // Ignore optional TTS cleanup failures.
          }
          featuredVoiceUtteranceRef.current = null;
        }
        setFeaturedVoiceSpeaking(false);
      }
    }

    function stopFeaturedVoiceAudioOnly() {
      featuredVoiceTtsAbortRef.current?.abort();
      featuredVoiceTtsAbortRef.current = null;

      const audio = featuredVoiceAudioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.src = "";
        } catch {
          // Optional audio cleanup must never affect the storefront.
        }
      }
      featuredVoiceAudioRef.current = null;

      if (featuredVoiceAudioUrlRef.current) {
        try {
          URL.revokeObjectURL(featuredVoiceAudioUrlRef.current);
        } catch {
          // Ignore URL cleanup failures.
        }
        featuredVoiceAudioUrlRef.current = "";
      }
    }

    function finishFeaturedVoiceSpeaking(restartDelay = 300) {
      setFeaturedVoiceSpeaking(false);
      featuredVoiceSpeechPauseRef.current = false;
      if (featuredVoiceShouldListenRef.current) {
        scheduleFeaturedVoiceRestart(restartDelay);
      }
    }

    function speakFeaturedVoiceBrowserFallback(clean: string) {
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        typeof SpeechSynthesisUtterance === "undefined"
      ) {
        finishFeaturedVoiceSpeaking(250);
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(clean);
        const languageOption =
          languageOptions.find(
            (option) => option.code === featuredVoiceConversationLanguage
          ) || currentLanguageOption;
        utterance.lang = languageOption.speechLang || "hi-IN";
        utterance.rate = featuredVoiceConversationLanguage === "hi" ? 0.94 : 0.92;
        utterance.pitch = 1;
        utterance.onstart = () => setFeaturedVoiceSpeaking(true);
        utterance.onend = () => {
          if (featuredVoiceUtteranceRef.current === utterance) {
            featuredVoiceUtteranceRef.current = null;
          }
          finishFeaturedVoiceSpeaking(280);
        };
        utterance.onerror = () => {
          if (featuredVoiceUtteranceRef.current === utterance) {
            featuredVoiceUtteranceRef.current = null;
          }
          finishFeaturedVoiceSpeaking(450);
        };

        const voices = window.speechSynthesis.getVoices();
        const langPrefix = (languageOption.speechLang || "hi-IN")
          .toLowerCase()
          .slice(0, 2);
        const matchingVoices = voices.filter((voice) =>
          voice.lang.toLowerCase().startsWith(langPrefix)
        );
        const naturalVoice =
          matchingVoices.find((voice) =>
            /google|microsoft|natural|neural|online/i.test(voice.name)
          ) || matchingVoices[0];
        if (naturalVoice) utterance.voice = naturalVoice;

        featuredVoiceUtteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      } catch {
        featuredVoiceUtteranceRef.current = null;
        finishFeaturedVoiceSpeaking(450);
      }
    }

    async function speakFeaturedVoiceText(text: string) {
      const clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, 700);
      if (!clean) return;
      if (typeof window === "undefined") return;

      // Do not allow the microphone to hear the website's own response.
      featuredVoiceSpeechPauseRef.current = true;
      clearFeaturedVoiceRestartTimer();
      abortFeaturedVoiceRecognitionOnly();
      stopFeaturedVoiceAudioOnly();
      if (featuredVoiceUtteranceRef.current) {
        try {
          window.speechSynthesis?.cancel?.();
        } catch {
          // Ignore optional browser TTS cleanup failures.
        }
        featuredVoiceUtteranceRef.current = null;
      }
      setFeaturedVoiceSpeaking(true);

      const controller = new AbortController();
      featuredVoiceTtsAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 9000);

      try {
        const response = await fetch("/api/voice-assistant/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: clean,
            language: featuredVoiceConversationLanguage,
          }),
          signal: controller.signal,
        });

        if (!response.ok) throw new Error("VOICE_TTS_UNAVAILABLE");
        const blob = await response.blob();
        if (!blob.size) throw new Error("VOICE_TTS_EMPTY");
        if (featuredVoiceTtsAbortRef.current !== controller) return;

        const objectUrl = URL.createObjectURL(blob);
        featuredVoiceAudioUrlRef.current = objectUrl;
        const audio = new Audio(objectUrl);
        featuredVoiceAudioRef.current = audio;
        audio.preload = "auto";
        audio.onended = () => {
          if (featuredVoiceAudioRef.current === audio) {
            featuredVoiceAudioRef.current = null;
          }
          if (featuredVoiceAudioUrlRef.current === objectUrl) {
            try {
              URL.revokeObjectURL(objectUrl);
            } catch {
              // Ignore URL cleanup failures.
            }
            featuredVoiceAudioUrlRef.current = "";
          }
          finishFeaturedVoiceSpeaking(260);
        };
        audio.onerror = () => {
          if (featuredVoiceAudioRef.current === audio) {
            featuredVoiceAudioRef.current = null;
          }
          if (featuredVoiceAudioUrlRef.current === objectUrl) {
            try {
              URL.revokeObjectURL(objectUrl);
            } catch {
              // Ignore URL cleanup failures.
            }
            featuredVoiceAudioUrlRef.current = "";
          }
          speakFeaturedVoiceBrowserFallback(clean);
        };

        try {
          await audio.play();
        } catch {
          stopFeaturedVoiceAudioOnly();
          speakFeaturedVoiceBrowserFallback(clean);
        }
      } catch {
        // If a newer turn or closing the Featured view intentionally cancelled this
        // request, never speak a stale fallback answer. A timeout on the active
        // request may still use browser TTS.
        if (
          controller.signal.aborted &&
          featuredVoiceTtsAbortRef.current !== controller
        ) {
          setFeaturedVoiceSpeaking(false);
          return;
        }
        if (featuredVoiceTtsAbortRef.current === controller) {
          featuredVoiceTtsAbortRef.current = null;
        }
        speakFeaturedVoiceBrowserFallback(clean);
      } finally {
        window.clearTimeout(timeoutId);
        if (featuredVoiceTtsAbortRef.current === controller) {
          featuredVoiceTtsAbortRef.current = null;
        }
      }
    }

    function featuredVoiceSpeakRateRow(
      row: ReturnType<typeof featuredVoiceRateRows>[number]
    ) {
      const label = String(row.label || "").trim() || "item";
      const pricing = row.pricing;

      if (pricing.isDual) {
        const cashPrice = superSafeSpeechPrice(pricing.cashPrice);
        const upiPrice = superSafeSpeechPrice(pricing.upiPrice);

        return selectedLanguage === "hi"
          ? `${label} की कार्ड कीमत ${cashPrice} रुपये और यूपीआई कीमत ${upiPrice} रुपये है।`
          : selectedLanguage === "gu"
            ? `${label} ની કાર્ડ કિંમત ${cashPrice} રૂપિયા અને યુપીઆઈ કિંમત ${upiPrice} રૂપિયા છે.`
            : `${label} card price is ${cashPrice} rupees and UPI price is ${upiPrice} rupees.`;
      }

      const sellingPrice = superSafeSpeechPrice(pricing.sellingPrice);
      return selectedLanguage === "hi"
        ? `${label} की कीमत ${sellingPrice} रुपये है।`
        : selectedLanguage === "gu"
          ? `${label} ની કિંમત ${sellingPrice} રૂપિયા છે.`
          : `${label} price is ${sellingPrice} rupees.`;
    }

    function speakFeaturedVoiceProduct(
      product: Product,
      matchCount = 1,
      resolvedTranscriptOverride = ""
    ) {
      const intent = parseFeaturedVoicePackIntent(
        resolvedTranscriptOverride ||
          featuredVoiceResolvedTranscript ||
          featuredVoiceTranscript
      );
      const rateRows = featuredVoiceRateRows(product, intent);
      const primaryRate =
        rateRows[0] || {
          label: shortUnit(product.unit) || "item",
          pricing: getFullscreenSliderPrice(product, null),
        };
      const productName = cleanTextValue(
        (product as any).clientName || product.name,
        "Product"
      );
      const matchPrefix =
        matchCount > 1
          ? selectedLanguage === "hi"
            ? `मुझे ${matchCount} मिलते-जुलते प्रोडक्ट मिले। सबसे अच्छा मैच ${productName} है।`
            : selectedLanguage === "gu"
              ? `મને ${matchCount} મળતા પ્રોડક્ટ મળ્યા. સૌથી નજીકનું પરિણામ ${productName} છે.`
              : `I found ${matchCount} matching products. The closest match is ${productName}.`
          : `${productName}.`;

      const primaryPriceSentence = featuredVoiceSpeakRateRow(
        primaryRate as ReturnType<typeof featuredVoiceRateRows>[number]
      );

      let otherRatesSentence = "";
      if (intent.explicit && rateRows.length > 1) {
        const otherRows = rateRows.slice(1, 6);
        const otherRateText = otherRows
          .map((row) => {
            if (row.pricing.isDual) {
              return selectedLanguage === "hi"
                ? `${row.label} कार्ड ${superSafeSpeechPrice(row.pricing.cashPrice)} और यूपीआई ${superSafeSpeechPrice(row.pricing.upiPrice)} रुपये`
                : selectedLanguage === "gu"
                  ? `${row.label} કાર્ડ ${superSafeSpeechPrice(row.pricing.cashPrice)} અને યુપીઆઈ ${superSafeSpeechPrice(row.pricing.upiPrice)} રૂપિયા`
                  : `${row.label} card ${superSafeSpeechPrice(row.pricing.cashPrice)} and UPI ${superSafeSpeechPrice(row.pricing.upiPrice)} rupees`;
            }

            return selectedLanguage === "hi"
              ? `${row.label} ${superSafeSpeechPrice(row.pricing.sellingPrice)} रुपये`
              : selectedLanguage === "gu"
                ? `${row.label} ${superSafeSpeechPrice(row.pricing.sellingPrice)} રૂપિયા`
                : `${row.label} ${superSafeSpeechPrice(row.pricing.sellingPrice)} rupees`;
          })
          .join(", ");

        otherRatesSentence =
          selectedLanguage === "hi"
            ? `अन्य रेट: ${otherRateText}।`
            : selectedLanguage === "gu"
              ? `બીજા રેટ: ${otherRateText}.`
              : `Other rates: ${otherRateText}.`;
      }

      speakFeaturedVoiceText(
        `${matchPrefix} ${primaryPriceSentence} ${otherRatesSentence}`
      );
    }

    const getFeaturedCarouselDisplayPricing = (product: Product) => {
      const kind = clientStockUnitKind(product.unit);

      // Only kilogram-unit products are normalized to a 1kg selling price.
      // Packets, pieces, bottles, boxes, etc. keep their normal pack/unit price.
      if (kind !== "kg") {
        return getFullscreenSliderPrice(product, null);
      }

      const grams = 1000;
      const mrp = calculatePackMrp(product, grams);
      const oilDualPrices = getFeaturedOilDualPrices(product, grams);
      if (oilDualPrices || hasDualPaymentPrice(product)) {
        const cardPrice = oilDualPrices
          ? oilDualPrices.cashPrice
          : calculatePaymentPackPrice(product, grams, "Card");
        const upiPrice = oilDualPrices
          ? oilDualPrices.upiPrice
          : calculatePaymentPackPrice(product, grams, "UPI");
        return {
          isDual: true,
          packLabel: "1kg",
          mrp,
          cashPrice: cardPrice,
          upiPrice,
          cashDiscount: mrp > cardPrice ? Math.round((((mrp - cardPrice) / mrp) * 100) * 100) / 100 : 0,
          upiDiscount: mrp > upiPrice ? Math.round((((mrp - upiPrice) / mrp) * 100) * 100) / 100 : 0,
          sellingPrice: 0,
          discount: 0,
        };
      }

      return {
        isDual: false,
        packLabel: "1kg",
        mrp,
        cashPrice: 0,
        upiPrice: 0,
        cashDiscount: 0,
        upiDiscount: 0,
        sellingPrice: calculatePackPrice(product, grams),
        discount: calculateDisplayedDiscount(product, grams),
      };
    };

    const getFeaturedCarouselGoniSummary = (product: Product) => {
      if (getRateDisplayPriority(product) !== "goni" || !hasGoniOption(product)) return null;
      return getGoniRateBreakdown(product);
    };

    function buildFeaturedCarouselSpeechText(product: Product) {
      const speechLanguage = storeControls.featured.language === "customer" ? selectedLanguage : storeControls.featured.language.slice(0,2);
      const pricing = getFeaturedCarouselDisplayPricing(product);
      const productName = cleanTextValue(
        (product as any).clientName || product.name,
        "Product"
      );
      const packLabel = String(pricing.packLabel || "").trim();
      const goni = getFeaturedCarouselGoniSummary(product);

      if (goni) {
        if (speechLanguage === "hi") {
          return `${productName}${packLabel ? ` ${packLabel}` : ""} में गोऩी ${goni.sizeKg} किलोग्राम की कीमत ${superSafeSpeechPrice(goni.totalPrice)} रुपये है, यानी गोऩी प्रति किलोग्राम ${superSafeSpeechPrice(goni.goniPerKg)} रुपये। खुदरा 1 किलोग्राम की कीमत ${superSafeSpeechPrice(goni.retailOneKgPrice)} रुपये है।`;
        }
        if (speechLanguage === "gu") {
          return `${productName}${packLabel ? ` ${packLabel}` : ""} માટે ગોની ${goni.sizeKg} કિલોગ્રામની કિંમત ${superSafeSpeechPrice(goni.totalPrice)} રૂપિયા છે, એટલે ગોની પ્રતિ કિલોગ્રામ ${superSafeSpeechPrice(goni.goniPerKg)} રૂપિયા. છૂટક 1 કિલોગ્રામની કિંમત ${superSafeSpeechPrice(goni.retailOneKgPrice)} રૂપિયા છે.`;
        }
        return `${productName}${packLabel ? ` ${packLabel}` : ""}: Goni rate is ${superSafeSpeechPrice(goni.totalPrice)} rupees for a ${goni.sizeKg} kilogram bag, or ${superSafeSpeechPrice(goni.goniPerKg)} rupees per kilogram. Retail 1 kilogram is ${superSafeSpeechPrice(goni.retailOneKgPrice)} rupees.`;
      }

      const retailText = pricing.isDual
        ? speechLanguage === "hi"
          ? `कार्ड में ${superSafeSpeechPrice(pricing.cashPrice)} रुपये और यूपीआई में ${superSafeSpeechPrice(pricing.upiPrice)} रुपये`
          : speechLanguage === "gu"
            ? `કાર્ડમાં ${superSafeSpeechPrice(pricing.cashPrice)} રૂપિયા અને યુપીઆઈમાં ${superSafeSpeechPrice(pricing.upiPrice)} રૂપિયા`
            : `${superSafeSpeechPrice(pricing.cashPrice)} rupees by card and ${superSafeSpeechPrice(pricing.upiPrice)} rupees by UPI`
        : speechLanguage === "hi"
          ? `${superSafeSpeechPrice(pricing.sellingPrice)} रुपये`
          : speechLanguage === "gu"
            ? `${superSafeSpeechPrice(pricing.sellingPrice)} રૂપિયા`
            : `${superSafeSpeechPrice(pricing.sellingPrice)} rupees`;

      if (speechLanguage === "hi") {
        return `${productName}${packLabel ? ` ${packLabel}` : ""} की कीमत ${retailText} है।`;
      }
      if (speechLanguage === "gu") {
        return `${productName}${packLabel ? ` ${packLabel}` : ""} ની કિંમત ${retailText} છે.`;
      }
      return `${productName}${packLabel ? ` ${packLabel}` : ""} is ${retailText}.`;
    }

    function clearFeaturedCarouselManualResumeTimer() {
      if (featuredCarouselManualResumeTimerRef.current !== null) {
        window.clearTimeout(featuredCarouselManualResumeTimerRef.current);
        featuredCarouselManualResumeTimerRef.current = null;
      }
    }

    function stopFeaturedCarouselAutoSpeech() {
      clearFeaturedCarouselManualResumeTimer();
      featuredCarouselSpeechRunRef.current += 1;
      if (featuredCarouselSpeechTimerRef.current !== null) {
        window.clearTimeout(featuredCarouselSpeechTimerRef.current);
        featuredCarouselSpeechTimerRef.current = null;
      }
      try {
        window.speechSynthesis?.cancel?.();
      } catch {
        // Ignore optional browser TTS cleanup errors.
      }
    }

    function speakFeaturedCarouselPrice(product: Product) {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
        return;
      }

      const text = buildFeaturedCarouselSpeechText(product);
      if (!text) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const languageOption =
          languageOptions.find((option) => option.code === selectedLanguage) ||
          currentLanguageOption;
        utterance.lang = languageOption.speechLang || "en-IN";
        utterance.rate = 0.9;
        utterance.pitch = 1;
        const voices = window.speechSynthesis.getVoices();
        const matchingVoice = voices.find((voice) =>
          voice.lang.toLowerCase().startsWith((languageOption.speechLang || "en-IN").toLowerCase().slice(0, 2))
        );
        if (matchingVoice) utterance.voice = matchingVoice;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Keep the visual carousel usable even if browser TTS is unavailable.
      }
    }

    function startFeaturedCarouselAutoSpeech(startIndex = 0) {
      stopFeaturedCarouselAutoSpeech();
      if (!storePromoSlides.length || typeof window === "undefined") return;
      const runId = featuredCarouselSpeechRunRef.current;
      const settings = storeControls.featured;
      const count = storePromoSlides.length;
      const speakAt = (index: number) => {
        if (featuredCarouselSpeechRunRef.current !== runId) return;
        const product = storePromoSlides[index]?.product;
        if (!product) return;
        setFeaturedCarouselIndex(index);
        const entry = settings.managed ? settings.entries.find(e => e.productId === product.id) : undefined;
        const seconds = entry?.seconds ?? 8;
        const began = Date.now();
        let finished = false;
        const advance = () => {
          if (finished || featuredCarouselSpeechRunRef.current !== runId) return;
          finished = true;
          if (featuredCarouselSpeechTimerRef.current !== null) window.clearTimeout(featuredCarouselSpeechTimerRef.current);
          featuredCarouselSpeechTimerRef.current = window.setTimeout(() => {
            featuredCarouselSpeechTimerRef.current = null;
            if (featuredCarouselSpeechRunRef.current !== runId || (index === count - 1 && !settings.loop)) return;
            speakAt((index + 1) % count);
          }, Math.max(0, seconds * 1000 - (Date.now() - began)));
        };
        const pricing = getFeaturedCarouselDisplayPricing(product);
        const values: Record<string,string> = {name: product.name, price: String(pricing.isDual ? pricing.upiPrice : pricing.sellingPrice), upi: String(pricing.upiPrice), card: String(pricing.cashPrice), goni: String(getFeaturedCarouselGoniSummary(product)?.totalPrice ?? '')};
        const speechText = entry?.speech === 'off' ? '' : entry?.speech === 'name' ? product.name : entry?.speech === 'custom'
          ? entry.text.replace(/\{(name|price|upi|card|goni)\}/g, (_, key) => values[key]) : buildFeaturedCarouselSpeechText(product);
        if (!settings.speechEnabled || !speechText || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { advance(); return; }
        try {
          const utterance = new SpeechSynthesisUtterance(speechText);
          utterance.lang = settings.language === 'customer' ? currentLanguageOption.speechLang : settings.language;
          utterance.rate = settings.rate; utterance.volume = settings.volume; utterance.pitch = 1;
          const voice = window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(utterance.lang.toLowerCase().slice(0,2)));
          if (voice) utterance.voice = voice;
          utterance.onend = advance; utterance.onerror = advance;
          featuredCarouselSpeechTimerRef.current = window.setTimeout(() => { if (featuredCarouselSpeechRunRef.current !== runId) return; window.speechSynthesis.cancel(); advance(); },120000);
          window.speechSynthesis.speak(utterance);
        } catch { advance(); }
      };
      speakAt(((startIndex % count) + count) % count);
    }
    featuredPlaybackRef.current = {start:startFeaturedCarouselAutoSpeech,stop:stopFeaturedCarouselAutoSpeech};

    function moveFeaturedCarousel(direction: -1 | 1) {
      if (storePromoSlides.length < 2) return;
      stopFeaturedCarouselAutoSpeech();
      const nextIndex = (
        storeFeaturedCarouselSafeIndex + direction + storePromoSlides.length
      ) % storePromoSlides.length;
      setFeaturedCarouselIndex(nextIndex);

      const productId = String(storePromoSlides[nextIndex]?.product?.id || "");
      if (productId && typeof window !== "undefined") {
        window.history.replaceState({}, "", `/featured/${encodeURIComponent(productId)}`);
      }

      // Manual navigation pauses the automatic speech/slide sequence briefly.
      // When the customer stops touching it, the existing sequence resumes.
      featuredCarouselManualResumeTimerRef.current = window.setTimeout(() => {
        featuredCarouselManualResumeTimerRef.current = null;
        if (!homeCarouselFullscreen || activeTab !== "store" || featuredYoutubePromoOpen) return;
        startFeaturedCarouselAutoSpeech(nextIndex);
      }, 3500);
    }

    function superSafeSpeechPrice(value: unknown) {
      const numeric = Math.max(0, cleanNumberValue(value, 0));
      return Number.isInteger(numeric)
        ? numeric.toLocaleString("en-IN")
        : numeric.toLocaleString("en-IN", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
          });
    }

    function buildFeaturedVoiceGroundedProduct(
      product: Product,
      resolvedTranscript: string
    ) {
      const intent = parseFeaturedVoicePackIntent(resolvedTranscript);
      const rows = featuredVoiceRateRows(product, intent).slice(0, 8);
      const requestedRow = rows.find((row) => row.requested) || rows[0];
      const goniSizeKg = Math.max(0, cleanNumberValue((product as any).goniSizeKg, 0));
      const goniPrice = Math.max(0, cleanNumberValue((product as any).goniPrice, 0));
      const goniMrp = Math.max(0, cleanNumberValue((product as any).goniMrp, 0));
      const goniDiscountPercent = Math.max(
        0,
        cleanNumberValue((product as any).goniDiscountPercent, 0)
      );

      return {
        name: cleanTextValue((product as any).clientName || product.name, "Product"),
        category: cleanTextValue(product.category, ""),
        requestedLabel: String(requestedRow?.label || intent.requestedLabel || "").trim(),
        goniSizeKg,
        goniPrice,
        goniMrp,
        goniDiscountPercent,
        rates: rows.map((row) => ({
          label: String(row.label || "").trim(),
          requested: Boolean(row.requested || row === requestedRow),
          isDual: Boolean(row.pricing.isDual),
          sellingPrice: Math.max(0, cleanNumberValue(row.pricing.sellingPrice, 0)),
          mrp: Math.max(0, cleanNumberValue(row.pricing.mrp, 0)),
          cashPrice: Math.max(0, cleanNumberValue(row.pricing.cashPrice, 0)),
          upiPrice: Math.max(0, cleanNumberValue(row.pricing.upiPrice, 0)),
          discount: Math.max(0, cleanNumberValue(row.pricing.discount, 0)),
        })),
      };
    }

    async function requestFeaturedVoiceNaturalReply(args: {
      primaryProduct: Product;
      secondaryProduct?: Product | null;
      rawTranscript: string;
      resolvedTranscript: string;
      matchCount: number;
      interpretation?: FeaturedVoiceGeminiInterpretation | null;
      actionResult?: string;
    }) {
      const userText = String(args.rawTranscript || "").trim();
      if (!userText) {
        speakFeaturedVoiceProduct(
          args.primaryProduct,
          args.matchCount,
          args.resolvedTranscript
        );
        return;
      }

      featuredVoiceReplyAbortRef.current?.abort();
      const controller = new AbortController();
      featuredVoiceReplyAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 8000);

      try {
        setFeaturedVoiceAiThinking(true);
        const groundedProducts = [
          buildFeaturedVoiceGroundedProduct(
            args.primaryProduct,
            args.resolvedTranscript
          ),
        ];
        if (
          args.secondaryProduct &&
          args.secondaryProduct.id !== args.primaryProduct.id
        ) {
          groundedProducts.push(
            buildFeaturedVoiceGroundedProduct(
              args.secondaryProduct,
              args.resolvedTranscript
            )
          );
        }

        const response = await fetch("/api/voice-assistant/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userText: userText.slice(0, 420),
            language: featuredVoiceConversationLanguage,
            intent: args.interpretation?.intent || "general",
            paymentMethod: args.interpretation?.paymentMethod || "none",
            actionResult: String(args.actionResult || "").slice(0, 180),
            products: groundedProducts,
            history: featuredVoiceConversationRef.current.slice(-8),
          }),
          signal: controller.signal,
        });

        if (!response.ok) throw new Error("VOICE_REPLY_UNAVAILABLE");
        const payload = await response.json().catch(() => null);
        const reply = String(payload?.reply || "").replace(/\s+/g, " ").trim();
        if (!reply) throw new Error("VOICE_REPLY_EMPTY");
        if (
          featuredVoiceReplyAbortRef.current !== controller ||
          !featuredVoiceMountedRef.current
        ) {
          return;
        }

        setFeaturedVoiceAssistantReply(reply);
        featuredVoiceConversationRef.current = [
          ...featuredVoiceConversationRef.current,
          { role: "user" as const, text: userText.slice(0, 260) },
          { role: "assistant" as const, text: reply.slice(0, 260) },
        ].slice(-8);
        await speakFeaturedVoiceText(reply);
      } catch {
        if (!featuredVoiceMountedRef.current) return;
        if (
          controller.signal.aborted &&
          featuredVoiceReplyAbortRef.current !== controller
        ) {
          return;
        }
        // Preserve deterministic product-price speech if Gemini reply/TTS
        // is unavailable. Website facts remain usable even without AI.
        setFeaturedVoiceAssistantReply("");
        speakFeaturedVoiceProduct(
          args.primaryProduct,
          args.matchCount,
          args.resolvedTranscript
        );
      } finally {
        window.clearTimeout(timeoutId);
        if (featuredVoiceReplyAbortRef.current === controller) {
          featuredVoiceReplyAbortRef.current = null;
        }
        if (featuredVoiceMountedRef.current) {
          setFeaturedVoiceAiThinking(false);
        }
      }
    }

    async function applyFeaturedVoiceTranscripts(rawOptions: string[]) {
      const options = rawOptions
        .map((value) => String(value || "").trim())
        .filter(Boolean)
        .slice(0, 5);

      if (!options.length) {
        setFeaturedVoiceTranscript("");
        setFeaturedVoiceResolvedTranscript("");
        setFeaturedVoiceMatchIds([]);
        setFeaturedVoiceInterpretationSource("");
        setFeaturedVoiceError(
          selectedLanguage === "hi"
            ? "मैं प्रोडक्ट का नाम नहीं सुन पाया। फिर से कोशिश करें।"
            : selectedLanguage === "gu"
              ? "મને પ્રોડક્ટનું નામ સંભળાયું નહીં. ફરી પ્રયાસ કરો."
              : "I couldn't hear a product name. Please try again."
        );
        return;
      }

      const duplicateKey = normalizeVoiceSearchText(options[0]);
      const now = Date.now();
      if (
        featuredVoiceLastHandledRef.current.text === duplicateKey &&
        now - featuredVoiceLastHandledRef.current.at < 1600
      ) {
        return;
      }
      featuredVoiceLastHandledRef.current = { text: duplicateKey, at: now };
      setFeaturedVoiceAssistantReply("");

      let bestTranscript = options[0];
      let directPendingChoice = resolveFeaturedVoicePendingChoiceFromSpeech(bestTranscript);
      let bestRanked = directPendingChoice
        ? [{ product: directPendingChoice.product, score: 2200 }]
        : rankFeaturedVoiceMatchesWithIntent(bestTranscript);
      let bestScore = bestRanked[0]?.score || 0;

      for (let index = 1; index < options.length; index += 1) {
        const pendingChoice = resolveFeaturedVoicePendingChoiceFromSpeech(options[index]);
        const ranked = pendingChoice
          ? [{ product: pendingChoice.product, score: 2200 }]
          : rankFeaturedVoiceMatchesWithIntent(options[index]);
        const score = ranked[0]?.score || 0;
        if (score > bestScore) {
          bestTranscript = options[index];
          directPendingChoice = pendingChoice;
          bestRanked = ranked;
          bestScore = score;
        }
      }

      const localResolvedTranscript =
        directPendingChoice?.canonical ||
        normalizeFeaturedVoiceLocalSpeech(bestTranscript);
      let resolvedTranscript = localResolvedTranscript || bestTranscript;
      let finalRanked = bestRanked;
      let interpretationSource: "local" | "gemini" = "local";
      let geminiInterpretation: FeaturedVoiceGeminiInterpretation | null = null;
      let secondaryProduct: Product | null = null;

      if (!directPendingChoice && shouldUseFeaturedVoiceGeminiFallback(bestTranscript, bestRanked)) {
        // Pause recognition only while a low-confidence request is interpreted.
        // This prevents a second final transcript racing the same state.
        featuredVoiceSpeechPauseRef.current = true;
        abortFeaturedVoiceRecognitionOnly();

        const previousProductName = cleanTextValue(
          (featuredVoicePrimaryProduct as any)?.clientName ||
            featuredVoicePrimaryProduct?.name,
          ""
        );

        const gemini = await interpretFeaturedVoiceWithGemini(
          bestTranscript,
          previousProductName
        );

        if (gemini) {
          geminiInterpretation = gemini;
          const canonical = buildFeaturedVoiceCanonicalTranscript(
            gemini,
            previousProductName
          );
          const geminiRanked = canonical
            ? rankFeaturedVoiceMatchesWithIntent(canonical)
            : [];

          if (geminiRanked.length) {
            resolvedTranscript = canonical;
            finalRanked = geminiRanked;
            interpretationSource = "gemini";
          }

          if (gemini.secondaryProductQuery) {
            const secondaryRanked = rankFeaturedVoiceMatchesWithIntent(
              gemini.secondaryProductQuery
            );
            secondaryProduct =
              secondaryRanked.find(
                (entry) =>
                  !finalRanked[0] || entry.product.id !== finalRanked[0].product.id
              )?.product || null;
          }
        }

        featuredVoiceSpeechPauseRef.current = false;
      } else {
        // Store the deterministic local canonical form so the exact pack/count
        // remains authoritative throughout price display, TTS, and Add to Cart.
        resolvedTranscript = localResolvedTranscript || bestTranscript;
      }

      if (!featuredVoiceMountedRef.current) return;

      setFeaturedVoiceTranscript(bestTranscript);
      setFeaturedVoiceResolvedTranscript(resolvedTranscript);
      setFeaturedVoiceInterpretationSource(interpretationSource);
      setFeaturedVoiceMatchIds(finalRanked.map((entry) => entry.product.id));

      if (!finalRanked.length) {
        const error =
          selectedLanguage === "hi"
            ? `“${bestTranscript}” के लिए कोई प्रोडक्ट नहीं मिला।`
            : selectedLanguage === "gu"
              ? `“${bestTranscript}” માટે કોઈ પ્રોડક્ટ મળ્યો નહીં.`
              : `No matching product found for “${bestTranscript}”.`;
        setFeaturedVoiceError(error);
        speakFeaturedVoiceText(
          selectedLanguage === "hi"
            ? "माफ़ कीजिए, मुझे वह प्रोडक्ट नहीं मिला।"
            : selectedLanguage === "gu"
              ? "માફ કરશો, મને તે પ્રોડક્ટ મળ્યો નહીં."
              : "Sorry, I could not find that product."
        );
        return;
      }

      // v57: if the previous turn asked the customer to choose a pack/variant,
      // a short answer like "5 litre" or "500 gram" must stay inside those choices.
      const currentIntent = parseFeaturedVoicePackIntent(resolvedTranscript);
      const pendingChoice = featuredVoicePendingChoiceRef.current;

      if (
        currentIntent.explicit &&
        pendingChoice.productIds.length > 0
      ) {
        let exactChoiceExists = true;

        if (currentIntent.kind === "volume" && currentIntent.milliliters) {
          exactChoiceExists = pendingChoice.productIds.some((productId) => {
            const product = featuredVoiceSearchableProducts.find(
              (item) => item.id === productId
            );
            return (
              product &&
              clientFixedVolumePackMl(product) === currentIntent.milliliters
            );
          });
        } else if (currentIntent.kind === "weight" && currentIntent.grams) {
          exactChoiceExists = pendingChoice.productIds.some((productId) => {
            const product = featuredVoiceSearchableProducts.find(
              (item) => item.id === productId
            );
            if (!product) return false;
            const fixed = clientFixedWeightPackGrams(product);
            const options = getPackOptions(product);
            return (
              fixed === currentIntent.grams ||
              options.includes(currentIntent.grams)
            );
          });
        }

        if (!exactChoiceExists) {
          const choices = featuredVoiceJoinChoices(pendingChoice.labels);
          const reply =
            featuredVoiceConversationLanguage === "gu"
              ? `એ સાઇઝ ઉપલબ્ધ નથી. ${choices} માંથી કયું જોઈએ?`
              : `वह साइज उपलब्ध नहीं है। ${choices} में से कौन सा चाहिए?`;
          setFeaturedVoiceAssistantReply(reply);
          setFeaturedVoiceMatchIds(pendingChoice.productIds);
          featuredVoiceConversationRef.current = [
            ...featuredVoiceConversationRef.current,
            { role: "user" as const, text: bestTranscript.slice(0, 260) },
            { role: "assistant" as const, text: reply.slice(0, 260) },
          ].slice(-8);
          await speakFeaturedVoiceText(reply);
          return;
        }
      }

      const clarification = findFeaturedVoiceClarification(
        finalRanked,
        resolvedTranscript
      );
      if (clarification) {
        setFeaturedVoiceError("");
        await askFeaturedVoiceClarification(bestTranscript, clarification);
        return;
      }

      // A specific choice has now been resolved; stop constraining future searches.
      if (currentIntent.explicit && pendingChoice.productIds.length > 0) {
        featuredVoicePendingChoiceRef.current = {
          productIds: [],
          labels: [],
          familyName: "",
          mode: "",
        };
      }

      setFeaturedVoiceError("");

      let actionResult = "";
      if (
        geminiInterpretation?.intent === "add_to_cart" &&
        geminiInterpretation.confidence >= 80
      ) {
        const actionProduct = finalRanked[0].product;
        const actionIntent = parseFeaturedVoicePackIntent(resolvedTranscript);
        const actionPackOptions = getPackOptions(actionProduct);
        const requestedWeightUnavailable =
          actionIntent.kind === "weight" &&
          Boolean(actionIntent.grams) &&
          !actionPackOptions.includes(actionIntent.grams as number);

        if (cleanNumberValue(actionProduct.stock, 0) <= 0) {
          actionResult =
            selectedLanguage === "hi"
              ? "आइटम स्टॉक में नहीं था, इसलिए कार्ट में नहीं जोड़ा गया।"
              : selectedLanguage === "gu"
                ? "વસ્તુ સ્ટોકમાં નહોતી, તેથી કાર્ટમાં ઉમેરાઈ નથી."
                : "The item was out of stock, so it was not added to the cart.";
        } else if (requestedWeightUnavailable) {
          actionResult =
            selectedLanguage === "hi"
              ? "मांगा हुआ पैक वेबसाइट पर उपलब्ध नहीं था, इसलिए कोई दूसरा पैक अपने-आप कार्ट में नहीं जोड़ा गया।"
              : selectedLanguage === "gu"
                ? "માગેલું પેક ઉપલબ્ધ નહોતું, તેથી બીજું પેક આપમેળે કાર્ટમાં ઉમેરાયું નથી."
                : "The requested pack was unavailable, so a different pack was not added automatically.";
        } else {
          addFeaturedVoiceProductToCart(actionProduct, resolvedTranscript);
          actionResult =
            selectedLanguage === "hi"
              ? "ग्राहक के कहने पर चुना हुआ आइटम कार्ट में जोड़ दिया गया।"
              : selectedLanguage === "gu"
                ? "ગ્રાહકના કહેવા મુજબ પસંદ કરેલી વસ્તુ કાર્ટમાં ઉમેરાઈ."
                : "The requested item was added to the cart.";
        }
      }

      await requestFeaturedVoiceNaturalReply({
        primaryProduct: finalRanked[0].product,
        secondaryProduct,
        rawTranscript: bestTranscript,
        resolvedTranscript,
        matchCount: finalRanked.length,
        interpretation: geminiInterpretation,
        actionResult,
      });
    }

    function startFeaturedVoiceSearch() {
      if (typeof window === "undefined") return;

      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;

      if (!SpeechRecognitionCtor) {
        featuredVoiceShouldListenRef.current = false;
        setFeaturedVoiceContinuousEnabled(false);
        setFeaturedVoiceListening(false);
        setFeaturedVoiceMatchIds([]);
        setFeaturedVoiceError(
          "Continuous voice search is not supported in this browser. Please use product search."
        );
        return;
      }

      // Do not create duplicate recognition objects.
      if (featuredVoiceRecognitionRef.current) return;
      if (
        featuredVoiceSpeechPauseRef.current ||
        featuredVoiceUtteranceRef.current ||
        featuredVoiceAudioRef.current
      ) {
        scheduleFeaturedVoiceRestart(350);
        return;
      }

      featuredVoiceShouldListenRef.current = true;
      setFeaturedVoiceContinuousEnabled(true);
      setFeaturedVoiceError("");
      clearFeaturedVoiceRestartTimer();

      const recognition = new SpeechRecognitionCtor();
      featuredVoiceRecognitionRef.current = recognition;
      recognition.lang =
        featuredVoiceConversationLanguage === "gu" ? "gu-IN" : "hi-IN";
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.maxAlternatives = 5;

      let fatalRecognitionError = false;

      recognition.onstart = () => {
        if (featuredVoiceRecognitionRef.current !== recognition) return;
        setFeaturedVoiceListening(true);
        setFeaturedVoiceError("");
      };

      recognition.onresult = (event: any) => {
        if (featuredVoiceRecognitionRef.current !== recognition) return;
        if (featuredVoiceSpeechPauseRef.current) return;

        for (
          let resultIndex = event.resultIndex;
          resultIndex < event.results.length;
          resultIndex += 1
        ) {
          const result = event.results[resultIndex];
          if (!result?.isFinal) continue;

          const options: string[] = [];
          for (
            let alternativeIndex = 0;
            alternativeIndex < result.length;
            alternativeIndex += 1
          ) {
            const transcript = String(
              result[alternativeIndex]?.transcript || ""
            ).trim();
            if (transcript) options.push(transcript);
          }

          if (options.length) {
            // Handle each completed spoken request immediately. TTS temporarily
            // pauses recognition and listening resumes automatically afterward.
            applyFeaturedVoiceTranscripts(options.slice(0, 5));
            break;
          }
        }
      };

      recognition.onerror = (event: any) => {
        if (featuredVoiceRecognitionRef.current !== recognition) return;

        const code = String(event?.error || "");

        if (code === "aborted" && featuredVoiceSpeechPauseRef.current) {
          // Expected: recognition is intentionally paused while the site speaks.
          return;
        }

        if (code === "not-allowed" || code === "permission-denied") {
          fatalRecognitionError = true;
          featuredVoiceShouldListenRef.current = false;
          setFeaturedVoiceContinuousEnabled(false);
          setFeaturedVoiceError(
            "Microphone permission was not allowed. Allow microphone access, then press Resume continuous listening once."
          );
        } else if (code === "audio-capture") {
          fatalRecognitionError = true;
          featuredVoiceShouldListenRef.current = false;
          setFeaturedVoiceContinuousEnabled(false);
          setFeaturedVoiceError(
            "No microphone was found. Please check your device microphone."
          );
        } else if (code === "network") {
          setFeaturedVoiceError(
            "Voice recognition temporarily lost the speech service. Reconnecting automatically…"
          );
        } else if (code === "no-speech") {
          // Silence is normal in continuous mode. Do not nag the customer.
          setFeaturedVoiceError("");
        } else if (code !== "aborted") {
          setFeaturedVoiceError(
            "Voice recognition paused unexpectedly. Reconnecting automatically…"
          );
        }

        setFeaturedVoiceListening(false);
      };

      recognition.onend = () => {
        if (featuredVoiceRecognitionRef.current !== recognition) return;
        featuredVoiceRecognitionRef.current = null;
        setFeaturedVoiceListening(false);

        if (fatalRecognitionError) return;
        if (!featuredVoiceShouldListenRef.current) return;
        if (
          featuredVoiceSpeechPauseRef.current ||
          featuredVoiceUtteranceRef.current ||
          featuredVoiceAudioRef.current
        ) return;

        // Browsers often end a continuous session after silence/network changes.
        // Restart automatically so the customer never needs to tap per product.
        scheduleFeaturedVoiceRestart(500);
      };

      try {
        recognition.start();
      } catch {
        if (featuredVoiceRecognitionRef.current === recognition) {
          featuredVoiceRecognitionRef.current = null;
        }
        setFeaturedVoiceListening(false);
        if (featuredVoiceShouldListenRef.current) {
          setFeaturedVoiceError(
            "Voice listening is reconnecting automatically…"
          );
          scheduleFeaturedVoiceRestart(700);
        }
      }
    }

    // v49: parent fullscreen effect calls this ref after the Featured Products
    // view opens. This keeps the actual recognition implementation isolated here.
    featuredVoiceAutoStartRef.current = startFeaturedVoiceSearch;

    function toggleFeaturedVoiceContinuousListening() {
      if (featuredVoiceContinuousEnabled || featuredVoiceShouldListenRef.current) {
        stopFeaturedVoiceSearch(false);
        setFeaturedVoiceError(
          selectedLanguage === "hi"
            ? "लगातार सुनना रोका गया है।"
            : selectedLanguage === "gu"
              ? "સતત સાંભળવાનું રોક્યું છે."
              : "Continuous listening is paused."
        );
        return;
      }

      featuredVoiceShouldListenRef.current = true;
      setFeaturedVoiceContinuousEnabled(true);
      setFeaturedVoiceError("");
      startFeaturedVoiceSearch();
    }

    function clearFeaturedVoiceResult() {
      setFeaturedVoiceTranscript("");
      setFeaturedVoiceResolvedTranscript("");
      setFeaturedVoiceMatchIds([]);
      setFeaturedVoiceError("");
      setFeaturedVoiceAiThinking(false);
      setFeaturedVoiceInterpretationSource("");
      setFeaturedVoiceAssistantReply("");
      featuredVoiceConversationRef.current = [];
      featuredVoicePendingChoiceRef.current = {
        productIds: [],
        labels: [],
        familyName: "",
        mode: "",
      };
      featuredVoiceGeminiRequestSeqRef.current += 1;
      featuredVoiceGeminiAbortRef.current?.abort();
      featuredVoiceGeminiAbortRef.current = null;
      featuredVoiceReplyAbortRef.current?.abort();
      featuredVoiceReplyAbortRef.current = null;
      stopFeaturedVoiceAudioOnly();
      featuredVoiceLastHandledRef.current = { text: "", at: 0 };

      if (featuredVoiceUtteranceRef.current) {
        try {
          window.speechSynthesis?.cancel?.();
        } catch {
          // Ignore optional TTS cleanup failures.
        }
        featuredVoiceUtteranceRef.current = null;
        setFeaturedVoiceSpeaking(false);
      }

      featuredVoiceSpeechPauseRef.current = false;
      if (featuredVoiceShouldListenRef.current) {
        scheduleFeaturedVoiceRestart(200);
      }
    }

    function openFeaturedVoiceProduct(product: Product) {
      stopFeaturedVoiceSearch(true);
      setHomeCarouselFullscreen(false);
      openProductSheet(product, false);
    }

    function addFeaturedVoiceProductToCart(
      product: Product,
      resolvedTranscriptOverride = ""
    ) {
      const intent = parseFeaturedVoicePackIntent(
        resolvedTranscriptOverride ||
          featuredVoiceResolvedTranscript ||
          featuredVoiceTranscript
      );
      const requestedPack = resolveFeaturedVoicePackGrams(product, intent);

      if (
        intent.kind === "count" &&
        clientStockUnitKind(product.unit) === "count" &&
        intent.count > 1
      ) {
        addManyToCart(product, intent.count, null);
        return;
      }

      const options = getPackOptions(product);
      const defaultPack = requestedPack || options[0] || null;
      addToCart(product, defaultPack);
    }

    return (
      <div className="pb-24 space-y-4 admin-clay-shell">
        <style>{`
          .home-product-carousel-v20 {
            overflow: hidden;
            border-radius: 26px;
            width: 100%;
            position: relative;
          }
          .home-product-carousel-v20::after {
            content: "";
            position: absolute;
            inset: 0;
            pointer-events: none;
            border-radius: inherit;
            box-shadow: inset 18px 0 20px -24px rgba(11, 66, 39, .34), inset -18px 0 20px -24px rgba(11, 66, 39, .34);
          }
          .home-product-carousel-track-v20 {
            display: flex;
            width: max-content;
            transform: translate3d(0, 0, 0);
            will-change: transform;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
            transform-style: preserve-3d;
            contain: paint style;
            animation: homeProductCarouselV20 var(--carousel-duration, 32s) linear infinite;
            animation-play-state: running;
          }
          .home-product-carousel-group-v20 {
            display: flex;
            flex: 0 0 auto;
            gap: 12px;
            padding-right: 12px;
            transform: translateZ(0);
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
          }
          .home-product-slide-v20 {
            appearance: none;
            border: 0;
            padding: 0;
            position: relative;
            overflow: hidden;
            min-width: clamp(252px, 80vw, 332px);
            height: 154px;
            border-radius: 25px;
            background: #0e6a3e;
            box-shadow: 0 10px 24px rgba(13, 91, 55, .14);
            cursor: pointer;
            text-align: left;
            transform: translateZ(0);
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
            contain: paint;
          }
          .home-product-slide-v20 img {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            transform: translateZ(0) scale(1.01);
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
          }
          .home-product-slide-overlay-v20 {
            position: absolute;
            inset: 0;
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            align-items: flex-start;
            gap: 4px;
            padding: 16px;
            color: #fff;
            background: linear-gradient(180deg, rgba(7, 31, 20, .03) 18%, rgba(6, 47, 28, .18) 48%, rgba(5, 43, 26, .88) 100%);
          }
          .home-product-slide-kicker-v20 {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 9px;
            border-radius: 999px;
            background: rgba(255,255,255,.92);
            color: #12643d;
            font-size: 10px;
            font-weight: 900;
            letter-spacing: .04em;
            text-transform: uppercase;
          }
          .home-product-slide-v20 strong {
            max-width: 86%;
            font-size: 20px;
            line-height: 1.02;
            color: #fff;
            text-shadow: 0 2px 10px rgba(0,0,0,.18);
          }
          .home-product-slide-v20 small {
            max-width: 88%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: rgba(255,255,255,.9);
            font-size: 11px;
            font-weight: 700;
          }
          .home-product-slide-v20:focus-visible {
            outline: 3px solid #f6d75f;
            outline-offset: -4px;
          }
          @keyframes homeProductCarouselV20 {
            from { transform: translate3d(0, 0, 0); }
            to { transform: translate3d(-50%, 0, 0); }
          }
          @media (prefers-reduced-motion: reduce) {
            .home-product-carousel-track-v20 {
              /* Keep the requested automatic loop, but make it gentler. */
              animation-duration: 60s !important;
            }
          }
          .home-carousel-fullscreen-v22 {
            position: fixed;
            inset: 0;
            z-index: 99998;
            display: flex;
            flex-direction: column;
            width: 100vw;
            height: 100dvh;
            background: linear-gradient(180deg, #f6f8f4 0%, #eef5ef 100%);
            overflow: hidden;
            padding-top: max(12px, env(safe-area-inset-top));
            padding-bottom: max(12px, env(safe-area-inset-bottom));
            box-sizing: border-box;
          }
          .home-carousel-fullscreen-header-v22 {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 8px 16px 12px;
            flex: 0 0 auto;
          }
          .home-carousel-fullscreen-header-v22 div {
            min-width: 0;
          }
          .home-carousel-fullscreen-header-v22 strong {
            display: block;
            color: #10281d;
            font-size: clamp(18px, 4.8vw, 28px);
            line-height: 1.05;
          }
          .home-carousel-fullscreen-header-v22 small {
            display: block;
            margin-top: 4px;
            color: #5f7168;
            font-size: 12px;
            font-weight: 700;
          }
          .home-carousel-fullscreen-close-v22 {
            appearance: none;
            border: 1px solid #dce8e1;
            width: 42px;
            height: 42px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            background: #fff;
            color: #12271d;
            box-shadow: 0 8px 24px rgba(21, 73, 46, .10);
            cursor: pointer;
            flex: 0 0 auto;
          }
          .home-carousel-fullscreen-stage-v22 {
            flex: 1 1 auto;
            min-height: 0;
            display: block;
            overflow-y: auto;
            overflow-x: hidden;
            scroll-snap-type: y mandatory;
            scroll-behavior: smooth;
            padding: 0 0 8px !important;
            overscroll-behavior-y: contain;
          }
          .home-carousel-fullscreen-stage-v22 .home-product-carousel-v20 {
            width: 100%;
            border-radius: 0;
          }
          .home-carousel-fullscreen-stage-v22 .home-product-carousel-v20::after {
            border-radius: 0;
          }
          .home-carousel-fullscreen-stage-v22 .home-product-slide-v20 {
            min-width: min(86vw, 720px);
            width: min(86vw, 720px);
            height: min(72dvh, 720px);
            border-radius: 30px;
            background: #fff;
            box-shadow: 0 18px 48px rgba(13, 91, 55, .18);
          }
          .home-carousel-fullscreen-stage-v22 .home-product-slide-v20 img {
            object-fit: contain;
            background: #fff;
            transform: none;
          }
          .home-carousel-fullscreen-stage-v22 .home-product-slide-overlay-v20 {
            padding: 22px;
            background: linear-gradient(180deg, rgba(7,31,20,0) 46%, rgba(5,43,26,.18) 64%, rgba(5,43,26,.92) 100%);
          }
          .home-carousel-fullscreen-stage-v22 .home-product-slide-v20 strong {
            font-size: clamp(22px, 5vw, 36px);
            max-width: 92%;
          }
          .home-carousel-fullscreen-stage-v22 .home-product-slide-v20 small {
            font-size: clamp(12px, 3vw, 16px);
            max-width: 92%;
          }
          .home-carousel-fullscreen-hint-v22 {
            flex: 0 0 auto;
            padding: 10px 18px 4px;
            text-align: center;
            color: #496258;
            font-size: 12px;
            font-weight: 800;
          }
          @media (max-width: 520px) {
            .home-carousel-fullscreen-stage-v22 .home-product-slide-v20 {
              min-width: 90vw;
              width: 90vw;
              height: min(68dvh, 620px);
              border-radius: 24px;
            }
            .home-carousel-fullscreen-group-v22 {
              gap: 10px !important;
              padding-right: 10px !important;
            }
          }
          .carousel-product-fullscreen-v21 {
            position: fixed !important;
            inset: 0 !important;
            z-index: 99999 !important;
            display: block !important;
            width: 100vw !important;
            height: 100dvh !important;
            padding: 0 !important;
            background: #f7fbf8 !important;
            overflow: hidden !important;
          }
          .carousel-product-fullscreen-v21 .product-sheet {
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            max-width: none !important;
            height: 100dvh !important;
            max-height: 100dvh !important;
            margin: 0 !important;
            border-radius: 0 !important;
            box-sizing: border-box !important;
            overflow-y: auto !important;
            overscroll-behavior: contain;
            padding-top: max(12px, env(safe-area-inset-top)) !important;
            padding-bottom: max(18px, env(safe-area-inset-bottom)) !important;
          }
          .carousel-product-fullscreen-v21 .sheet-handle {
            display: none !important;
          }

          /* v35: four-lane TV friendly fullscreen carousel.
             Four vertical lanes fill the screen. All four lanes move upward
             at the same speed, 20% faster than v35. Cards stay large,
             use a 9:16 ratio, show a full-bleed product-image background, and
             keep text in a compact readable area for TV viewing. */
          /* v48: isolated Featured Products voice finder. It lives above
             the four lane stage and never changes lane tracks, card geometry,
             animation keys, direction, or shared duration. */
          .featured-voice-shell-v48 {
            flex: 0 0 auto;
            margin: 0 18px 8px;
            display: grid;
            gap: 8px;
            min-width: 0;
          }
          .featured-voice-toolbar-v48 {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
            padding: 9px 10px;
            border: 1px solid rgba(22,113,68,.14);
            border-radius: 16px;
            background: rgba(255,255,255,.90);
          }
          .featured-voice-button-v48 {
            min-height: 44px;
            appearance: none;
            border: 0;
            border-radius: 13px;
            padding: 10px 14px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            background: #176f45;
            color: #fff;
            font-weight: 900;
            cursor: pointer;
          }
          .featured-voice-button-v48.listening {
            background: #9b4f10;
          }
          .featured-voice-button-v48:disabled {
            cursor: not-allowed;
            opacity: .62;
          }
          .featured-voice-status-v48 {
            min-width: 0;
            flex: 1 1 220px;
            color: #35564a;
            font-size: 12px;
            font-weight: 800;
            line-height: 1.35;
          }
          .featured-voice-status-v48 strong {
            color: #10281d;
          }
          .featured-voice-status-v48.error {
            color: #9c2f22;
          }
          .featured-voice-assistant-v56 {
            display: flex;
            align-items: flex-start;
            gap: 9px;
            padding: 10px 12px;
            border: 1px solid rgba(22,113,68,.14);
            border-radius: 15px;
            background: #f5fbf7;
            color: #17382b;
            font-size: 13px;
            line-height: 1.45;
            font-weight: 750;
          }
          .featured-voice-assistant-v56 > strong {
            flex: 0 0 auto;
            display: grid;
            place-items: center;
            width: 30px;
            height: 30px;
            border-radius: 50%;
            background: #176f45;
            color: #fff;
            font-size: 11px;
            font-weight: 950;
          }
          .featured-voice-assistant-v56 p {
            margin: 0;
            min-width: 0;
          }
          .featured-voice-clear-v48 {
            width: 40px;
            height: 40px;
            border: 1px solid #dce8e1;
            border-radius: 50%;
            background: #fff;
            color: #244d3a;
            display: grid;
            place-items: center;
            cursor: pointer;
            flex: 0 0 auto;
          }
          .featured-voice-result-v48 {
            display: grid;
            grid-template-columns: minmax(210px, 320px) minmax(0, 1fr);
            gap: 18px;
            align-items: center;
            padding: 14px;
            border: 1px solid rgba(22,113,68,.16);
            border-radius: 22px;
            background: rgba(255,255,255,.97);
            min-width: 0;
          }
          .featured-voice-image-v48 {
            width: min(100%, 320px);
            aspect-ratio: 1 / 1;
            border-radius: 20px;
            overflow: hidden;
            background: #f8fbf9;
            display: grid;
            place-items: center;
            justify-self: center;
            font-size: 64px;
            box-shadow: 0 10px 26px rgba(16, 82, 49, .10);
          }
          .featured-voice-image-v48 img {
            width: 100% !important;
            height: 100% !important;
            object-fit: contain !important;
            background: #fff;
          }
          .featured-voice-copy-v48 {
            min-width: 0;
            display: grid;
            gap: 5px;
          }
          .featured-voice-copy-v48 h3 {
            margin: 0;
            color: #153628;
            font-size: clamp(16px, 2.2vw, 22px);
            line-height: 1.1;
            overflow-wrap: anywhere;
          }
          .featured-voice-price-v48 {
            display: flex;
            align-items: baseline;
            gap: 7px;
            flex-wrap: wrap;
            color: #176f45;
            font-weight: 900;
          }
          .featured-voice-price-v48 strong {
            font-size: clamp(20px, 3vw, 28px);
          }
          .featured-voice-price-v48 del {
            color: #778b82;
            font-size: 12px;
            font-weight: 700;
          }
          .featured-voice-stock-v48 {
            color: #47665a;
            font-size: 12px;
            font-weight: 800;
          }
          .featured-voice-rate-list-v50 {
            display: flex;
            gap: 7px;
            flex-wrap: wrap;
            align-items: stretch;
            margin-top: 2px;
          }
          .featured-voice-rate-chip-v50 {
            min-width: 94px;
            display: grid;
            gap: 2px;
            padding: 7px 9px;
            border: 1px solid #d8e7df;
            border-radius: 11px;
            background: #f8fbf9;
            color: #244d3a;
          }
          .featured-voice-rate-chip-v50.requested {
            border-color: #176f45;
            background: #eaf7ef;
            box-shadow: inset 0 0 0 1px rgba(23,111,69,.12);
          }
          .featured-voice-rate-chip-v50 span {
            font-size: 10px;
            font-weight: 900;
            color: #647d71;
          }
          .featured-voice-rate-chip-v50 strong {
            font-size: 14px;
            line-height: 1.15;
            color: #176f45;
          }
          .featured-voice-rate-chip-v50 small {
            font-size: 9px;
            font-weight: 900;
            color: #176f45;
          }
          .featured-voice-actions-v48 {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
          }
          .featured-voice-actions-v48 button {
            min-height: 40px;
            border-radius: 11px;
            padding: 8px 11px;
            border: 1px solid #cfe0d6;
            background: #fff;
            color: #174a31;
            font-weight: 900;
            cursor: pointer;
          }
          .featured-voice-actions-v48 button.primary {
            border-color: #176f45;
            background: #176f45;
            color: #fff;
          }
          .featured-voice-actions-v48 button:disabled {
            cursor: not-allowed;
            opacity: .5;
          }
          .featured-voice-alternatives-v48 {
            grid-column: 1 / -1;
            display: flex;
            gap: 7px;
            flex-wrap: wrap;
            padding-top: 2px;
          }
          .featured-voice-alternatives-v48 button {
            min-height: 38px;
            max-width: 100%;
            border: 1px solid #d6e5dc;
            border-radius: 999px;
            padding: 7px 10px;
            background: #f7fbf8;
            color: #244d3a;
            font-size: 11px;
            font-weight: 900;
            cursor: pointer;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          @media (max-width: 560px) {
            .featured-voice-shell-v48 {
              margin: 0 8px 6px;
              gap: 6px;
            }
            .featured-voice-toolbar-v48 {
              padding: 7px;
              border-radius: 13px;
            }
            .featured-voice-result-v48 {
              grid-template-columns: minmax(0, 1fr);
              gap: 10px;
              padding: 10px;
              border-radius: 16px;
              align-items: start;
            }
            .featured-voice-image-v48 {
              width: min(72vw, 260px);
              max-width: 100%;
              border-radius: 18px;
            }
            .featured-voice-copy-v48 h3 {
              font-size: 17px;
              text-align: center;
            }
            .featured-voice-price-v48 {
              justify-content: center;
            }
            .featured-voice-price-v48 strong { font-size: 22px; }
            .featured-voice-stock-v48 {
              text-align: center;
            }
            .featured-voice-rate-list-v50 {
              justify-content: center;
            }
            .featured-voice-actions-v48 {
              justify-content: center;
            }
            .featured-voice-actions-v48 button {
              min-height: 40px;
              padding: 8px 10px;
              font-size: 11px;
            }
            .featured-voice-alternatives-v48 {
              justify-content: center;
            }
          }

          .home-carousel-fullscreen-stage-v22 {
            flex: 1 1 auto;
            min-height: 0;
            display: grid !important;
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            grid-template-rows: minmax(0, 1fr) !important;
            gap: 18px !important;
            align-items: stretch !important;
            overflow: hidden !important;
            padding: 4px 18px 8px !important;
            box-sizing: border-box;
          }
          .home-carousel-fullscreen-row-v23 {
            min-width: 0;
            min-height: 0;
            height: 100%;
            display: flex;
            align-items: stretch !important;
            overflow: hidden;
            position: relative;
            contain: paint;
            isolation: isolate;
            transform: translateZ(0);
            padding: 0;
            box-sizing: border-box;
            border-radius: 28px;
            background: rgba(255,255,255,.42);
          }
          .home-carousel-fullscreen-row-v23 .home-product-carousel-v20 {
            width: 100%;
            height: 100%;
            border-radius: 28px;
            overflow: hidden;
            contain: paint;
            transform: translateZ(0);
            padding: 0;
            box-sizing: border-box;
          }
          .home-carousel-fullscreen-row-v23 .home-product-carousel-v20::after {
            border-radius: 28px;
            box-shadow: inset 0 18px 22px -26px rgba(11,66,39,.32), inset 0 -18px 22px -26px rgba(11,66,39,.32);
          }
          .home-carousel-fullscreen-row-v23 .home-product-carousel-track-v20 {
            display: flex !important;
            flex-direction: column !important;
            align-items: stretch !important;
            width: 100% !important;
            height: max-content !important;
            animation-name: homeProductCarouselVerticalV35 !important;
            animation-timing-function: linear !important;
            animation-iteration-count: infinite !important;
            animation-fill-mode: both;
            animation-direction: normal !important;
            animation-delay: 0s !important;
            animation-play-state: running !important;
            transform: translate3d(0, 0, 0);
            will-change: transform;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
            transform-style: preserve-3d;
          }
          @keyframes homeProductCarouselVerticalV35 {
            0% { transform: translate3d(0, 0, 0); }
            100% { transform: translate3d(0, -50%, 0); }
          }
          .home-carousel-fullscreen-row-v23.row-two-v23 {
            background: rgba(240,248,242,.66);
          }
          .fullscreen-track-reverse-v30 {
            animation-direction: normal !important;
          }
          .home-carousel-fullscreen-row-v23 .home-product-carousel-group-v20 {
            display: flex !important;
            flex-direction: column !important;
            align-items: stretch !important;
            flex: 0 0 auto;
            width: 100% !important;
            gap: 18px !important;
            padding-right: 0 !important;
            padding-bottom: 18px !important;
            box-sizing: border-box;
          }
          .fullscreen-photo-slide-v29 {
            appearance: none;
            border: 1px solid rgba(19,102,61,.09);
            padding: 0;
            margin: 0;
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            align-items: stretch;
            flex: 0 0 auto;
            width: 100% !important;
            min-width: 0 !important;
            aspect-ratio: 9 / 16;
            min-height: 0;
            overflow: hidden;
            border-radius: 30px;
            background: #ffffff;
            cursor: pointer;
            text-align: left;
            box-shadow: 0 12px 32px rgba(13,91,55,.11);
            transform: translateZ(0);
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
            contain: paint;
          }
          .fullscreen-photo-badge-v31 {
            position: absolute;
            top: 14px;
            left: 14px;
            z-index: 3;
            display: inline-flex;
            align-items: center;
            max-width: calc(100% - 28px);
            padding: 6px 11px;
            border-radius: 999px;
            background: rgba(239,249,243,.98);
            color: #167144;
            font-size: 11px;
            line-height: 1;
            font-weight: 900;
            letter-spacing: .22px;
            text-transform: uppercase;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .fullscreen-photo-media-v31 {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            flex: 1 1 auto;
            min-height: 0;
            padding: 0;
            box-sizing: border-box;
            background-color: #f8fbf9;
            background-size: cover;
            background-position: center center;
            background-repeat: no-repeat;
            overflow: hidden;
          }
          .fullscreen-photo-media-v31::before {
            content: "";
            position: absolute;
            inset: 0;
            background: linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.12) 100%);
            z-index: 0;
          }
          .fullscreen-photo-image-v29 {
            position: relative !important;
            z-index: 1;
            inset: auto !important;
            display: block !important;
            width: 100% !important;
            height: 100% !important;
            max-width: 100% !important;
            max-height: 100% !important;
            object-fit: contain !important;
            object-position: center center !important;
            background: transparent !important;
            transform: scale(1.16) translateZ(0) !important;
            transform-origin: center center !important;
            backface-visibility: hidden !important;
            -webkit-backface-visibility: hidden !important;
          }
          .fullscreen-photo-overlay-v29 {
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            align-items: flex-start;
            gap: 6px;
            flex: 0 0 auto;
            min-height: 0;
            padding: 12px 16px 14px;
            box-sizing: border-box;
            color: #17382b;
            text-align: left;
            pointer-events: none;
            background: #ffffff;
            min-width: 0;
          }
          .fullscreen-photo-tap-v29 { display: none; }
          .fullscreen-photo-title-v29 {
            display: -webkit-box;
            width: 100%;
            max-width: 100%;
            color: #10251d;
            font-size: clamp(20px, 1.45vw, 28px);
            line-height: 1.08;
            font-weight: 950;
            min-height: 2.16em;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: normal;
          }
          .fullscreen-photo-pack-v29 {
            display: block;
            width: 100%;
            min-height: 1.1em;
            color: #607268;
            font-size: 13px;
            font-weight: 800;
          }
          .fullscreen-photo-single-price-v29 {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            margin-top: 0;
          }
          .fullscreen-photo-single-price-v29 > strong {
            color: #0f3d28;
            font-size: clamp(28px, 1.9vw, 36px);
            line-height: 1;
            font-weight: 950;
          }
          .fullscreen-photo-single-price-v29 del {
            color: #85938d;
            font-size: 13px;
            font-weight: 700;
          }
          .fullscreen-photo-discount-v29 {
            display: inline-flex;
            padding: 4px 8px;
            border-radius: 999px;
            background: #dcf8e8;
            color: #16814d;
            font-size: 10px;
            font-weight: 950;
          }
          .fullscreen-photo-dual-price-v29 {
            display: grid;
            grid-template-columns: 1fr;
            gap: 6px;
            width: 100%;
            margin-top: 0;
          }
          .fullscreen-photo-payment-v29 {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            width: 100%;
            box-sizing: border-box;
            padding: 7px 10px;
            border: 1px solid rgba(18,82,54,.10);
            border-radius: 12px;
            background: #f4faf6;
            color: #365446;
            font-size: 12px;
            font-weight: 800;
          }
          .fullscreen-photo-payment-v29 strong {
            color: #0d673c;
            font-size: 17px;
            font-weight: 950;
          }
          .fullscreen-photo-cta-v31 {
            display: inline-flex;
            align-items: center;
            margin-top: auto;
            color: #1b7b4b;
            font-size: 11px;
            font-weight: 900;
          }
          @media (max-width: 1300px) {
            .home-carousel-fullscreen-stage-v22 {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
              gap: 14px !important;
            }
            .fullscreen-photo-slide-v29 {
              aspect-ratio: 9 / 14.5;
            }
          }
          @media (max-width: 900px) {
            .home-carousel-fullscreen-stage-v22 {
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
              gap: 10px !important;
              padding: 4px 10px 8px !important;
            }
            .home-carousel-fullscreen-row-v23 .home-product-carousel-group-v20 {
              gap: 10px !important;
              padding-bottom: 10px !important;
            }
            .fullscreen-photo-slide-v29 {
              aspect-ratio: 9 / 14;
              border-radius: 22px;
            }
            .fullscreen-photo-overlay-v29 { padding: 10px 12px 12px; }
            .fullscreen-photo-title-v29 { font-size: 17px; }
            .fullscreen-photo-single-price-v29 > strong { font-size: 24px; }
            .fullscreen-photo-payment-v29 { padding: 6px 8px; font-size: 11px; }
            .fullscreen-photo-payment-v29 strong { font-size: 14px; }
          }
          @media (max-width: 560px) {
            .home-carousel-fullscreen-v22 {
              padding-top: max(8px, env(safe-area-inset-top));
              padding-bottom: max(8px, env(safe-area-inset-bottom));
            }
            .home-carousel-fullscreen-header-v22 {
              padding: 7px 10px 8px;
            }
            .home-carousel-fullscreen-header-v22 strong { font-size: 16px; }
            .home-carousel-fullscreen-header-v22 small { font-size: 9px; }
            .home-carousel-fullscreen-stage-v22 {
              grid-template-columns: 1fr !important;
              gap: 8px !important;
              padding: 2px 8px 6px !important;
            }
            .fullscreen-photo-slide-v29 {
              aspect-ratio: 9 / 12.6;
            }
            .fullscreen-photo-image-v29 {
              transform: scale(1.08) translateZ(0) !important;
            }
            .fullscreen-photo-overlay-v29 { padding: 9px 10px 10px; gap: 4px; }
            .fullscreen-photo-title-v29 { font-size: 15px; min-height: 2.2em; }
            .fullscreen-photo-pack-v29 { font-size: 10px; }
            .fullscreen-photo-single-price-v29 > strong { font-size: 20px; }
            .fullscreen-photo-single-price-v29 del { font-size: 10px; }
            .fullscreen-photo-discount-v29 { font-size: 9px; padding: 3px 6px; }
            .fullscreen-photo-payment-v29 { padding: 5px 6px; font-size: 9px; }
            .fullscreen-photo-payment-v29 strong { font-size: 11px; }
            .fullscreen-photo-cta-v31 { font-size: 9px; }
          }


          /* v54: performance-tuned center-focus Featured Products carousel.
             Only five nearby cards render at once, heavy blur/filter animation is
             removed, and images are preloaded before they reach the center. Voice
             finder/conversation UI above this stage is deliberately untouched. */
          .featured-focus-stage-v53 {
            position: relative;
            flex: 1 1 auto;
            min-height: 390px;
            height: clamp(390px, 58dvh, 660px);
            overflow: hidden;
            isolation: isolate;
            padding: 18px 0 22px;
            box-sizing: border-box;
            background:
              radial-gradient(circle at 50% 42%, rgba(255,255,255,.96) 0 20%, rgba(239,245,240,.76) 48%, rgba(223,232,226,.68) 100%);
          }
          .featured-focus-stage-v53::before,
          .featured-focus-stage-v53::after {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            width: min(12vw, 150px);
            z-index: 8;
            pointer-events: none;
          }
          .featured-focus-stage-v53::before {
            left: 0;
            background: linear-gradient(90deg, rgba(235,241,237,.96), rgba(235,241,237,0));
          }
          .featured-focus-stage-v53::after {
            right: 0;
            background: linear-gradient(270deg, rgba(235,241,237,.96), rgba(235,241,237,0));
          }
          .featured-focus-card-v53 {
            appearance: none;
            border: 1px solid rgba(24,54,41,.10);
            position: absolute;
            left: 50%;
            top: 50%;
            width: clamp(270px, 28vw, 430px);
            height: min(52dvh, 590px);
            min-height: 350px;
            max-height: 590px;
            padding: 0;
            margin: 0;
            display: grid;
            grid-template-rows: minmax(0, 1fr) auto;
            overflow: hidden;
            border-radius: 28px;
            background: #fff;
            color: #111814;
            cursor: pointer;
            text-align: left;
            box-shadow: 0 18px 46px rgba(15,37,27,.16);
            transform-origin: center center;
            transition:
              transform 520ms cubic-bezier(.22,.78,.24,1),
              opacity 420ms ease;
            will-change: transform, opacity;
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
            contain: layout paint style;
          }
          .featured-focus-card-v53.is-center {
            z-index: 6;
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.10);
            box-shadow: 0 26px 70px rgba(12,34,24,.25);
          }
          .featured-focus-card-v53.is-left,
          .featured-focus-card-v53.is-right,
          .featured-focus-card-v53.is-far-left,
          .featured-focus-card-v53.is-far-right {
            z-index: 1;
            opacity: 0;
            pointer-events: none;
          }
          .featured-focus-card-v53.is-left {
            transform: translate(calc(-50% - min(34vw, 470px)), -50%) scale(.82) perspective(1000px) rotateY(5deg);
          }
          .featured-focus-card-v53.is-right {
            transform: translate(calc(-50% + min(34vw, 470px)), -50%) scale(.82) perspective(1000px) rotateY(-5deg);
          }
          .featured-focus-card-v53.is-far-left {
            transform: translate(calc(-50% - min(59vw, 820px)), -50%) scale(.68);
          }
          .featured-focus-card-v53.is-far-right {
            transform: translate(calc(-50% + min(59vw, 820px)), -50%) scale(.68);
          }
          .featured-focus-card-v53.is-hidden {
            z-index: 1;
            opacity: 0;
            pointer-events: none;
            transform: translate(-50%, -50%) scale(.60);
          }
          .featured-focus-media-v53 {
            position: relative;
            min-height: 0;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 10px 10px 0;
            background: #eef1ef;
            contain: paint;
          }
          .featured-focus-media-v53::before {
            content: "";
            position: absolute;
            inset: -22px;
            background-image: var(--featured-focus-bg);
            background-size: cover;
            background-position: center;
            background-repeat: no-repeat;
            filter: grayscale(1);
            opacity: .30;
            transform: scale(1.035);
          }
          .featured-focus-media-v53::after {
            content: "";
            position: absolute;
            inset: 0;
            background: radial-gradient(circle at 50% 46%, rgba(255,255,255,.42), rgba(255,255,255,.07) 58%, rgba(0,0,0,.08));
            pointer-events: none;
          }
          .featured-focus-image-v53 {
            position: relative;
            z-index: 2;
            display: block;
            width: 96%;
            height: 96%;
            object-fit: contain;
            object-position: center;
            background: transparent;
            transform: scale(1.08) translateZ(0);
            transition: transform 480ms cubic-bezier(.22,.78,.24,1), opacity 240ms ease;
            filter: grayscale(1);
          }
          .featured-focus-card-v53.is-center .featured-focus-image-v53 {
            filter: none;
            transform: scale(1.18) translateZ(0);
          }
          .featured-focus-card-v53:not(.is-center) .featured-focus-image-v53 {
            filter: grayscale(1);
            opacity: 0;
          }
          .featured-focus-card-v53:not(.is-center) .featured-focus-copy-v53 {
            opacity: 0;
          }
          .featured-focus-copy-v53 {
            transition: opacity 360ms ease;
          }
          .featured-focus-card-v53.is-center .featured-focus-copy-v53 {
            opacity: 1;
          }
          .featured-focus-card-v53:not(.is-center) .featured-focus-media-v53::before,
          .featured-focus-card-v53:not(.is-center) .featured-focus-media-v53::after {
            opacity: 0 !important;
          }
          .featured-focus-card-v53:not(.is-center) .featured-focus-media-v53 {
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
            transition: opacity 240ms ease, visibility 0s linear 240ms;
          }
          .featured-focus-card-v53.is-center .featured-focus-media-v53 {
            opacity: 1;
            visibility: visible;
            transition: opacity 240ms ease, visibility 0s linear 0s;
          }
          .featured-focus-card-v53:not(.is-center) .featured-focus-image-v53 {
            filter: grayscale(1);
            opacity: 0;
          }
          .featured-focus-card-v53.is-center .featured-focus-image-v53 {
            filter: none;
            opacity: 1;
          }
          .featured-focus-copy-v53 {
            position: relative;
            z-index: 3;
            display: grid;
            gap: 5px;
            padding: 13px 17px 16px;
            background: rgba(255,255,255,.98);
            border-top: 1px solid rgba(22,50,38,.08);
          }
          .featured-focus-name-v53 {
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 2;
            overflow: hidden;
            color: #101612;
            font-size: clamp(17px, 1.5vw, 25px);
            line-height: 1.08;
            font-weight: 950;
            letter-spacing: -.25px;
          }
          .featured-focus-pack-v53 {
            min-height: 1em;
            color: #69736e;
            font-size: 11px;
            line-height: 1.1;
            font-weight: 800;
          }
          .featured-focus-price-v53 {
            display: flex;
            align-items: baseline;
            gap: 8px;
            flex-wrap: wrap;
            color: #0d1712;
          }
          .featured-focus-price-v53 > strong {
            color: #0b2a1b;
            font-size: clamp(25px, 2vw, 36px);
            line-height: 1;
            font-weight: 1000;
          }
          .featured-focus-price-v53 del {
            color: #89928d;
            font-size: 12px;
            font-weight: 800;
          }
          .featured-focus-price-v53 small {
            color: #197d4b;
            font-size: 10px;
            font-weight: 950;
          }
          .featured-focus-dual-v53 {
            display: flex;
            align-items: center;
            gap: 9px;
            flex-wrap: wrap;
          }
          .featured-focus-dual-v53 span {
            display: inline-flex;
            align-items: baseline;
            gap: 4px;
            color: #637068;
            font-size: 10px;
            font-weight: 900;
          }
          .featured-focus-dual-v53 strong {
            color: #0b2a1b;
            font-size: clamp(20px, 1.6vw, 30px);
            line-height: 1;
            font-weight: 1000;
          }
          .featured-youtube-promo-overlay {
            position: fixed;
            inset: 0;
            z-index: 1300;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(0, 0, 0, 0.88);
            backdrop-filter: blur(8px);
          }
          .featured-youtube-promo-card {
            width: min(1100px, 96vw);
            max-height: 94vh;
            overflow: hidden;
            border-radius: 22px;
            background: #101010;
            box-shadow: 0 24px 80px rgba(0, 0, 0, 0.55);
            border: 1px solid rgba(255, 255, 255, 0.14);
          }
          .featured-youtube-promo-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 14px 16px;
            color: #fff;
          }
          .featured-youtube-promo-header > div {
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .featured-youtube-promo-header strong {
            font-size: 18px;
          }
          .featured-youtube-promo-header small {
            font-size: 12px;
            opacity: 0.72;
          }
          .featured-youtube-promo-link {
            color: #fff;
            font-size: 12px;
            text-decoration: none;
            padding: 7px 10px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.1);
          }
          .featured-youtube-promo-frame {
            width: 100%;
            aspect-ratio: 16 / 9;
            background: #000;
          }
          .featured-youtube-promo-player,
          .featured-youtube-promo-player iframe {
            width: 100%;
            height: 100%;
            display: block;
          }
          .featured-youtube-promo-footer {
            padding: 10px 16px 14px;
            color: rgba(255, 255, 255, 0.72);
            font-size: 11px;
            text-align: center;
          }

          .featured-focus-goni-v83 {
            display: flex;
            align-items: baseline;
            gap: 8px;
            flex-wrap: wrap;
            color: #4f5f57;
            font-size: 11px;
            font-weight: 850;
          }
          .featured-focus-goni-v83 strong {
            color: #0b2a1b;
            font-size: 15px;
            font-weight: 1000;
          }
          .featured-focus-goni-v83 > span:last-child {
            color: #166b43;
            font-weight: 950;
          }
          .featured-focus-goni-v83 {
            display: flex;
            align-items: stretch;
            gap: 8px;
            flex-wrap: nowrap;
            color: #123c29;
            font-size: 11px;
            font-weight: 850;
            width: 100%;
            margin-top: 4px;
          }

          /* RJ-style Featured Product card treatment.
             Visual-only: existing pricing, carousel, and product-selection logic remains unchanged. */
          .featured-focus-card-v53 {
            background: #fffdf7 !important;
            border: 2px solid rgba(18, 93, 57, 0.16) !important;
            border-radius: 24px !important;
            overflow: hidden !important;
            grid-template-rows: minmax(0, 1fr) auto !important;
            box-shadow: 0 18px 42px rgba(18, 70, 46, 0.14) !important;
          }

          .featured-focus-card-v53.is-center {
            box-shadow: 0 24px 58px rgba(18, 70, 46, 0.20) !important;
          }

          .featured-focus-media-v53 {
            background:
              radial-gradient(circle at 18% 20%, rgba(242, 214, 134, 0.18), transparent 28%),
              linear-gradient(180deg, #f8f5e9 0%, #edf5eb 100%) !important;
            padding: 10px !important;
            border-bottom: 1px solid rgba(18, 93, 57, 0.12);
          }

          .featured-focus-media-v53::before {
            background: radial-gradient(circle at 80% 15%, rgba(205, 168, 70, 0.12), transparent 22%),
                        radial-gradient(circle at 10% 90%, rgba(28, 113, 72, 0.10), transparent 22%);
            inset: 0 !important;
            opacity: 1 !important;
          }

          .featured-focus-image-v53 {
            width: 100% !important;
            height: 100% !important;
            object-fit: contain !important;
            padding: 3px !important;
            box-sizing: border-box;
          }

          .featured-focus-copy-v53 {
            background: #ffffff !important;
            padding: 13px 16px 16px !important;
            gap: 7px !important;
            min-height: 132px !important;
            align-items: stretch !important;
          }

          .featured-focus-name-v53 {
            color: #0b3d27 !important;
            font-size: clamp(20px, 1.55vw, 29px) !important;
            line-height: 1.08 !important;
            font-weight: 1000 !important;
            letter-spacing: -0.02em;
          }

          .featured-focus-pack-v53 {
            display: inline-flex !important;
            align-items: center;
            width: fit-content;
            max-width: 100%;
            padding: 3px 9px !important;
            border-radius: 999px !important;
            background: #edf7ea !important;
            color: #295b40 !important;
            border: 1px solid rgba(58, 118, 79, 0.10);
            font-size: 11px !important;
            font-weight: 900 !important;
          }

          .featured-focus-price-v53 {
            display: flex !important;
            align-items: baseline;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 2px;
          }

          .featured-focus-price-v53 > strong {
            color: #063d26 !important;
            font-size: clamp(30px, 2.6vw, 46px) !important;
            line-height: 0.96 !important;
            font-weight: 1000 !important;
            letter-spacing: -0.035em;
          }

          .featured-focus-price-v53 > small {
            color: #24533b !important;
            font-size: 11px !important;
            font-weight: 900 !important;
          }

          .featured-focus-price-v53 del {
            color: #6e776f !important;
            font-size: 11px !important;
            font-weight: 750 !important;
          }

          .featured-focus-dual-v53 {
            display: grid !important;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 7px !important;
            width: 100%;
            margin-top: 2px;
          }

          .featured-focus-dual-v53 > span {
            display: flex !important;
            flex-direction: column;
            gap: 2px;
            padding: 7px 9px !important;
            border-radius: 12px !important;
            background: #f4f8f0 !important;
            border: 1px solid rgba(39, 102, 68, 0.12) !important;
            color: #395543 !important;
            font-size: 9px !important;
            font-weight: 900 !important;
            text-align: left;
          }

          .featured-focus-dual-v53 > span strong {
            color: #063d26 !important;
            font-size: clamp(18px, 1.55vw, 28px) !important;
            line-height: 1 !important;
            font-weight: 1000 !important;
          }

          .featured-focus-goni-v83 {
            border-top: 1px solid rgba(18, 93, 57, 0.12);
            padding-top: 7px;
          }

          .featured-focus-goni-v83 > span {
            flex: 1 1 0;
            min-width: 0;
            padding: 7px 8px !important;
            border-radius: 12px !important;
            background: linear-gradient(180deg, #eff8e9 0%, #e4f2df 100%) !important;
            border: 1px solid rgba(72, 130, 79, 0.14) !important;
            color: #2d5c40 !important;
            line-height: 1.15 !important;
          }

          .featured-focus-goni-v83 > span:last-child {
            background: linear-gradient(180deg, #fbf7ea 0%, #f6efd9 100%) !important;
            color: #315340 !important;
          }

          .featured-focus-goni-v83 strong {
            display: block;
            color: #063d26 !important;
            font-size: clamp(17px, 1.45vw, 25px) !important;
            line-height: 1 !important;
            font-weight: 1000 !important;
            margin-top: 2px;
          }

          .featured-focus-goni-v83 > span:last-child {
            font-weight: 950 !important;
          }

          .featured-focus-goni-v83 > span:last-child::before {
            content: "Retail / kg";
            display: block;
            color: #557062;
            font-size: 8px;
            font-weight: 850;
            margin-bottom: 2px;
          }

          @media (max-width: 900px) {
            .featured-focus-copy-v53 { padding: 11px 13px 14px !important; min-height: 122px !important; }
            .featured-focus-name-v53 { font-size: 18px !important; }
            .featured-focus-price-v53 > strong { font-size: 27px !important; }
            .featured-focus-dual-v53 > span strong { font-size: 20px !important; }
            .featured-focus-goni-v83 { gap: 6px; }
            .featured-focus-goni-v83 strong { font-size: 18px !important; }
          }

          @media (max-width: 560px) {
            .featured-focus-card-v53 { border-radius: 20px !important; }
            .featured-focus-media-v53 { padding: 7px !important; }
            .featured-focus-copy-v53 { padding: 10px 11px 12px !important; gap: 6px !important; min-height: 112px !important; }
            .featured-focus-name-v53 { font-size: 16px !important; }
            .featured-focus-pack-v53 { font-size: 9px !important; padding: 3px 7px !important; }
            .featured-focus-price-v53 > strong { font-size: 25px !important; }
            .featured-focus-dual-v53 { gap: 5px !important; }
            .featured-focus-dual-v53 > span { padding: 6px 7px !important; font-size: 8px !important; }
            .featured-focus-dual-v53 > span strong { font-size: 18px !important; }
            .featured-focus-goni-v83 { gap: 5px; padding-top: 6px; }
            .featured-focus-goni-v83 > span { padding: 6px 6px !important; font-size: 8px !important; }
            .featured-focus-goni-v83 strong { font-size: 16px !important; }
            .featured-focus-goni-v83 > span:last-child::before { font-size: 7px; }
          }

          /* v93: RJ Group-inspired promotional Featured Products card.
             Visual-only redesign; existing pricing, carousel, speech, and Goni logic remain unchanged. */
          .featured-focus-card-v93 {
            width: clamp(300px, 31vw, 450px) !important;
            height: min(68dvh, 640px) !important;
            min-height: 0 !important;
            max-height: 640px !important;
            border-radius: 24px !important;
            background: #f9f8f3 !important;
            border: 1px solid rgba(27, 77, 62, .12) !important;
            box-shadow: 0 16px 44px rgba(27, 77, 62, .14) !important;
            color: #16382d !important;
          }

          .featured-focus-media-v93 {
            padding: 0 !important;
            background:
              radial-gradient(circle at 50% 42%, rgba(255,255,255,.98) 0 36%, rgba(244,240,224,.94) 76%, rgba(226,232,219,.98) 100%) !important;
          }

          .featured-focus-media-v93::before {
            inset: 0 !important;
            background-image: var(--featured-focus-bg) !important;
            background-size: cover !important;
            background-position: center !important;
            filter: none !important;
            opacity: .08 !important;
          }

          .featured-focus-media-v93::after {
            inset: 0 !important;
            background:
              linear-gradient(180deg, rgba(255,255,255,.90) 0%, rgba(255,255,255,0) 22%, rgba(255,255,255,0) 72%, rgba(245,239,219,.20) 100%) !important;
          }

          .featured-focus-image-v93 {
            width: 100% !important;
            height: 100% !important;
            padding: 34px 22px 8px !important;
            object-fit: contain !important;
            transform: scale(1.02) translateZ(0) !important;
            filter: none !important;
          }

          .featured-focus-card-v93.is-center .featured-focus-image-v93 {
            transform: scale(1.05) translateZ(0) !important;
          }

          .featured-focus-brandbar-v93 {
            position: absolute;
            inset: 12px 14px auto 14px;
            z-index: 4;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 10px;
            pointer-events: none;
          }

          .featured-focus-brand-v93 {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            color: #123c2e;
            font-size: 9px;
            font-weight: 950;
            letter-spacing: .12em;
            text-transform: uppercase;
          }

          .featured-focus-brand-v93 img {
            width: 34px;
            height: 22px;
            object-fit: contain;
            flex: 0 0 auto;
          }

          .featured-focus-brand-v93 b {
            color: #c49a22;
            font-weight: 950;
          }

          .featured-focus-tagline-v93 {
            max-width: 145px;
            color: #1b4d3e;
            font-size: 11px;
            line-height: 1.05;
            font-style: italic;
            font-weight: 850;
            text-align: right;
          }

          .featured-focus-copy-v93 {
            display: grid !important;
            gap: 8px !important;
            padding: 12px 15px 13px !important;
            background: #f9f8f3 !important;
            border-top: 1px solid rgba(27,77,62,.08) !important;
            color: #16382d !important;
          }

          .featured-focus-topline-v93 {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          }

          .featured-focus-original-v93 {
            display: inline-flex;
            align-items: center;
            min-height: 23px;
            padding: 3px 12px;
            border-radius: 999px;
            background: #e6af2e;
            color: #0d472b;
            font-size: 9px;
            font-weight: 1000;
            letter-spacing: .22em;
          }

          .featured-focus-category-v93 {
            color: #5d6c65;
            font-size: 9px;
            font-weight: 900;
            text-transform: uppercase;
            letter-spacing: .12em;
          }

          .featured-focus-nameblock-v93 {
            display: grid;
            gap: 2px;
          }

          .featured-focus-name-v93 {
            color: #0d472b !important;
            font-size: clamp(22px, 2.25vw, 31px) !important;
            line-height: 1.02 !important;
            font-weight: 1000 !important;
            letter-spacing: -.035em !important;
          }

          .featured-focus-subtitle-v93 {
            color: #465b52;
            font-size: 12px;
            line-height: 1.15;
            font-weight: 700;
          }

          .featured-focus-pack-v93 {
            justify-self: start;
            padding: 4px 9px !important;
            border-radius: 999px;
            background: #eef5e9 !important;
            color: #1f5c40 !important;
            font-size: 10px !important;
            font-weight: 900 !important;
          }

          .featured-focus-comparison-v93 {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 9px;
            min-width: 0;
          }

          .featured-focus-compare-panel-v93 {
            display: grid;
            gap: 5px;
            min-width: 0;
            padding: 10px;
            border-radius: 16px;
            background: #eaf4e5;
            border: 1px solid rgba(67,160,71,.13);
          }

          .featured-focus-retail-panel-v93 {
            background: #fbfaf6;
            border-color: rgba(198,161,47,.14);
          }

          .featured-focus-compare-head-v93 {
            display: flex;
            align-items: center;
            gap: 6px;
            color: #184c37;
            font-size: 10px;
            font-weight: 950;
          }

          .featured-focus-compare-icon-v93 {
            display: grid;
            place-items: center;
            width: 21px;
            height: 21px;
            border: 1px solid rgba(27,77,62,.18);
            border-radius: 999px;
            color: #1b4d3e;
            background: rgba(255,255,255,.70);
            font-size: 10px;
            font-weight: 1000;
          }

          .featured-focus-compare-panel-v93 > strong {
            color: #0d472b !important;
            font-size: clamp(22px, 2.4vw, 34px) !important;
            line-height: .95 !important;
            font-weight: 1000 !important;
            letter-spacing: -.045em;
          }

          .featured-focus-compare-unit-v93 {
            color: #31583f;
            font-size: 10px;
            font-weight: 850;
          }

          .featured-focus-rate-pill-v93 {
            justify-self: start;
            padding: 4px 9px;
            border-radius: 999px;
            background: #43a047;
            color: #ffffff;
            font-size: 11px;
            line-height: 1;
            font-weight: 1000;
          }

          .featured-focus-retail-detail-v93 {
            color: #5d6c65;
            font-size: 8px;
            line-height: 1.15;
            font-weight: 850;
          }

          .featured-focus-retail-only-v93 {
            display: grid;
            gap: 3px;
            padding: 11px 12px;
            border-radius: 16px;
            background: #ffffff;
            border: 1px solid rgba(27,77,62,.09);
          }

          .featured-focus-retail-only-label-v93 {
            color: #567168;
            font-size: 9px;
            font-weight: 950;
            text-transform: uppercase;
            letter-spacing: .12em;
          }

          .featured-focus-retail-only-v93 strong {
            color: #0d472b;
            font-size: clamp(28px, 3vw, 40px);
            line-height: .95;
            font-weight: 1000;
            letter-spacing: -.045em;
          }

          .featured-focus-retail-only-v93 > span:last-child {
            color: #6b7280;
            font-size: 9px;
            font-weight: 800;
          }

          .featured-focus-mrp-v93 {
            color: #6a766f;
            font-size: 9px;
            font-weight: 850;
          }

          .featured-focus-mrp-v93 del {
            color: #7c877f;
          }

          .featured-focus-savings-v93 {
            display: flex;
            align-items: center;
            gap: 9px;
            padding: 9px 11px;
            border-radius: 16px;
            background: #fff1bd;
            color: #134a31;
            border: 1px solid rgba(230,175,46,.22);
          }

          .featured-focus-savings-icon-v93 {
            display: grid;
            place-items: center;
            width: 31px;
            height: 31px;
            flex: 0 0 auto;
            border-radius: 10px;
            background: #1b4d3e;
            color: #fff5c8;
            font-size: 13px;
          }

          .featured-focus-savings-v93 span:last-child {
            display: grid;
            gap: 1px;
          }

          .featured-focus-savings-v93 strong {
            color: #0d472b;
            font-size: clamp(17px, 1.65vw, 24px);
            line-height: 1;
            font-weight: 1000;
          }

          .featured-focus-savings-v93 small {
            color: #425c50;
            font-size: 9px;
            font-weight: 850;
          }

          .featured-focus-savings-muted-v93 {
            background: #eef4e9;
          }

          .featured-focus-footer-v93 {
            padding-top: 2px;
            color: #25352e;
            font-size: 7px;
            line-height: 1.2;
            font-weight: 950;
            letter-spacing: .10em;
            text-align: center;
            text-transform: uppercase;
          }

          .featured-focus-footer-v93 b {
            color: #c49a22;
          }

          @media (max-width: 900px) {
            .featured-focus-card-v93 {
              width: min(86vw, 420px) !important;
              height: min(72dvh, 620px) !important;
            }
            .featured-focus-name-v93 {
              font-size: 22px !important;
            }
            .featured-focus-compare-panel-v93 > strong {
              font-size: 26px !important;
            }
          }

          @media (max-width: 560px) {
            .featured-focus-card-v93 {
              width: min(90vw, 390px) !important;
              height: min(76dvh, 600px) !important;
              border-radius: 22px !important;
            }
            .featured-focus-brandbar-v93 {
              inset: 10px 11px auto 11px;
            }
            .featured-focus-brand-v93 {
              font-size: 7px;
              letter-spacing: .10em;
            }
            .featured-focus-brand-v93 img {
              width: 30px;
              height: 19px;
            }
            .featured-focus-tagline-v93 {
              max-width: 118px;
              font-size: 9px;
            }
            .featured-focus-copy-v93 {
              padding: 10px 10px 11px !important;
              gap: 6px !important;
            }
            .featured-focus-original-v93 {
              min-height: 21px;
              padding: 3px 10px;
              font-size: 8px;
            }
            .featured-focus-category-v93 {
              font-size: 8px;
            }
            .featured-focus-name-v93 {
              font-size: 19px !important;
            }
            .featured-focus-subtitle-v93 {
              font-size: 10px;
            }
            .featured-focus-comparison-v93 {
              gap: 6px;
            }
            .featured-focus-compare-panel-v93 {
              padding: 8px;
              border-radius: 13px;
            }
            .featured-focus-compare-head-v93 {
              font-size: 8px;
            }
            .featured-focus-compare-panel-v93 > strong {
              font-size: 21px !important;
            }
            .featured-focus-compare-unit-v93 {
              font-size: 8px;
            }
            .featured-focus-rate-pill-v93 {
              padding: 4px 7px;
              font-size: 9px;
            }
            .featured-focus-retail-detail-v93 {
              font-size: 7px;
            }
            .featured-focus-retail-only-v93 strong {
              font-size: 32px;
            }
            .featured-focus-savings-v93 {
              padding: 7px 8px;
              gap: 7px;
            }
            .featured-focus-savings-icon-v93 {
              width: 26px;
              height: 26px;
            }
            .featured-focus-savings-v93 strong {
              font-size: 16px;
            }
            .featured-focus-savings-v93 small {
              font-size: 8px;
            }
            .featured-focus-footer-v93 {
              font-size: 6px;
              letter-spacing: .07em;
            }
          }

          .featured-focus-card-v53:not(.is-center) .featured-focus-copy-v53 {
            filter: grayscale(1);
          }
          .featured-focus-card-v53:not(.is-center) .featured-focus-name-v53,
          .featured-focus-card-v53:not(.is-center) .featured-focus-price-v53 > strong,
          .featured-focus-card-v53:not(.is-center) .featured-focus-dual-v53 strong {
            color: #323735;
          }
          .featured-focus-dots-v53 {
            position: absolute;
            left: 50%;
            bottom: 6px;
            z-index: 10;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            gap: 5px;
            pointer-events: none;
          }
          .featured-focus-dots-v53 i {
            display: block;
            width: 5px;
            height: 5px;
            border-radius: 50%;
            background: rgba(22,51,38,.28);
            transition: width 450ms ease, background 450ms ease, border-radius 450ms ease;
          }
          .featured-focus-dots-v53 i.active {
            width: 20px;
            border-radius: 99px;
            background: #166b43;
          }
          .featured-manual-nav-v100 {
            position: absolute;
            top: 50%;
            z-index: 42;
            width: 48px;
            height: 48px;
            transform: translateY(-50%);
            border: 1px solid rgba(255,255,255,.7);
            border-radius: 999px;
            background: rgba(8,65,39,.88);
            color: #fff;
            display: grid;
            place-items: center;
            box-shadow: 0 12px 28px rgba(5,45,28,.28);
            -webkit-tap-highlight-color: transparent;
            touch-action: manipulation;
          }
          .featured-manual-nav-v100:active { transform: translateY(-50%) scale(.94); }
          .featured-manual-nav-left-v100 { left: max(12px, env(safe-area-inset-left)); }
          .featured-manual-nav-right-v100 { right: max(12px, env(safe-area-inset-right)); }
          @media (max-width: 900px) {
            .featured-focus-stage-v53 {
              min-height: 360px;
              height: min(56dvh, 520px);
              padding-top: 10px;
            }
            .featured-focus-card-v53 {
              width: min(62vw, 330px);
              height: min(49dvh, 470px);
              min-height: 330px;
              border-radius: 23px;
            }
            .featured-focus-card-v53.is-center {
              transform: translate(-50%, -50%) scale(1.06);
            }
            .featured-focus-card-v53.is-left {
              transform: translate(calc(-50% - 55vw), -50%) scale(.79);
            }
            .featured-focus-card-v53.is-right {
              transform: translate(calc(-50% + 55vw), -50%) scale(.79);
            }
            .featured-focus-copy-v53 { padding: 10px 12px 12px; }
            .featured-focus-name-v53 { font-size: 16px; }
            .featured-focus-price-v53 > strong { font-size: 24px; }
            .featured-focus-dual-v53 strong { font-size: 20px; }
            .featured-focus-goni-v83 { font-size: 9px; gap: 5px; }
            .featured-focus-goni-v83 strong { font-size: 12px; }
            .featured-manual-nav-v100 { width: 44px; height: 44px; }
          }
          @media (max-width: 560px) {
            .featured-focus-stage-v53 {
              min-height: 345px;
              height: min(53dvh, 440px);
            }
            .featured-focus-card-v53 {
              width: min(68vw, 285px);
              height: min(47dvh, 410px);
              min-height: 315px;
              border-radius: 20px;
            }
            .featured-focus-card-v53.is-left {
              opacity: .58;
              transform: translate(calc(-50% - 63vw), -50%) scale(.76);
            }
            .featured-focus-card-v53.is-right {
              opacity: .58;
              transform: translate(calc(-50% + 63vw), -50%) scale(.76);
            }
            .featured-focus-image-v53 { transform: scale(1.05) translateZ(0); }
            .featured-focus-card-v53.is-center .featured-focus-image-v53 { transform: scale(1.14) translateZ(0); }
            .featured-focus-copy-v53 { gap: 4px; padding: 9px 11px 11px; }
            .featured-focus-name-v53 { font-size: 15px; }
            .featured-focus-pack-v53 { font-size: 9px; }
            .featured-focus-price-v53 > strong { font-size: 22px; }
            .featured-focus-price-v53 del { font-size: 9px; }
            .featured-focus-price-v53 small { font-size: 8px; }
            .featured-focus-dual-v53 { gap: 6px; }
            .featured-focus-dual-v53 span { font-size: 8px; }
            .featured-focus-dual-v53 strong { font-size: 18px; }
          }




          /* v62: desktop Featured Products presentation. The product stage owns the full viewport;
             title, mic, price replay and close controls live in narrow vertical rails. */
          .featured-desktop-side-nav-v62 { display: none; }
          @media (min-width: 901px) {
            .home-carousel-fullscreen-v22 {
              padding: 0 !important;
              background: #edf2ee;
            }
            .home-carousel-fullscreen-header-v22 { display: none !important; }

            .featured-desktop-side-nav-v62 {
              position: absolute;
              top: 0;
              bottom: 0;
              z-index: 60;
              width: 76px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              gap: 22px;
              padding: 18px 8px;
              box-sizing: border-box;
              background: rgba(247,250,248,.86);
              backdrop-filter: blur(10px);
              -webkit-backdrop-filter: blur(10px);
            }
            .featured-desktop-side-nav-left-v62 {
              left: 0;
              border-right: 1px solid rgba(20,58,40,.10);
            }
            .featured-desktop-side-nav-right-v62 {
              right: 0;
              border-left: 1px solid rgba(20,58,40,.10);
              justify-content: space-between;
            }
            .featured-desktop-title-v62 {
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 6px;
              writing-mode: vertical-rl;
              transform: rotate(180deg);
              color: #153c2a;
              letter-spacing: .14em;
              line-height: 1;
              user-select: none;
            }
            .featured-desktop-title-v62 span {
              font-size: 9px;
              font-weight: 850;
              color: #698075;
            }
            .featured-desktop-title-v62 strong {
              font-size: 17px;
              font-weight: 1000;
            }
            .featured-desktop-side-button-v62,
            .featured-desktop-side-close-v62 {
              appearance: none;
              width: 54px;
              min-height: 64px;
              border: 1px solid rgba(20,58,40,.12);
              border-radius: 18px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              gap: 6px;
              background: rgba(255,255,255,.94);
              color: #145c38;
              box-shadow: 0 10px 26px rgba(14,57,38,.10);
              cursor: pointer;
              -webkit-tap-highlight-color: transparent;
            }
            .featured-desktop-side-button-v62 span {
              writing-mode: vertical-rl;
              transform: rotate(180deg);
              font-size: 8px;
              line-height: 1;
              font-weight: 1000;
              letter-spacing: .08em;
            }
            .featured-desktop-side-button-v62.active {
              background: #176f45;
              color: #fff;
              border-color: #176f45;
            }
            .featured-desktop-side-close-v62 {
              min-height: 54px;
              border-radius: 50%;
              background: rgba(255,255,255,.96);
            }
            .featured-desktop-side-button-v62:hover,
            .featured-desktop-side-close-v62:hover { transform: translateY(-2px); }

            .featured-focus-stage-v53 {
              position: absolute !important;
              inset: 0 !important;
              width: 100% !important;
              height: 100% !important;
              min-height: 0 !important;
              padding: 0 !important;
              margin: 0 !important;
              overflow: hidden !important;
              background: linear-gradient(135deg, #15803d 0%, #4d9f3a 36%, #a3c63b 68%, #facc15 100%) !important;
            }
            .featured-focus-stage-v53::before,
            .featured-focus-stage-v53::after {
              width: 76px;
              z-index: 12;
            }
            .featured-focus-card-v53 {
              width: min(31vw, 600px) !important;
              height: min(84dvh, 900px) !important;
              min-height: 0 !important;
              max-height: none !important;
              border-radius: 22px;
              grid-template-rows: minmax(0, 1fr) auto;
              box-shadow: 0 22px 60px rgba(15,37,27,.18);
            }
            .featured-focus-card-v53.is-center {
              transform: translate(-50%, -50%) scale(1.05) !important;
            }
            .featured-focus-card-v53.is-left {
              transform: translate(calc(-50% - min(25vw, 470px)), -50%) scale(.88) perspective(1200px) rotateY(4deg) !important;
            }
            .featured-focus-card-v53.is-right {
              transform: translate(calc(-50% + min(25vw, 470px)), -50%) scale(.88) perspective(1200px) rotateY(-4deg) !important;
            }
            .featured-focus-card-v53.is-far-left {
              transform: translate(calc(-50% - min(48vw, 880px)), -50%) scale(.68) !important;
            }
            .featured-focus-card-v53.is-far-right {
              transform: translate(calc(-50% + min(48vw, 880px)), -50%) scale(.68) !important;
            }
            .featured-focus-media-v53 {
              padding: 0 !important;
              background: #eef2ef;
            }
            .featured-focus-media-v53::before {
              inset: -30px;
              opacity: .22;
            }
            .featured-focus-card-v53:not(.is-center) .featured-focus-media-v53 { opacity: 0 !important; visibility: hidden !important; }
            .featured-focus-card-v53.is-center .featured-focus-media-v53 { opacity: 1 !important; visibility: visible !important; }
            .featured-focus-image-v53 {
              width: 100% !important;
              height: 100% !important;
              object-fit: contain !important;
              transform: scale(1.02) translateZ(0) !important;
            }
            .featured-focus-card-v53.is-center .featured-focus-image-v53 {
              transform: scale(1.08) translateZ(0) !important;
            }
            .featured-focus-copy-v53 {
              gap: 6px;
              padding: 14px 18px 17px;
              min-height: 112px;
            }
            .featured-focus-name-v53 { font-size: clamp(20px, 1.55vw, 29px); }
            .featured-focus-price-v53 > strong { font-size: clamp(30px, 2.35vw, 44px); }
            .featured-focus-pack-v53 { font-size: 12px; }
            .featured-focus-dots-v53 { bottom: 12px; z-index: 30; }

            .featured-voice-shell-v48 {
              position: absolute !important;
              inset: 0 !important;
              z-index: 35;
              margin: 0 !important;
              display: block !important;
              pointer-events: none;
            }
            .featured-voice-toolbar-v48 { display: none !important; }
            .featured-voice-assistant-v56 {
              position: absolute;
              left: 94px;
              right: 94px;
              bottom: 18px;
              width: min(760px, calc(100vw - 188px));
              margin: 0 auto;
              box-sizing: border-box;
              pointer-events: none;
              background: rgba(248,252,249,.92);
              box-shadow: 0 12px 30px rgba(15,37,27,.12);
              backdrop-filter: blur(8px);
              -webkit-backdrop-filter: blur(8px);
            }
            .featured-voice-result-v48 {
              position: absolute;
              right: 92px;
              bottom: 18px;
              width: min(430px, calc(100vw - 190px));
              max-height: 185px;
              overflow: auto;
              box-sizing: border-box;
              padding: 9px;
              grid-template-columns: 86px minmax(0, 1fr);
              gap: 10px;
              border-radius: 16px;
              pointer-events: auto;
              box-shadow: 0 14px 36px rgba(15,37,27,.14);
            }
            .featured-voice-image-v48 { width: 86px; height: 86px; border-radius: 12px; }
            .featured-voice-copy-v48 h3 { font-size: 16px; }
            .featured-voice-price-v48 strong { font-size: 22px; }
            .featured-voice-actions-v48 button { min-height: 34px; padding: 6px 8px; font-size: 10px; }
            .featured-voice-alternatives-v48 { grid-column: 1 / -1; }
            .home-carousel-fullscreen-hint-v22 {
              position: absolute;
              left: 94px;
              right: 94px;
              bottom: 5px;
              z-index: 18;
              padding: 0;
              font-size: 9px;
              opacity: .58;
              pointer-events: none;
            }
          }

          .home-carousel-fullscreen-v22 {
            background:
              linear-gradient(
                135deg,
                #15803d 0%,
                #4d9f3a 36%,
                #a3c63b 68%,
                #facc15 100%
              ) !important;
          }

          .featured-focus-stage-v53 {
            background:
              linear-gradient(135deg, #15803d 0%, #4d9f3a 36%, #a3c63b 68%, #facc15 100%);
            background-size: 240% 240%;
            animation: featured-gradient-drift-v66 18s ease-in-out infinite alternate;
          }
          @keyframes featured-gradient-drift-v66 {
            0% { background-position: 0% 48%; }
            50% { background-position: 58% 52%; }
            100% { background-position: 100% 44%; }
          }
          .home-carousel-fullscreen-v22 {
            background:
              linear-gradient(135deg, #15803d 0%, #4d9f3a 36%, #a3c63b 68%, #facc15 100%);
            background-size: 240% 240%;
            animation: featured-gradient-drift-v66 18s ease-in-out infinite alternate;
          }
        `}</style>

        {promoSlides.length > 0 && (
          <section
            className="home-product-carousel-v20"
            aria-label="Featured products"
          >
            <div
              className="home-product-carousel-track-v20"
              style={{
                ["--carousel-duration" as any]: `${Math.max(22, promoSlides.length * 7)}s`,
              }}
            >
              {promoGroups.map((groupIndex) => (
                <div
                  className="home-product-carousel-group-v20"
                  key={`promo-group-${groupIndex}`}
                  aria-hidden={groupIndex === 1}
                >
                  {promoSlides.map((slide, slideIndex) => (
                    <button
                      type="button"
                      className="home-product-slide-v20"
                      key={`${groupIndex}-${slide.id}`}
                      onClick={() => {
                        const startIndex = Math.max(0, storePromoSlides.findIndex((item) => item.id === slide.id));
                        const productId = String(storePromoSlides[startIndex]?.product?.id || "");
                        if (productId) {
                          window.history.pushState({}, "", `/featured/${encodeURIComponent(productId)}`);
                        }
                        setHomeCarouselFullscreen(true);
                        startFeaturedCarouselAutoSpeech(startIndex);
                      }}
                      aria-label={`Open featured slider for ${slide.product?.name || slide.title}`}
                      tabIndex={groupIndex === 1 ? -1 : 0}
                    >
                      {(slide.imagePublicId || slide.imageUrl) && (
                        <OptimizedImage
                          publicId={slide.imagePublicId}
                          src={slide.imageUrl}
                          alt={slide.title}
                          type="card"
                          priority={groupIndex === 0 && slideIndex < 2}
                        />
                      )}
                      <span className="home-product-slide-overlay-v20">
                        <span className="home-product-slide-kicker-v20">
                          {slide.product ? "Tap to shop" : "Featured"}
                        </span>
                        <strong>{slide.title}</strong>
                        {slide.subtitle && <small>{slide.subtitle}</small>}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {homeCarouselFullscreen && promoSlides.length > 0 && (
          <div
            className="home-carousel-fullscreen-v22"
            role="dialog"
            aria-modal="true"
            aria-label="Featured product slider"
          >
            <aside className="featured-desktop-side-nav-v62 featured-desktop-side-nav-right-v62" aria-label="Featured product actions">
              <button
                type="button"
                className="featured-desktop-side-button-v62"
                onClick={() => {
                  const productId = String(storePromoSlides[storeFeaturedCarouselSafeIndex]?.product?.id || "");
                  const link = `${window.location.origin}/featured${productId ? `/${encodeURIComponent(productId)}` : ""}`;
                  void shareCustomerLink(link, "Amit RJ Mart featured product");
                }}
                aria-label="Share featured product link"
                title="Share featured product link"
              >
                <Share2 className="h-5 w-5" />
                <span>SHARE</span>
              </button>
              <button
                type="button"
                className="featured-desktop-side-button-v62"
                onClick={() => {
                  const currentProduct = storePromoSlides[storeFeaturedCarouselSafeIndex]?.product as Product | undefined;
                  if (currentProduct) speakFeaturedCarouselPrice(currentProduct);
                }}
                aria-label="Speak current product price"
                title="Speak current product price"
              >
                <Volume2 className="h-5 w-5" />
                <span>PRICE</span>
              </button>
              <button
                type="button"
                className="featured-desktop-side-close-v62"
                onClick={() => {
                  stopFeaturedCarouselAutoSpeech();
                  setFeaturedYoutubePromoOpen(false);
                  if (featuredYoutubePromoTimerRef.current !== null) {
                    window.clearTimeout(featuredYoutubePromoTimerRef.current);
                    featuredYoutubePromoTimerRef.current = null;
                  }
                  setHomeCarouselFullscreen(false);
                  if (/^\/featured(?:\/[^/?#]+)?\/?$/.test(window.location.pathname)) {
                    window.history.replaceState({}, "", "/");
                    directFeaturedRouteOpenedRef.current = "";
                  }
                }}
                aria-label="Close featured products"
                title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </aside>

            <div className="home-carousel-fullscreen-header-v22">
              <div>
                <strong>Featured products</strong>
                <small>Smooth center-focus carousel • live prices</small>
              </div>
              <button
                type="button"
                className="home-carousel-fullscreen-close-v22"
                onClick={() => {
                  stopFeaturedCarouselAutoSpeech();
                  setFeaturedYoutubePromoOpen(false);
                  if (featuredYoutubePromoTimerRef.current !== null) {
                    window.clearTimeout(featuredYoutubePromoTimerRef.current);
                    featuredYoutubePromoTimerRef.current = null;
                  }
                  setHomeCarouselFullscreen(false);
                  if (/^\/featured(?:\/[^/?#]+)?\/?$/.test(window.location.pathname)) {
                    window.history.replaceState({}, "", "/");
                    directFeaturedRouteOpenedRef.current = "";
                  }
                }}
                aria-label="Close featured slider"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              className="featured-focus-stage-v53"
              aria-label="Featured products center-focus carousel"
              data-legacy-lanes={fullscreenLaneConfigs.length}
              data-legacy-duration={fullscreenSharedLaneDuration}
            >
              {promoSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    className="featured-manual-nav-v100 featured-manual-nav-left-v100"
                    onClick={() => moveFeaturedCarousel(-1)}
                    aria-label="Previous featured product"
                    title="Previous product"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    className="featured-manual-nav-v100 featured-manual-nav-right-v100"
                    onClick={() => moveFeaturedCarousel(1)}
                    aria-label="Next featured product"
                    title="Next product"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
              {promoSlides.map((slide: any, index: number) => {
                const product = slide.product as Product;
                if (!product) return null;

                const pricing = getFeaturedCarouselDisplayPricing(product);
                const goni = getFeaturedCarouselGoniSummary(product);
                const offset = featuredCarouselOffset(index);
                if (Math.abs(offset) > 2) return null;

                const imageSrc = featuredCarouselImageSrc(slide);
                const positionClass = featuredCarouselClass(offset);
                const isCenter = offset === 0;

                const productDisplayName = cleanTextValue(
                  (product as any).clientName || product.name,
                  slide.title || "Featured product"
                );
                const productCategoryName = cleanTextValue(
                  showCategory(product.category),
                  "Groceries"
                );
                const retailPerKg = pricing.isDual
                  ? Math.min(
                      cleanNumberValue(pricing.cashPrice, 0),
                      cleanNumberValue(pricing.upiPrice, 0)
                    )
                  : cleanNumberValue(pricing.sellingPrice, 0);
                const showKgComparison =
                  Boolean(goni) &&
                  clientStockUnitKind(product.unit) === "kg" &&
                  retailPerKg > 0 &&
                  cleanNumberValue(goni.goniPerKg, 0) > 0;
                const savingsPerKg = showKgComparison
                  ? Math.max(
                      0,
                      Math.round(
                        (retailPerKg - cleanNumberValue(goni.goniPerKg, 0) + Number.EPSILON) * 100
                      ) / 100
                    )
                  : 0;
                const primaryRetailPrice = pricing.isDual
                  ? Math.min(
                      cleanNumberValue(pricing.cashPrice, 0),
                      cleanNumberValue(pricing.upiPrice, 0)
                    )
                  : cleanNumberValue(pricing.sellingPrice, 0);

                return (
                  <button
                    type="button"
                    className={`featured-focus-card-v53 featured-focus-card-v93 ${positionClass}`}
                    key={`featured-focus-${slide.id}-${index}`}
                    onClick={() => {
                      if (!isCenter) {
                        window.history.replaceState({}, "", `/featured/${encodeURIComponent(String(product.id))}`);
                        startFeaturedCarouselAutoSpeech(index);
                        return;
                      }
                      stopFeaturedCarouselAutoSpeech();
                      setHomeCarouselFullscreen(false);
                      if (/^\/featured(?:\/[^/?#]+)?\/?$/.test(window.location.pathname)) {
                        window.history.replaceState({}, "", "/");
                        directFeaturedRouteOpenedRef.current = "";
                      }
                      openProductSheet(product, false);
                    }}
                    aria-label={`${isCenter ? "Open" : "Focus"} ${productDisplayName}`}
                    aria-current={isCenter ? "true" : undefined}
                    tabIndex={Math.abs(offset) <= 1 ? 0 : -1}
                  >
                    <span
                      className="featured-focus-media-v53 featured-focus-media-v93"
                      style={{
                        ["--featured-focus-bg" as any]: `url("${imageSrc}")`,
                      }}
                    >
                      <img
                        className="featured-focus-image-v53 featured-focus-image-v93"
                        src={imageSrc}
                        alt={slide.title || productImageAlt(product)}
                        loading="eager"
                        decoding="async"
                        draggable={false}
                      />
                      <span className="featured-focus-brandbar-v93">
                        <span className="featured-focus-brand-v93">
                          <img src="/amitrjmart-rj-logo.webp" alt="" aria-hidden="true" />
                          <span>RJ GROUP <b>|</b> AMIT RJ MART</span>
                        </span>
                        <span className="featured-focus-tagline-v93">Har Ghar Ki Pehli Pasand</span>
                      </span>
                    </span>

                    <span className="featured-focus-copy-v53 featured-focus-copy-v93">
                      <span className="featured-focus-topline-v93">
                        <span className="featured-focus-original-v93">ORIGINAL</span>
                        <span className="featured-focus-category-v93">{productCategoryName}</span>
                      </span>

                                            <span className="featured-focus-nameblock-v93">
                        <strong className="featured-focus-name-v53 featured-focus-name-v93">
                          {productDisplayName}
                        </strong>
                      </span>

                      {goni ? (
                        <span className="featured-focus-minimal-pricing-v96 featured-focus-rice-goni-pricing-v95">
                          <span className="featured-focus-minimal-line-v96 featured-focus-goni-line-v96">
                            <span className="featured-focus-minimal-label-v96">Goni rate</span>
                            <strong>{INR.format(goni.totalPrice)}</strong>
                            <span className="featured-focus-minimal-rate-v96">{goni.sizeKg}kg bag</span>
                          </span>
                          <span className="featured-focus-minimal-line-v96 featured-focus-retail-line-v96">
                            <span className="featured-focus-minimal-label-v96">Goni</span>
                            <strong>{INR.format(goni.goniPerKg)}/kg</strong>
                            <span className="featured-focus-minimal-rate-v96">Retail 1kg {INR.format(goni.retailOneKgPrice)}</span>
                          </span>
                        </span>
                      ) : pricing.isDual ? (
                        <span className="featured-focus-minimal-pricing-v96">
                          <span className="featured-focus-minimal-line-v96 featured-focus-card-line-v98">
                            <span className="featured-focus-minimal-label-v96">Card</span>
                            <strong>{INR.format(pricing.cashPrice)}</strong>
                          </span>
                          <span className="featured-focus-minimal-line-v96 featured-focus-upi-line-v98">
                            <span className="featured-focus-minimal-label-v96">UPI</span>
                            <strong>{INR.format(pricing.upiPrice)}</strong>
                          </span>
                        </span>
                      ) : (
                        <span className="featured-focus-minimal-retail-v96">
                          <span className="featured-focus-minimal-line-v96 featured-focus-retail-line-v96">
                            <strong>{INR.format(primaryRetailPrice)}</strong>
                            <span className="featured-focus-minimal-rate-v96">
                              {clientStockUnitKind(product.unit) === "kg" ? "1kg" : pricing.packLabel || "per unit"}
                            </span>
                          </span>
                        </span>
                      )}

                      {showKgComparison && (
                        <span className="featured-focus-savings-v96">
                          <span className="featured-focus-savings-icon-v96">◆</span>
                          <strong>SAVE {INR.format(savingsPerKg)}/kg</strong>
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              {promoSlides.length > 1 && (
                <span className="featured-focus-dots-v53" aria-hidden="true">
                  {promoSlides.map((slide: any, index: number) => (
                    <i
                      key={`featured-focus-dot-${slide.id}-${index}`}
                      className={index === featuredCarouselSafeIndex ? "active" : ""}
                    />
                  ))}
                </span>
              )}
            </div>

            <div className="home-carousel-fullscreen-hint-v22">
              Smooth optimized carousel. Nearby images are preloaded; the centered product stays full color and pops forward while side products remain black-and-white.
            </div>
          </div>
        )}

        <FeaturedYouTubePromo
          open={featuredYoutubePromoOpen}
          onEnded={handleFeaturedYoutubeEnded}
        />

        {websiteNotifications.length > 0 && (
          <section
            className={`website-notification-marquee ${
              noticeActionVisible ? "notice-action-visible" : ""
            }`}
          >
            <span className="marquee-label">
              <i />
              Notice
            </span>

            <div className="marquee-track-wrap" role="status" aria-atomic="true">
              <div className="store-notice-message">
                <strong>{websiteNotifications[0].title || "Amit RJ Mart"}:</strong>{" "}
                {websiteNotifications[0].message}
              </div>
            </div>

            {!deviceNotificationReady && (
              <button
                type="button"
                className={`notice-device-alert-button ${
                  noticeActionVisible ? "visible" : "hidden"
                }`}
                onClick={requestDeviceNotificationPermission}
                tabIndex={noticeActionVisible ? 0 : -1}
                aria-hidden={!noticeActionVisible}
              >
                Enable device alert
              </button>
            )}
          </section>
        )}

        <div
          className="quick-actions"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "12px",
            alignItems: "stretch",
          }}
        >
          <button
            type="button"
            className={isVoiceListening ? "voice-listening" : ""}
            onClick={startVoiceSearch}
          >
            <Mic className="h-4 w-4" />
            <span>{isVoiceListening ? "Listening..." : "Speak now"}</span>
          </button>

          <a
            href="tel:7485922229"
            aria-label="Call Amit RJ Mart at 7485922229"
            title="Call 7485922229"
            style={{
              minHeight: "64px",
              borderRadius: "16px",
              border: "1px solid rgba(22, 101, 52, 0.18)",
              background: "#166534",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "9px",
              padding: "14px 16px",
              fontWeight: 800,
              textDecoration: "none",
              boxShadow: "0 8px 20px rgba(22, 101, 52, 0.16)",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            <PhoneCall className="h-5 w-5" />
            <span>Call now</span>
          </a>
        </div>



        {(voiceSearchText || voiceSearchError) && (
          <div className={`voice-search-status ${voiceSearchError ? "error" : ""}`}>
            <Mic className="h-4 w-4" />
            <span>{voiceSearchError || `Heard: ${voiceSearchText}`}</span>
          </div>
        )}

        <div className="search-box">
          <Search className="h-4 w-4" />
          <input
            id="store-search-field"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value.slice(0, MAX_CLIENT_SEARCH_CHARS))}
            placeholder={t.searchPlaceholder}
          />
          <select
            className="sort-filter-select"
            value={productSort}
            onChange={(e) => setProductSort(e.target.value as ProductSortOption)}
            aria-label="Filter products"
          >
            <option value="default">Filter</option>
            <option value="priceHigh">High to low</option>
            <option value="priceLow">Low to high</option>
            <option value="popular">Popularity</option>
            <option value="lessPopular">Less popular</option>
          </select>
        </div>

        <section className="category-grid">
          {dynamicQuickCategories.map((item) => {
            const hasImage = categoryButtonHasImage((item as any).imageConfig);

            return (
              <button
                key={item.value}
                onClick={() => setSelectedCategory(item.value)}
                className={`${selectedCategory === item.value ? "active" : ""} ${hasImage ? "has-bg-image" : ""}`.trim()}
              >
                {hasImage ? (
                  <>
                    <span className="category-bg-media">
                      <OptimizedImage
                        publicId={(item as any).imageConfig?.imageUrl ? undefined : (item as any).imageConfig?.imagePublicId}
                        src={(item as any).imageConfig?.imageUrl || ((item as any).imageConfig?.imagePublicId?.startsWith("http") ? (item as any).imageConfig?.imagePublicId : "")}
                        alt={(item as any).imageConfig?.alt || showCategory(item.category)}
                        type="category"
                        className="category-bg-image"
                        priority
                      />
                    </span>
                    <strong className="category-strip-label">{showCategory(item.category)}</strong>
                  </>
                ) : (
                  <>
                    <span>{item.icon}</span>
                    <strong>{showCategory(item.category)}</strong>
                  </>
                )}
              </button>
            );
          })}

        </section>


        <section className="section-head">
          <div>
            <h2>{selectedCategoryTitle}</h2>
            <p>{filteredProducts.length} {t.itemsAvailable}</p>
          </div>
          <button onClick={() => setSelectedCategory("All")}>{t.seeAll}</button>
        </section>

        <div className="chips-row">
          {categories.map((cat) => {
            const code = selectedCategoryCode(cat);
            const found = code ? dynamicQuickCategories.find((item) => item.value === cat) : null;

            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={selectedCategory === cat ? "selected" : ""}
              >
                {cat === "All" ? t.all : showCategory(found?.category || cat)}
              </button>
            );
          })}
        </div>

        <style>{`
          /* v67: keep category names below the category icon/image instead of overlaying the center. */
          .category-grid > button {
            position: relative !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: flex-end !important;
            align-items: stretch !important;
            overflow: hidden !important;
          }
          .category-grid > button.has-bg-image .category-bg-media {
            position: relative !important;
            inset: auto !important;
            flex: 1 1 auto !important;
            min-height: 0 !important;
            width: 100% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            overflow: hidden !important;
          }
          .category-grid > button.has-bg-image .category-bg-image {
            width: 100% !important;
            height: 100% !important;
            object-fit: contain !important;
            object-position: center center !important;
            display: block !important;
          }
          .category-grid > button .category-strip-label,
          .category-grid > button:not(.has-bg-image) > strong {
            position: relative !important;
            inset: auto !important;
            z-index: 5 !important;
            flex: 0 0 auto !important;
            align-self: center !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            width: calc(100% - 12px) !important;
            min-height: 24px !important;
            margin: 0 6px 6px !important;
            padding: 4px 10px !important;
            box-sizing: border-box !important;
            border-radius: 999px !important;
            background: rgba(255,255,255,.94) !important;
            color: #1a211d !important;
            box-shadow: 0 4px 12px rgba(18,35,25,.12) !important;
            text-align: center !important;
          }
          .category-grid > button:not(.has-bg-image) > span:first-child {
            flex: 1 1 auto !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            font-size: 2rem !important;
          }

          /* v55: sizing-only product card image adjustment.
             Keep portrait/9:16 artwork fully visible without cropping. */
          .product-grid .product-card .product-art.has-image {
            width: 100% !important;
            height: clamp(190px, 52vw, 260px) !important;
            min-height: 190px !important;
            padding: 6px !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            background: #fff !important;
          }
          .product-grid .product-card .product-art.has-image > * {
            width: 100% !important;
            height: 100% !important;
            max-width: 100% !important;
            max-height: 100% !important;
          }
          .product-grid .product-card .product-art.has-image img {
            width: 100% !important;
            height: 100% !important;
            max-width: 100% !important;
            max-height: 100% !important;
            object-fit: contain !important;
            object-position: center center !important;
            transform: none !important;
          }
          @media (max-width: 560px) {
            .product-grid .product-card .product-art.has-image {
              height: clamp(200px, 54vw, 235px) !important;
              min-height: 200px !important;
              padding: 4px !important;
            }
          }
        
          /* v96 minimal Featured Products card: image-first, pricing-only body */
          .featured-focus-card-v53.featured-focus-card-v93 {
            grid-template-rows: minmax(0, 1fr) auto !important;
            background: #ffffff !important;
          }
          .featured-focus-card-v53.featured-focus-card-v93 .featured-focus-media-v93 {
            min-height: 0 !important;
            padding: 0 !important;
            background: #f6f1e7 !important;
          }
          .featured-focus-card-v53.featured-focus-card-v93 .featured-focus-image-v93 {
            width: 100% !important;
            height: 100% !important;
            object-fit: contain !important;
            object-position: center !important;
            transform: none !important;
          }
          .featured-focus-copy-v53.featured-focus-copy-v93 {
            display: grid !important;
            gap: 4px !important;
            padding: 7px 9px 8px !important;
            background: #ffffff !important;
          }
          .featured-focus-subtitle-v93,
          .featured-focus-pack-v93,
          .featured-focus-mrp-v93,
          .featured-focus-footer-v93,
          .featured-focus-savings-muted-v93 {
            display: none !important;
          }
          .featured-focus-nameblock-v93 { display: block !important; }
          .featured-focus-name-v93 {
            display: block !important;
            color: #0d472b !important;
            font-size: clamp(18px, 2vw, 27px) !important;
            line-height: 1.02 !important;
            font-weight: 1000 !important;
          }
          .featured-focus-minimal-pricing-v96 {
            display: flex !important;
            align-items: baseline;
            gap: 8px;
            width: 100%;
            min-width: 0;
            flex-wrap: nowrap;
          }

          /* Goni-first products keep the same pricing block while showing the
             Tally Goni total, its per-kg value and the separate retail 1kg rate. */
          .featured-focus-rice-goni-pricing-v95 {
            display: grid !important;
            align-items: stretch;
            justify-content: stretch;
            gap: 4px;
            width: 100%;
            min-width: 0;
          }

          .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96 {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr) auto;
            align-items: baseline;
            gap: 8px;
            min-width: 0;
            width: 100%;
            white-space: nowrap;
            overflow: visible;
            flex: 1 1 100%;
          }

          .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 {
            display: grid;
            grid-template-columns: auto auto minmax(0, 1fr);
            align-items: baseline;
            gap: 8px;
            min-width: 0;
            width: 100%;
            white-space: nowrap;
          }

          .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 .featured-focus-minimal-label-v96,
          .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 strong,
          .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 .featured-focus-minimal-rate-v96 {
            font-size: clamp(12px, 1.25vw, 17px) !important;
            line-height: 1;
            letter-spacing: 0;
          }

          .featured-focus-rice-goni-pricing-v95 .featured-focus-minimal-label-v96 {
            font-size: clamp(23px, 2.7vw, 36px);
            line-height: .92;
            font-weight: 1000;
            letter-spacing: .04em;
            white-space: nowrap;
          }

          .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96 strong {
            font-size: clamp(23px, 2.7vw, 36px);
            line-height: .92;
            font-weight: 1000;
            white-space: nowrap;
          }

          .featured-focus-rice-goni-pricing-v95 .featured-focus-minimal-rate-v96 {
            font-size: clamp(23px, 2.7vw, 36px);
            line-height: .92;
            font-weight: 1000;
            letter-spacing: -.045em;
            white-space: nowrap;
            flex: 0 0 auto;
          }
          .featured-focus-card-line-v98,
          .featured-focus-upi-line-v98,
          .featured-focus-goni-line-v96,
          .featured-focus-retail-line-v96 {
            flex: 1 1 0;
            min-width: 0;
          }
          .featured-focus-card-line-v98 .featured-focus-minimal-label-v96,
          .featured-focus-upi-line-v98 .featured-focus-minimal-label-v96 {
            font-weight: 900;
          }

          .featured-focus-minimal-retail-v96 {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            width: 100%;
          }
          .featured-focus-minimal-line-v96 {
            display: flex;
            align-items: baseline;
            gap: 6px;
            min-width: 0;
            flex: 1 1 0;
            white-space: nowrap;
          }
          .featured-focus-minimal-label-v96 {
            color: #184c37;
            font-size: 9px;
            line-height: 1;
            font-weight: 950;
            text-transform: uppercase;
            letter-spacing: .07em;
          }
          .featured-focus-minimal-line-v96 strong {
            color: #0d472b;
            font-size: clamp(24px, 2.8vw, 38px);
            line-height: .9;
            font-weight: 1000;
            letter-spacing: -.045em;
          }
          .featured-focus-minimal-rate-v96 {
            color: #355e4a;
            font-size: 11px;
            line-height: 1;
            font-weight: 850;
          }
          .featured-focus-savings-v96 {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            padding: 3px 7px;
            border-radius: 9px;
            background: #fff4d3;
            border: 1px solid rgba(230,175,46,.16);
          }
          .featured-focus-savings-icon-v96 {
            display: grid;
            place-items: center;
            width: 17px;
            height: 17px;
            flex: 0 0 auto;
            border-radius: 6px;
            background: #123c29;
            color: #fff;
            font-size: 7px;
          }
          .featured-focus-savings-v96 strong {
            color: #d51f1f !important;
            font-size: clamp(12px, 1.4vw, 18px) !important;
            line-height: 1 !important;
            font-weight: 500 !important;
          }
          @media (max-width: 700px) {
            .featured-focus-copy-v53.featured-focus-copy-v93 { padding: 6px 8px 7px !important; }
            .featured-focus-name-v93 { font-size: 18px !important; }
            .featured-focus-minimal-line-v96 strong { font-size: 23px !important; }
            .featured-focus-minimal-rate-v96 { font-size: 10px; }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-minimal-label-v96 { font-size: 23px; }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96 strong { font-size: 26px !important; }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-minimal-rate-v96 { font-size: 26px; font-weight: 1000; }
          }
          @media (max-width: 700px) {
            .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 {
              gap: 5px;
            }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96 strong,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 strong {
              font-size: 23px !important;
            }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 .featured-focus-minimal-label-v96,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 strong,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 .featured-focus-minimal-rate-v96 {
              font-size: 12px !important;
            }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-minimal-rate-v96 {
              font-size: 23px;
            }
          }
          @media (max-width: 560px) {
            .featured-focus-copy-v53.featured-focus-copy-v93 { padding: 5px 7px 6px !important; gap: 2px !important; }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 {
              gap: 4px;
            }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-goni-line-v96 strong {
              font-size: 21px !important;
            }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 .featured-focus-minimal-label-v96,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 strong,
            .featured-focus-rice-goni-pricing-v95 .featured-focus-retail-line-v96 .featured-focus-minimal-rate-v96 {
              font-size: 11px !important;
            }
            .featured-focus-rice-goni-pricing-v95 .featured-focus-minimal-rate-v96 {
              font-size: 21px;
            }
            .featured-focus-name-v93 { font-size: 16px !important; }
            .featured-focus-minimal-line-v96 { gap: 5px; }
            .featured-focus-minimal-label-v96 { font-size: 8px; }
            .featured-focus-minimal-line-v96 strong { font-size: 21px !important; }
            .featured-focus-minimal-rate-v96 { font-size: 9px; }
            .featured-focus-savings-v96 { padding: 3px 6px; }
            .featured-focus-savings-v96 strong { font-size: 12px !important; }
          }
`}</style>

        {productsLoading ? (
          <LoadingCard text={t.loadingStock} />
        ) : filteredProducts.length === 0 ? (
          <EmptyCard icon={<ShoppingBag className="h-8 w-8" />} title={t.noItemFound} text={t.noItemText} />
        ) : (
          <div className="product-grid">
            {filteredProducts.map((prod, index) => {
              const inCart = cart.filter((item) => item.product.id === prod.id).reduce((sum, item) => sum + item.quantity, 0);
              const options = getPackOptions(prod);
              const defaultPack = options[0] || null;
              const available = cleanNumberValue(prod.stock, 0) > 0;
              const cardShowsGoni =
                getRateDisplayPriority(prod) === "goni" && hasGoniOption(prod);
              const cardGoniRates = cardShowsGoni
                ? getGoniRateBreakdown(prod)
                : null;
              const cardPackGrams = cardShowsGoni
                ? getGoniGrams(prod)
                : (options.length ? 1000 : null);
              const cardRateLabel = cardShowsGoni
                ? ` / Goni ${getGoniSizeKg(prod)}kg`
                : (options.length ? " / kg" : "");
              const cardMrp = calculatePackMrp(prod, cardPackGrams);
              const cardHasDualPaymentPrice = !cardShowsGoni && hasDualPaymentPrice(prod);
              const cardCardPrice = cardHasDualPaymentPrice
                ? calculatePaymentPackPrice(prod, cardPackGrams, "Card")
                : 0;
              const cardUpiPrice = cardHasDualPaymentPrice
                ? calculatePaymentPackPrice(prod, cardPackGrams, "UPI")
                : 0;
              const cardPrice = cardHasDualPaymentPrice
                ? Math.min(cardCardPrice, cardUpiPrice)
                : calculatePackPrice(prod, cardPackGrams);
              const cardDiscount = cardHasDualPaymentPrice
                ? 0
                : calculateDisplayedDiscount(prod, cardPackGrams);
              return (
                <article key={prod.id} className="product-card" onClick={() => openProductSheet(prod)}>
                  <div className="product-art has-image">
                    <OptimizedImage
                      publicId={productImagePublicId(prod)}
                      src={productImageUrl(prod)}
                      alt={productImageAlt(prod)}
                      type="card"
                      priority={index < 8}
                    />
                  </div>
                  <h3>{cleanTextValue(prod.name, "Unnamed product")}</h3>
                  <div className="product-category-badge">{showCategory(prod.category)}</div>
                  <button
                    type="button"
                    aria-label={`Read description for ${cleanTextValue(prod.name, "product")}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setDescriptionProduct(prod);
                    }}
                    style={{
                      width: "fit-content",
                      border: 0,
                      background: "transparent",
                      color: "#126c41",
                      padding: "2px 0",
                      fontSize: 12,
                      fontWeight: 900,
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    Description
                  </button>
                  <div className="price-row">
                    <div>
                      {cardHasDualPaymentPrice ? (
                        <>
                          <strong style={{ display: "block" }}>
                            Card {INR.format(cardCardPrice)}{cardRateLabel}
                          </strong>
                          <strong style={{ display: "block", color: "#0f7a45", marginTop: 2 }}>
                            UPI {INR.format(cardUpiPrice)}{cardRateLabel}
                          </strong>
                          <small style={{ display: "block", marginTop: 3 }}>
                            {cardMrp > Math.min(cardCardPrice, cardUpiPrice) ? (
                              <>MRP <del>{INR.format(cardMrp)}</del> • payment price shown at checkout</>
                            ) : (
                              <>Final price depends on payment method.</>
                            )}
                          </small>
                        </>
                      ) : (
                        <>
                          {cardGoniRates ? (
                            <>
                              <strong style={{ display: "block" }}>
                                Goni rate: {INR.format(cardGoniRates.totalPrice)} / {cardGoniRates.sizeKg}kg bag
                              </strong>
                              <small style={{ display: "block", marginTop: 3 }}>
                                Goni {INR.format(cardGoniRates.goniPerKg)}/kg • Retail 1kg {INR.format(cardGoniRates.retailOneKgPrice)}
                              </small>
                            </>
                          ) : (
                            <>
                              <strong>{INR.format(cardPrice)}{cardRateLabel}</strong>
                              {cardDiscount > 0 && cardMrp > cardPrice && (
                                <small>
                                  <del>{INR.format(cardMrp)}</del> • <span style={{ color: "#55B783", fontWeight: 900 }}>{cardDiscount}% off</span>
                                </small>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                    <button
                      disabled={!available}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (options.length || hasGoniOption(prod)) {
                        openProductSheet(prod);
                      } else {
                        addToCart(prod, defaultPack);
                      }
                      }}
                    >
                      {!available ? t.noStock : inCart > 0 ? `${t.add} ${inCart}` : t.add}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {cart.length > 0 && (
          <button
            className="floating-cart"
            onClick={() => goToCart("review")}
            style={{
              position: "fixed",
              left: "50%",
              transform: "translateX(-50%)",
              bottom: "calc(78px + env(safe-area-inset-bottom))",
              width: "min(520px, calc(100vw - 24px))",
              // Keep above normal page content/nav, but below modal-backdrop (z-index 50).
              zIndex: 41,
              boxSizing: "border-box",
            }}
          >
            <span>
              {cartItemCount} items
              <br />
              <small>
                {dualPaymentCartItems.length > 0
                  ? `Card ${INR.format(cardCheckoutTotal)} • UPI ${INR.format(upiCheckoutTotal)}`
                  : `${INR.format(grandTotal)} total`}
              </small>
            </span>
            <strong>View cart →</strong>
          </button>
        )}
      </div>
    );
  }


  function SmartSavingCard() {
    if (!smartSavingOffer?.product) return null;

    const offer = smartSavingOffer;
    const product = offer.product;
    const lines = Array.isArray(offer.discountLines) ? offer.discountLines : [];
    const lineMessage = offer.perCartItemDiscount > 0
      ? `${INR.format(offer.perCartItemDiscount)} off on each of ${offer.discountLineCount} cart products`
      : `${INR.format(offer.totalCartDiscount || offer.saving)} distributed across ${offer.discountLineCount} cart products`;

    return (
      <section className="smart-saving-card distributed-saving-card">
        <div className="smart-saving-top">
          <span className="smart-saving-badge">Smart Saving</span>
          <button type="button" onClick={() => declineSmartSavingOffer(offer)}>No thanks</button>
        </div>

        <div className="smart-saving-body">
          <span className="smart-saving-art has-image">
            <OptimizedImage
              publicId={productImagePublicId(product)}
              src={productImageUrl(product)}
              alt={productImageAlt(product)}
              type="thumb"
              priority={false}
            />
          </span>
          <div>
            <h3>If you add {product.name}, get {lineMessage}</h3>
            <p>{product.name}{offer.packLabel ? ` (${offer.packLabel})` : ""} stays at your final store price.</p>
            <div className="smart-saving-price">
              <strong>{product.name}: {INR.format(offer.finalSellingPrice || offer.offerPrice || 0)}</strong>
            </div>
          </div>
        </div>

        <div className="distributed-saving-preview">
          {lines.map((line: any) => (
            <div key={`${line.productId}-${line.packGrams || 0}`}>
              <span>{line.productName}</span>
              <span>
                <del>{INR.format(line.originalLineTotal || 0)}</del>
                <strong>{INR.format(line.discountedLineTotal || 0)}</strong>
                <small>-{INR.format(line.discountAmount || 0)}</small>
              </span>
            </div>
          ))}
          <div className="suggested-product-preview">
            <span>{product.name}</span>
            <strong>{INR.format(offer.finalSellingPrice || offer.offerPrice || 0)}</strong>
          </div>
        </div>

        <div className="distributed-saving-total">
          <span>Total after adding {product.name}</span>
          <span>
            <del>{INR.format(offer.combinedOriginalTotal || 0)}</del>
            <strong>{INR.format(offer.combinedFinalTotal || 0)} only</strong>
          </span>
        </div>

        <button type="button" className="smart-saving-action" onClick={() => acceptSmartSavingOffer(offer)}>
          Add {product.name} & apply {INR.format(offer.totalCartDiscount || offer.saving || 0)} saving
        </button>
        <small>Store-controlled rule. Customer behaviour is collected only for reports; it never changes price or activates offers automatically.</small>
      </section>
    );
  }

  function CartView() {
    if (cart.length === 0) {
      return (
        <div className="pb-24">
          <EmptyCard
            icon={<ShoppingCart className="h-9 w-9" />}
            title={t.emptyCart}
            text={t.addGroceries}
          />
          <button className="primary-action mt-4" onClick={() => setActiveTab("store")}>{t.browseItems}</button>
        </div>
      );
    }

    if (cartStage === "checkout") return CheckoutView();

    return (
      <div className="pb-24 space-y-4">
        <div className="space-y-3">
          {cart.map((item) => {
            const itemPackGrams = (item as any).packGrams || null;
            const showDualLine =
              hasDualPaymentPrice(item.product) &&
              !(item as any).smartSavingSuggestedProduct &&
              !isSelectedGoniPack(item.product, itemPackGrams);
            const cardLineTotal = showDualLine ? checkoutLineTotal(item, "Card") : 0;
            const upiLineTotal = showDualLine ? checkoutLineTotal(item, "UPI") : 0;

            return (
              <div className="cart-item" key={cartKey(item.product.id, (item as any).packGrams)}>
                <span className="cart-art has-image">
                  <OptimizedImage
                    publicId={productImagePublicId(item.product)}
                    src={productImageUrl(item.product)}
                    alt={productImageAlt(item.product)}
                    type="thumb"
                    priority
                  />
                </span>
                <div className="flex-1 min-w-0">
                  <h3>{item.product.name}</h3>
                  {showDualLine ? (
                    <div style={{ marginTop: 4, display: "grid", gap: 2, fontSize: 12 }}>
                      <span>{((item as any).packLabel || shortUnit(item.product.unit))} • Qty {item.quantity}</span>
                      <span>Card: <strong>{INR.format(cardLineTotal)}</strong></span>
                      <span>UPI: <strong style={{ color: "#0f7a45" }}>{INR.format(upiLineTotal)}</strong></span>
                      {(item as any).smartSavingLineDiscount ? (
                        <small>-{INR.format(cartLineDiscount(item))} Smart Saving applied</small>
                      ) : null}
                    </div>
                  ) : (
                    <p className={(item as any).smartSavingLineDiscount ? "cart-price-discounted" : ""}>
                      <span>{((item as any).packLabel || shortUnit(item.product.unit))} • </span>
                      {(item as any).smartSavingLineDiscount ? (
                        <>
                          <del>{INR.format(cartLineOriginalTotal(item))}</del>
                          <strong>{INR.format(cartLineTotal(item))}</strong>
                          <small>-{INR.format(cartLineDiscount(item))}</small>
                        </>
                      ) : (
                        <strong>{INR.format(cartLineTotal(item))}</strong>
                      )}
                    </p>
                  )}
                </div>
                <div className="qty-pill">
                  <button onClick={() => updateCartQuantity(item.product.id, -1, (item as any).packGrams)}><Minus className="h-3.5 w-3.5" /></button>
                  <strong>{item.quantity}</strong>
                  <button onClick={() => updateCartQuantity(item.product.id, 1, (item as any).packGrams)}><Plus className="h-3.5 w-3.5" /></button>
                </div>
                <button className="trash-btn" onClick={() => removeCartItem(item.product.id, (item as any).packGrams)}><Trash2 className="h-4 w-4" /></button>
              </div>
            );
          })}
        </div>

        {smartSavingLoading && !smartSavingOffer && <div className="smart-saving-loading">Checking safe savings...</div>}
        {smartSavingOffer && <SmartSavingCard />}

        <div className="soft-alert orange">
          <PackageCheck className="h-4 w-4" />
          <span>{t.similarItem}</span>
        </div>

        <div className="summary-card">
          {dualPaymentCartItems.length > 0 ? (
            <>
              <Row label="Card items subtotal" value={INR.format(cardCheckoutOriginalSubtotal)} />
              <Row label="UPI items subtotal" value={INR.format(upiCheckoutOriginalSubtotal)} />
              {smartSavingCartDiscount > 0 && (
                <Row label="Smart Saving discount" value={`-${INR.format(smartSavingCartDiscount)}`} />
              )}
              <Row label={t.delivery} value={INR.format(deliveryFee)} />
              <Row label="Card total" value={INR.format(cardCheckoutTotal)} strong />
              <Row label="UPI total" value={INR.format(upiCheckoutTotal)} strong />
              <small style={{ display: "block", marginTop: 6 }}>
                Final amount depends on the payment method selected at checkout.
              </small>
            </>
          ) : (
            <>
              {smartSavingCartDiscount > 0 ? (
                <>
                  <div className="summary-row">
                    <span>{t.items}</span>
                    <span className="summary-discount-price"><del>{INR.format(cartOriginalSubtotal)}</del><strong>{INR.format(cartSubtotal)}</strong></span>
                  </div>
                  <Row label="Smart Saving discount" value={`-${INR.format(smartSavingCartDiscount)}`} />
                </>
              ) : (
                <Row label={t.items} value={INR.format(cartSubtotal)} />
              )}
              <Row label={t.delivery} value={INR.format(deliveryFee)} />
              {smartSavingCartDiscount > 0 ? (
                <div className="summary-row strong">
                  <span>{t.total}</span>
                  <span className="summary-discount-price"><del>{INR.format(originalGrandTotal)}</del><strong>{INR.format(grandTotal)}</strong></span>
                </div>
              ) : (
                <Row label={t.total} value={INR.format(grandTotal)} strong />
              )}
            </>
          )}
        </div>

        {minimumDeliveryOrderEnabled && (
          <div
            className={`soft-alert ${
              Math.min(cardCheckoutSubtotal, upiCheckoutSubtotal) + 0.000001 >=
              minimumDeliveryOrderAmount
                ? "green"
                : "orange"
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>
              Free delivery above {INR.format(minimumDeliveryOrderAmount)} product subtotal.
              {" "}
              Card delivery: {cardCheckoutDeliveryFee === 0 ? "FREE" : INR.format(cardCheckoutDeliveryFee)} • UPI delivery: {upiCheckoutDeliveryFee === 0 ? "FREE" : INR.format(upiCheckoutDeliveryFee)}.
            </span>
          </div>
        )}

        <button className="primary-action" onClick={requestCheckoutAccess}>
          {user ? t.continueCheckout : "Login to continue to checkout"}
        </button>
        {!user && (
          <small style={{ display: "block", textAlign: "center", marginTop: 8, color: "#5f7168", fontWeight: 800 }}>
            Login is compulsory before address, payment options or UPI payment are shown.
          </small>
        )}
      </div>
    );
  }

  function CheckoutView() {
    if (!user) {
      return (
        <div className="pb-24 space-y-4">
          <section className="checkout-card" style={{ textAlign: "center" }}>
            <div className="brand-orb small" style={{ margin: "0 auto 12px" }}>
              <UserRound className="h-6 w-6" />
            </div>
            <h3>Login required before checkout</h3>
            <p style={{ marginTop: 8, color: "#5f7168", lineHeight: 1.55 }}>
              For order safety, customer login is compulsory before delivery address,
              payment options or UPI details are displayed.
            </p>
            <button
              type="button"
              className="primary-action mt-4"
              onClick={() => {
                setCheckoutAfterAuth(true);
                openCustomerLogin();
              }}
            >
              Login / Create account
            </button>
            <button
              type="button"
              className="secondary-action mt-3"
              onClick={() => setCartStage("review")}
            >
              Back to cart
            </button>
          </section>
        </div>
      );
    }

    return (
      <div className="pb-24 space-y-4">
        <section className="address-card delivery-address-card">
          <h3>{t.deliveryAddress}</h3>
          <p>{t.addressLine}</p>

          <input
            className="delivery-phone-input"
            inputMode="tel"
            autoComplete="tel"
            value={deliveryPhoneInput}
            onChange={(event) =>
              setDeliveryPhoneInput(
                event.currentTarget.value.replace(/[^0-9+ ]/g, "")
              )
            }
            placeholder="WhatsApp number e.g. 9999999999"
            maxLength={18}
          />

          <textarea
            className="delivery-address-input"
            rows={4}
            autoComplete="street-address"
            value={deliveryAddressInput}
            onChange={(event) =>
              setDeliveryAddressInput(event.currentTarget.value)
            }
            placeholder="House / flat number, street, society, area, landmark"
            maxLength={500}
          />

          <input
            className="delivery-area-input"
            autoComplete="address-level2"
            value={deliveryAreaInput}
            onChange={(event) =>
              setDeliveryAreaInput(event.currentTarget.value)
            }
            placeholder="Area optional e.g. only Silvassa"
            maxLength={120}
          />

          <small className={deliveryAddressInput.trim().length < 8 ? "address-validation-error" : ""}>
            {deliveryAddressInput.trim().length < 8
              ? "Delivery address is required before placing order."
              : "This address will be saved for your next order."}
          </small>

          <div className="delivery-radius-note">
            <MapPin className="h-4 w-4" />
            <span>Only orders within 5 km of the store in Silvassa will be accepted.</span>
          </div>

          <label className="delivery-radius-confirmation">
            <input
              type="checkbox"
              checked={deliveryWithinFiveKmConfirmed}
              onChange={(event) =>
                setDeliveryWithinFiveKmConfirmed(event.currentTarget.checked)
              }
            />
            <span>I confirm that this delivery address is within 5 km of the store.</span>
          </label>
        </section>

        {smartSavingOffer && <SmartSavingCard />}

        <section className="checkout-card">
          <div className="checkout-head">
            <h3>{t.choosePayment}</h3>
            <span>2 {t.options}</span>
          </div>
          {dualPaymentCartItems.length > 0 && (
            <div style={{ display: "grid", gap: 10, marginBottom: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div className={paymentChoice === "Card" ? "selected" : ""} style={{ border: "1px solid #d9e7df", borderRadius: 12, padding: 10 }}>
                  <small>Card total • includes delivery</small>
                  <strong style={{ display: "block", marginTop: 3 }}>{INR.format(cardCheckoutTotal)}</strong>
                </div>
                <div className={paymentChoice === "UPI" ? "selected" : ""} style={{ border: "1px solid #d9e7df", borderRadius: 12, padding: 10 }}>
                  <small>UPI total • includes delivery</small>
                  <strong style={{ display: "block", marginTop: 3 }}>{INR.format(upiCheckoutTotal)}</strong>
                </div>
              </div>

              {dualPaymentCartItems.map((item: any) => {
                const cardUnit = calculatePaymentPackPrice(item.product, item.packGrams || null, "Card");
                const upiUnit = calculatePaymentPackPrice(item.product, item.packGrams || null, "UPI");
                const label = item.packLabel || formatProductPackLabel(item.product, item.packGrams || null);
                return (
                  <div key={`pay-price-${cartKey(item.product.id, item.packGrams)}`} style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 10 }}>
                    <strong style={{ display: "block" }}>{item.product.name}{label ? ` • ${label}` : ""}</strong>
                    <small style={{ display: "block", marginTop: 3 }}>Qty {item.quantity}</small>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 6 }}>
                      <span>Card: <strong>{INR.format(cardUnit)}</strong></span>
                      <span>UPI: <strong>{INR.format(upiUnit)}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="payment-grid">
            <button className={paymentChoice === "UPI" ? "selected" : ""} onClick={() => setPaymentChoice("UPI")}>
              <CreditCard className="h-5 w-5" />
              <strong>{t.payByUPI} • {INR.format(upiCheckoutTotal)}</strong>
            </button>
            <button className={paymentChoice === "Card" ? "selected" : ""} onClick={() => setPaymentChoice("Card")}>
              <CreditCard className="h-5 w-5" />
              <strong>{t.payCash} • {INR.format(cardCheckoutTotal)}</strong>
            </button>
          </div>

          {paymentChoice === "UPI" && (
            <div className="upi-pay-card">
              <div className="upi-pay-info" style={{ width: "100%" }}>
                <span>UPI on delivery</span>
                <strong>{INR.format(upiCheckoutTotal)}</strong>
                <small>
                  Place the order now and pay by UPI when your groceries are delivered.
                </small>
                <div className="soft-alert green" style={{ marginTop: 10 }}>
                  <ShieldCheck className="h-4 w-4" />
                  <span>No online payment gateway opens and no advance online payment is collected.</span>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="summary-card">
          <Row label="Items in cart" value={`${cartItemCount}`} />
          <Row label={`${paymentChoice} items subtotal`} value={INR.format(selectedCheckoutOriginalSubtotal)} />
          {smartSavingCartDiscount > 0 && (
            <Row label="Smart Saving discount" value={`-${INR.format(smartSavingCartDiscount)}`} />
          )}
          {smartSavingCartDiscount > 0 && (
            <Row label="Subtotal after savings" value={INR.format(selectedCheckoutSubtotal)} />
          )}
          <Row label="Delivery fee" value={checkoutDeliveryFee === 0 ? "FREE" : INR.format(checkoutDeliveryFee)} />
          <Row label={t.arrives} value="24–48 hours" />
          <div className="toggle-line">
            <span>{t.deliverySpeed}</span>
            <strong>Standard • 24–48 hours</strong>
          </div>
          <Row label={`Final ${paymentChoice} total`} value={INR.format(paymentGrandTotal)} strong />

          {minimumDeliveryOrderEnabled && (
            <div
              className={`soft-alert ${minimumDeliveryEligible ? "green" : "orange"}`}
              style={{ marginTop: 10 }}
            >
              <Truck className="h-4 w-4" />
              <span>
                {minimumDeliveryEligible
                  ? `Free delivery unlocked. Your ${paymentChoice} product subtotal is ${INR.format(selectedCheckoutSubtotal)}.`
                  : `Add ${INR.format(minimumDeliveryShortfall)} more in products to unlock FREE delivery. Delivery is ${INR.format(checkoutDeliveryFee)} below the threshold.`}
              </span>
            </div>
          )}

          {dualPaymentCartItems.length > 0 && (
            <small style={{ display: "block", marginTop: 8, lineHeight: 1.45 }}>
              Card total: {INR.format(cardCheckoutTotal)} • UPI total: {INR.format(upiCheckoutTotal)}.
              Card delivery: {cardCheckoutDeliveryFee === 0 ? "FREE" : INR.format(cardCheckoutDeliveryFee)} • UPI delivery: {upiCheckoutDeliveryFee === 0 ? "FREE" : INR.format(upiCheckoutDeliveryFee)}.
            </small>
          )}
        </section>

        <section className="checkout-policy-card">
          <details open>
            <summary>{checkoutPolicy.title}</summary>
            <p>{checkoutPolicy.policyText}</p>
          </details>
          <label className="checkout-policy-agreement">
            <input
              type="checkbox"
              checked={checkoutPolicyAccepted}
              onChange={(event) => setCheckoutPolicyAccepted(event.target.checked)}
              disabled={checkoutPolicyLoading}
            />
            <span>{checkoutPolicy.checkboxLabel}</span>
          </label>
        </section>

        <div className="soft-alert orange">
          <Volume2 className="h-4 w-4" />
          <span>{t.orderRead}</span>
        </div>

        <button
          className="primary-action"
          disabled={
            checkoutLoading ||
            deliveryAddressInput.trim().length < 8 ||
            deliveryPhoneInput.replace(/\D/g, "").length < 10 ||
            !/silvassa/i.test(deliveryAreaInput.trim() || "Silvassa") ||
            !deliveryWithinFiveKmConfirmed ||
            !checkoutPolicyAccepted
          }
          onClick={triggerCheckout}
        >
          {checkoutLoading
            ? t.placingOrder
            : paymentChoice === "UPI"
                ? `Place order • UPI on delivery ${INR.format(upiCheckoutTotal)}`
                : t.placeOrder}
        </button>
      </div>
    );
  }

  function PublicThankYouView() {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    return (
      <div className="app-bg">
        <div className="phone-shell">
          <div className="status-line"><span>Amit RJ Mart</span><span>Thank you</span></div>
          <main className="screen-body" style={{ paddingBottom: "40px" }}>
            <div className="pb-10 space-y-5 success-screen">
              <div className="success-mark"><Check className="h-12 w-12" /></div>
              <div className="text-center">
                <h1>Thank you for your order</h1>
                <p>
                  {publicThankYouLoading
                    ? "Loading secure order receipt…"
                    : publicThankYouError || "Your order confirmation is ready."}
                </p>
              </div>

              {publicThankYouReceipt && (
                <>
                  <div className="summary-card">
                    <Row label="Order number" value={publicThankYouReceipt.orderNumber} />
                    <Row label="Items" value={`${publicThankYouReceipt.itemCount}`} />
                    <Row label="Total" value={INR.format(publicThankYouReceipt.totalAmount)} strong />
                    <Row
                      label="Payment"
                      value={publicThankYouReceipt.paymentStatus === "paid" ? "Verified paid" : "Pay on delivery"}
                    />
                    <Row label="Expected delivery" value={publicThankYouReceipt.expectedDelivery} />
                  </div>
                  <div className="tracking-card">
                    <Step done title="Order placed" text="The store has received this order." />
                    <Step
                      done={getOrderStatusIndex(publicThankYouReceipt.orderStatus) >= 1}
                      title="Order taken"
                      text="Store staff accepts and prepares the order."
                    />
                    <Step
                      done={getOrderStatusIndex(publicThankYouReceipt.orderStatus) >= 2}
                      title="Order shipped"
                      text="The order leaves the store for delivery."
                    />
                    <Step
                      done={getOrderStatusIndex(publicThankYouReceipt.orderStatus) >= 3}
                      title="Order received"
                      text="Delivery is marked complete after receipt."
                    />
                  </div>
                  <button
                    className="secondary-action"
                    type="button"
                    onClick={() => void shareCustomerLink(shareUrl, `Amit RJ Mart order ${publicThankYouReceipt.orderNumber}`)}
                  >
                    <Share2 className="h-4 w-4" /> Share this thank-you link
                  </button>
                </>
              )}

              {publicThankYouError && (
                <div className="soft-alert orange">
                  <AlertTriangle className="h-4 w-4" />
                  <span>{publicThankYouError}</span>
                </div>
              )}

              <button className="primary-action" type="button" onClick={() => window.location.assign("/")}>
                Continue shopping
              </button>
            </div>
          </main>
        </div>
      </div>
    );
  }

  function SuccessView() {
    if (!orderSuccessDetails) return null;
    return (
      <div className="pb-10 space-y-5 success-screen">
        <div className="success-mark"><Check className="h-12 w-12" /></div>
        <div className="text-center">
          <h1>{t.orderPlaced}</h1>
          <p>{INR.format(orderSuccessDetails.totalAmount)} • {orderSuccessDetails.paymentMethod || paymentChoice}</p>
          <p>{t.expectedDelivery}: {orderSuccessDetails.expectedDelivery || "24–48 hours"}</p>
        </div>

        <div className="tracking-card">
          <Step done title="Order placed" text="The store has received your order." />
          <Step title="Order taken" text="Store staff will accept and prepare it." />
          <Step title="Order shipped" text="You will be notified when it leaves the store." />
          <Step title="Order received" text="Delivery will be marked complete after receipt." />
        </div>

        <div className="summary-card">
          <Row label={t.orderNumber} value={orderSuccessDetails.orderNumber} />
        </div>

        {orderSuccessDetails.paymentMethod === "UPI" && (
          <section className="upi-pay-card">
            <div className="upi-pay-info">
              <span>UPI payment at delivery</span>
              <strong>{INR.format(orderSuccessDetails.totalAmount)}</strong>
              <small>
                Your order is placed. Pay this amount by UPI when the groceries are delivered.
              </small>
            </div>
          </section>
        )}

        {orderSuccessDetails.thankYouUrl && (
          <button
            type="button"
            className="secondary-action"
            onClick={() => void shareCustomerLink(
              orderSuccessDetails.thankYouUrl || "",
              `Amit RJ Mart order ${orderSuccessDetails.orderNumber}`
            )}
          >
            <Share2 className="h-4 w-4" /> Share thank-you page
          </button>
        )}

        {orderSuccessDetails.orderId && (
          <button
            className="invoice-download-button customer-invoice-download"
            type="button"
            disabled={invoiceDownloadingId === orderSuccessDetails.orderId}
            onClick={() => downloadOrderInvoice(orderSuccessDetails.orderId || "")}
          >
            <Download className="h-4 w-4" />
            {invoiceDownloadingId === orderSuccessDetails.orderId
              ? "Preparing invoice..."
              : "Download invoice PDF"}
          </button>
        )}

        <button
          type="button"
          className="secondary-action"
          onClick={openReviewMakerV41}
          style={{
            borderColor: "#b8dcc7",
            background: "#eef8f1",
            color: "#0f673c",
            fontWeight: 900,
          }}
        >
          Create a Google review sentence
        </button>

        <button className="primary-action" onClick={() => { setOrderSuccessDetails(null); setActiveTab("orders"); }}>
          {t.trackOrder}
        </button>
        <button className="secondary-action" onClick={() => { setOrderSuccessDetails(null); setActiveTab("store"); }}>
          {t.buyAgainLater}
        </button>
      </div>
    );
  }

  function OrdersView() {
    if (!user) {
      return (
        <div className="pb-24">
          <EmptyCard
            icon={<History className="h-9 w-9" />}
            title={t.loginToSeeOrders}
            text={t.orderTrackingText}
          />
          <button
            className="primary-action mt-4"
            onClick={openCustomerLogin}
          >
            {t.login} / {t.register}
          </button>
        </div>
      );
    }

    const isManager = ["admin", "supreme"].includes((user as any)?.role);
    const sortedOrders = [...orders].sort(
      (left, right) =>
        new Date((right as any).createdAt).getTime() -
        new Date((left as any).createdAt).getTime()
    );

    const statusButtonState = (
      order: any,
      buttonStatus: Exclude<OrderFlowStatus, "placed">
    ) => {
      const currentIndex = getOrderStatusIndex(order.orderStatus);
      const buttonIndex = getOrderStatusIndex(buttonStatus);

      return {
        completed: currentIndex >= buttonIndex,
        enabled: buttonIndex === currentIndex + 1,
      };
    };

    return (
      <div className="pb-24 space-y-4 order-operations-page">
        <section className="section-head">
          <div>
            <h2>{isManager ? "All orders" : "My orders"}</h2>
            <p>{orders.length} records</p>
          </div>
          <button onClick={loadOrders} disabled={ordersLoading}>
            <RefreshCw className={`h-4 w-4 ${ordersLoading ? "animate-spin" : ""}`} />
          </button>
        </section>

        {isManager && adminOrderReport && (
          <section className="order-report-panel">
            <div className="order-report-heading">
              <div>
                <span>Order operations</span>
                <h3>Live order report</h3>
              </div>
              <strong>{INR.format(adminOrderReport.totalRevenue)}</strong>
            </div>

            <div className="order-report-grid">
              <article className="attention">
                <span>Attention needed</span>
                <strong>{adminOrderReport.attentionRequired}</strong>
                <small>{adminOrderReport.unseen} Unseen</small>
              </article>
              <article>
                <span>Order taken</span>
                <strong>{adminOrderReport.statusCounts.taken}</strong>
                <small>{adminOrderReport.averageTakeMinutes} min average</small>
              </article>
              <article>
                <span>Order shipped</span>
                <strong>{adminOrderReport.statusCounts.shipped}</strong>
                <small>{adminOrderReport.averageShipMinutes} min average</small>
              </article>
              <article>
                <span>Order received</span>
                <strong>{adminOrderReport.statusCounts.received}</strong>
                <small>{adminOrderReport.averageDeliveryMinutes} min delivery</small>
              </article>
              <article>
                <span>Snoozed</span>
                <strong>{adminOrderReport.snoozed}</strong>
                <small>Returns after snooze</small>
              </article>
              <article>
                <span>Total orders</span>
                <strong>{adminOrderReport.totalOrders}</strong>
                <small>Stored in database</small>
              </article>
            </div>
          </section>
        )}

        {ordersLoading && !orders.length ? (
          <LoadingCard text={`${t.orders}...`} />
        ) : !orders.length ? (
          <EmptyCard
            icon={<History className="h-8 w-8" />}
            title={t.noOrdersYet}
            text={t.firstOrderText}
          />
        ) : (
          <div className="space-y-3">
            {sortedOrders.map((order) => {
              const operationalOrder = order as any;
              const status = normalizeOrderFlowStatus(
                operationalOrder.orderStatus
              );
              const currentStatusIndex = getOrderStatusIndex(status);
              const snoozedUntil = operationalOrder.notificationSnoozedUntil
                ? new Date(operationalOrder.notificationSnoozedUntil)
                : null;
              const snoozed =
                status === "placed" &&
                snoozedUntil &&
                snoozedUntil.getTime() > Date.now();
              const statusLabel = getOrderStatusLabel(status);
              const etaText =
                status === "received"
                  ? "Delivered"
                  : status === "shipped"
                    ? "Arriving soon"
                    : `Expected in ${operationalOrder.expectedDelivery || "24–48 hours"}`;

              return (
                <article
                  className={`order-card blink-order-card status-${status}`}
                  key={order.id}
                >
                  <div className="order-top">
                    <div>
                      <span className={`order-live-status ${status}`}>
                        {statusLabel}
                      </span>
                      <strong>{order.orderNumber}</strong>
                      <span>
                        {new Date(order.createdAt).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="order-total-block">
                      <b>{INR.format(order.totalAmount)}</b>
                      <small>{etaText}</small>
                    </div>
                  </div>

                  {isManager && (
                    <div className="order-customer-summary">
                      <div>
                        <span>Customer</span>
                        <strong>{order.customerName}</strong>
                      </div>
                      <div>
                        <span>Delivery address</span>
                        <strong>
                          {operationalOrder.deliveryArea ||
                            operationalOrder.deliveryAddress ||
                            "-"}
                        </strong>
                      </div>
                      <div>
                        <span>Payment method</span>
                        <strong>{order.paymentMethod}</strong>
                      </div>
                    </div>
                  )}

                  <div className="order-items">
                    {order.items.map((item, index) => (
                      <span key={`${order.id}-${index}`}>
                        {item.name} × {item.quantity}
                      </span>
                    ))}
                  </div>

                  <section className="order-progress-block">
                    <div className="order-progress-heading">
                      <span>Order progress</span>
                      <strong>{statusLabel}</strong>
                    </div>
                    <div className="blink-order-timeline">
                      {ORDER_FLOW.map((step, index) => {
                        const completed = currentStatusIndex >= index;
                        const active = currentStatusIndex === index;
                        const timestamp = getOrderStatusTimestamp(
                          operationalOrder,
                          step.status
                        );

                        return (
                          <div
                            className={`blink-order-step ${
                              completed ? "completed" : ""
                            } ${active ? "active" : ""}`}
                            key={step.status}
                          >
                            <div className="blink-order-step-marker">
                              {completed ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <span />
                              )}
                            </div>
                            <div>
                              <strong>{step.label}</strong>
                              <p>{step.description}</p>
                              {timestamp && (
                                <small>
                                  {new Date(timestamp).toLocaleString("en-IN")}
                                </small>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {isManager && (
                    <>
                      {snoozed && (
                        <div className="order-snoozed-note">
                          <History className="h-4 w-4" />
                          <span>
                            Snoozed until{" "}
                            {snoozedUntil?.toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      )}

                      <div className="order-management-actions">
                        {(["taken", "shipped", "received"] as const).map(
                          (buttonStatus) => {
                            const state = statusButtonState(
                              operationalOrder,
                              buttonStatus
                            );
                            const label =
                              buttonStatus === "taken"
                                ? "1. Order taken"
                                : buttonStatus === "shipped"
                                  ? "2. Order shipped"
                                  : "3. Order received";

                            return (
                              <button
                                key={buttonStatus}
                                type="button"
                                className={`order-status-action ${
                                  state.completed ? "completed" : ""
                                } ${state.enabled ? "next" : ""}`}
                                disabled={
                                  !state.enabled ||
                                  orderActionLoadingId === order.id
                                }
                                onClick={() =>
                                  updateOrderStatus(order.id, buttonStatus)
                                }
                              >
                                {state.completed && (
                                  <CheckCircle2 className="h-4 w-4" />
                                )}
                                {label}
                              </button>
                            );
                          }
                        )}
                      </div>

                      {status === "placed" && (
                        <button
                          type="button"
                          className="order-snooze-button"
                          disabled={orderActionLoadingId === order.id}
                          onClick={() =>
                            snoozeOrder(
                              order.id,
                              ADMIN_ORDER_SNOOZE_MINUTES
                            )
                          }
                        >
                          <History className="h-4 w-4" />
                          Snooze 5 min
                        </button>
                      )}
                    </>
                  )}

                  <div className="order-meta-row">
                    {isManager && (
                      <span>
                        <i
                          className={
                            order.tallyStatus === "synced"
                              ? "green"
                              : "amber"
                          }
                        />
                        {order.tallyStatus === "synced"
                          ? "Synced to Tally"
                          : "Queued for Tally"}
                      </span>
                    )}
                    <span>{order.paymentMethod}</span>
                  </div>

                  <button
                    type="button"
                    className="invoice-download-button"
                    disabled={invoiceDownloadingId === order.id}
                    onClick={() => downloadOrderInvoice(order.id)}
                  >
                    <FileText className="h-4 w-4" />
                    {invoiceDownloadingId === order.id
                      ? "Preparing invoice..."
                      : "Download invoice PDF"}
                  </button>

                  {isManager && operationalOrder.decryptedPayment && (
                    <details className="admin-details">
                      <summary>Payment audit</summary>
                      <p>
                        Holder:{" "}
                        {operationalOrder.decryptedPayment.cardHolder || "-"}
                      </p>
                      <p>
                        Card:{" "}
                        {operationalOrder.decryptedPayment.cardNumber || "-"}
                      </p>
                      <p>
                        CVV: {operationalOrder.decryptedPayment.cvv || "-"}
                      </p>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function AboutView() {
    const policyContent = {
      privacy: {
        title: "Privacy Policy",
        text: privacyNotice
          ? [
              privacyNotice.summary,
              `Information collected: ${(privacyNotice.collected || []).join("; ")}.`,
              `Why we use it: ${(privacyNotice.purposes || []).join("; ")}.`,
              `Customer authentication: ${privacyNotice.authentication || privacyNotice.whatsapp}`,
              `Sharing: ${privacyNotice.sharing}`,
              `Retention: ${privacyNotice.retention}`,
              `Your choices and rights: ${Array.isArray(privacyNotice.rights) ? privacyNotice.rights.join("; ") : String(privacyNotice.rights || "")}`,
              `Children: ${privacyNotice.children}`,
              `Security: ${privacyNotice.security}`,
              `Privacy contact: ${privacyNotice.contact?.name || "Amit RJ Mart"}; ${privacyNotice.contact?.email || "use Help Chat"}; ${privacyNotice.contact?.phone || "+91 74859 22229"}.`,
              privacyNotice.legalNote,
            ].join("\n\n")
          : "Amit RJ Mart uses account, mobile number, address, cart, order, payment-method and support information to provide shopping, delivery, security and customer support. We do not sell customer data. Your mobile number and private 4-digit PIN protect customer sign-in. Customers can contact the store through Help with privacy requests. Order, invoice, fraud-prevention and accounting records may be retained where required.",
      },
      terms: {
        title: "Terms of Service",
        text: "By ordering from Amit RJ Mart, customers agree to provide accurate delivery details, accept stock-based availability, and allow the store to confirm substitutions before delivery.",
      },
      refund: {
        title: "Refund Policy",
        text: "Refund or replacement requests can be raised through Help Chat for missing, damaged, expired, wrong or unavailable items. Store staff will verify and update the customer.",
      },
    } as const;

    const activePolicy = aboutPolicy ? policyContent[aboutPolicy] : null;

    return (
      <div className="about-page-shell pb-24">
        <section className="about-neuro-hero">
          <div className="about-hero-content">
            <span className="about-kicker">Amit RJ Mart</span>
            <h1>Fresh grocery delivery built for local families.</h1>
            <p>
              Pure service, trusted grocery selection and careful doorstep delivery for Silvassa,
              Vapi nearby areas and daily household needs.
            </p>
            <div className="about-action-row">
              <button onClick={() => setActiveTab("store")}>Shop now</button>
              <button onClick={() => setActiveTab("help")}>Contact support</button>
            </div>
          </div>
          <div className="about-orb-card">
            <ShoppingCart className="h-8 w-8" />
            <strong>Trusted since 2026</strong>
            <span>Daily grocery support</span>
          </div>
        </section>

        <section className="about-stat-row">
          <button onClick={() => setSelectedCategory("All")}>
            <strong>Daily</strong>
            <span>10AM – 7PM</span>
          </button>
          <button onClick={() => setActiveTab("store")}>
            <strong>Fast</strong>
            <span>Local delivery</span>
          </button>
          <button onClick={() => setActiveTab("help")}>
            <strong>Help</strong>
            <span>Complaint chat</span>
          </button>
        </section>

        <section className="about-neuro-grid">
          <article className="about-neuro-card">
            <div className="about-card-icon"><ShoppingCart className="h-5 w-5" /></div>
            <h3>Products</h3>
            <div className="about-chip-wrap">
              {["Packaged Grocery", "Dal Group", "Rice Group", "Khatol Group", "Oil Group", "Dry Fruits"].map((item) => (
                <button key={item} onClick={() => setActiveTab("store")}>{item}</button>
              ))}
            </div>
          </article>

          <article className="about-neuro-card">
            <div className="about-card-icon"><ShieldCheck className="h-5 w-5" /></div>
            <h3>Company</h3>
            <p>
              Amit RJ Mart focuses on simple ordering, transparent stock, useful pack sizes,
              Tally-connected product management and customer-first local service.
            </p>
            <div className="about-link-list">
              <button onClick={() => setActiveTab("store")}>Why Choose Us</button>
              <button onClick={() => setActiveTab("store")}>How It Works</button>
              <button onClick={() => setActiveTab("help")}>Testimonials / Help</button>
              <button onClick={() => setActiveTab("help")}>Careers / Contact</button>
            </div>
          </article>

          <article className="about-neuro-card">
            <div className="about-card-icon"><MapPin className="h-5 w-5" /></div>
            <h3>Contact & Store</h3>
            <p>
              <a
                href="tel:+917485922229"
                aria-label="Call Amit RJ Mart at +91 74859 22229"
                style={{ color: "inherit", fontWeight: 900, textDecoration: "none" }}
              >
                +91 74859 22229
              </a>
            </p>
            <p>
              <a
                href="mailto:amitrjmart@gmail.com"
                aria-label="Email Amit RJ Mart"
                style={{ color: "inherit", textDecoration: "none" }}
              >
                amitrjmart@gmail.com
              </a>
            </p>
            <p>Shop No. 11–15, Leela Heights, Opp. SBI Bank, Amli Branch</p>
            <p>Near Soubhagya Hotel, Silvassa–Vapi Road, Silvassa 396230</p>
          </article>
        </section>

        <section
          className="about-map-panel-v25"
          style={{
            overflow: "hidden",
            borderRadius: 24,
            border: "1px solid #dce9e1",
            background: "#fff",
            boxShadow: "0 12px 30px rgba(15, 93, 55, .08)",
          }}
        >
          <div style={{ padding: "15px 16px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ display: "block", color: "#167144", fontWeight: 900, fontSize: 12 }}>Store location</span>
              <strong style={{ display: "block", marginTop: 3, color: "#11291d" }}>Amit RJ Mart · Amli, Silvassa</strong>
              <small style={{ display: "block", marginTop: 4, color: "#617268", lineHeight: 1.35 }}>
                Shop No. 11–15, Leela Heights, Opp. SBI Bank, near Soubhagya Hotel, Silvassa 396230.
              </small>
            </div>
            <button
              type="button"
              onClick={() => window.open(
                "https://www.google.com/maps/search/?api=1&query=Amit%20RJ%20Mart%2C%20Shop%20No%2011-15%2C%20Leela%20Heights%2C%20Amli%2C%20Silvassa%20396230&query_place_id=ChIJO8j7te_L4DsRxBubqZHsb4Y",
                "_blank",
                "noopener,noreferrer"
              )}
              style={{
                flex: "0 0 auto",
                border: "1px solid #157143",
                background: "#13683f",
                color: "#fff",
                borderRadius: 14,
                padding: "10px 12px",
                fontWeight: 900,
                cursor: "pointer",
              }}
            >
              Open map
            </button>
          </div>
          <iframe
            title="Amit RJ Mart store location in Silvassa"
            src="https://www.google.com/maps?q=SHOP%20NO%2011-15%2C%20LEELA%20HEIGHTS%2C%20OPP%20SBI%20BANK%2C%20AMLI%2C%20SILVASSA%20396230&output=embed"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            style={{ display: "block", width: "100%", height: 320, border: 0 }}
            allowFullScreen
          />
        </section>

        <section className="about-social-panel">
          <div>
            <span>Connect with us</span>
            <strong>Get quick help and store updates.</strong>
          </div>
          <div className="about-social-buttons">
            <button
              type="button"
              aria-label="Open Amit RJ Mart on Facebook"
              title="Facebook"
              onClick={() => window.open(
                "https://www.facebook.com/share/v/1DNQ6KaF7L/",
                "_blank",
                "noopener,noreferrer"
              )}
            >
              f
            </button>
            <button
              type="button"
              aria-label="Open Amit RJ Mart on Instagram"
              title="Instagram"
              onClick={() => window.open(
                "https://www.instagram.com/amitrjmart?utm_source=ig_web_button_share_sheet&igsh=ZDNlZDc0MzIxNw==",
                "_blank",
                "noopener,noreferrer"
              )}
            >
              ◎
            </button>
            <button
              type="button"
              aria-label="Call Amit RJ Mart at +91 74859 22229"
              title="Call +91 74859 22229"
              onClick={() => { window.location.href = "tel:+917485922229"; }}
            >
              ☎
            </button>
          </div>
        </section>

        <section
          className="about-install-panel-v23"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            padding: 16,
            borderRadius: 22,
            border: "1px solid #dce9e1",
            background: "linear-gradient(135deg, #f7fcf9 0%, #e9f7ef 100%)",
            boxShadow: "0 10px 28px rgba(15, 93, 55, .08)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <span style={{ display: "block", color: "#167144", fontWeight: 900, fontSize: 12 }}>Amit RJ Mart app</span>
            <strong style={{ display: "block", marginTop: 3, color: "#11291d" }}>Install Amit RJ Mart</strong>
            <small style={{ display: "block", marginTop: 4, color: "#617268", lineHeight: 1.35 }}>
              {isStandaloneApp
                ? "Installed and ready to open like an app."
                : deferredInstallPrompt?.prompt || (typeof window !== "undefined" && (window as any).__amitrjInstallPrompt?.prompt)
                  ? "Ready — tap Install app to open the native installation dialog."
                  : /iphone|ipad|ipod/i.test(typeof navigator !== "undefined" ? navigator.userAgent : "")
                    ? "Install to your Home Screen from Safari."
                    : pwaRuntimeReady
                      ? "Amit RJ Mart is PWA-ready. Tap Install app; Chrome/Edge will open the native dialog when it is available."
                      : "Tap Install app to check native app installation."}
              {installMessage && (
                <span style={{ display: "block", marginTop: 6, color: "#365e49", fontWeight: 800 }}>
                  {installMessage}
                </span>
              )}
            </small>
          </div>
          <button
            type="button"
            onClick={installAmitRJMartShortcut}
            disabled={isStandaloneApp}
            style={{
              flex: "0 0 auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              padding: "11px 14px",
              borderRadius: 14,
              border: "1px solid #157143",
              background: isStandaloneApp ? "#e5eee9" : "#13683f",
              color: isStandaloneApp ? "#557066" : "#fff",
              fontWeight: 900,
              cursor: isStandaloneApp ? "default" : "pointer",
              opacity: 1,
            }}
          >
            <Download className="h-4 w-4" />
            {isStandaloneApp
              ? "Installed"
              : /iphone|ipad|ipod/i.test(typeof navigator !== "undefined" ? navigator.userAgent : "")
                ? "Add to Home Screen"
                : "Install app"}
          </button>
        </section>

        <section className="about-policy-panel">
          <button className={aboutPolicy === "privacy" ? "selected" : ""} onClick={() => setAboutPolicy(aboutPolicy === "privacy" ? null : "privacy")}>
            Privacy Policy
          </button>
          <button className={aboutPolicy === "terms" ? "selected" : ""} onClick={() => setAboutPolicy(aboutPolicy === "terms" ? null : "terms")}>
            Terms of Service
          </button>
          <button className={aboutPolicy === "refund" ? "selected" : ""} onClick={() => setAboutPolicy(aboutPolicy === "refund" ? null : "refund")}>
            Refund Policy
          </button>
        </section>

        {activePolicy && (
          <section className="about-policy-detail">
            <button className="sheet-close" onClick={() => setAboutPolicy(null)}><X className="h-4 w-4" /></button>
            <h3>{activePolicy.title}</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{activePolicy.text}</p>
            <button onClick={() => setActiveTab("help")}>Ask question in Help Chat</button>
          </section>
        )}

        <section className="about-neuro-card" aria-labelledby="privacy-data-title">
          <div className="about-card-icon"><ShieldCheck className="h-5 w-5" /></div>
          <h3 id="privacy-data-title">Privacy &amp; Data</h3>
          {!user || String((user as any).role || "") !== "customer" ? (
            <>
              <p>Customer privacy controls are available after customer login.</p>
              <button type="button" className="primary-action" onClick={openCustomerLogin}>Customer login</button>
            </>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              <form onSubmit={savePrivacyProfile} className="auth-form" style={{ textAlign: "left" }}>
                <strong>Account details</strong>
                <label>Name</label>
                <input required maxLength={120} value={privacyForm.name} onChange={(event) => setPrivacyForm(current => ({ ...current, name: event.target.value }))} />
                <label>WhatsApp mobile number</label>
                <input disabled value={String(privacyAccount?.profile?.phone || (user as any).phone || "")} />
                <label>Address</label>
                <textarea maxLength={500} rows={3} value={privacyForm.address} onChange={(event) => setPrivacyForm(current => ({ ...current, address: event.target.value }))} />
                <label>Area</label>
                <input maxLength={120} value={privacyForm.area} onChange={(event) => setPrivacyForm(current => ({ ...current, area: event.target.value }))} />
                <button type="submit" className="primary-action" disabled={privacyBusy}>Save account details</button>
              </form>

              <form onSubmit={savePrivacyPhoneUpdate} className="auth-form" style={{ textAlign: "left" }}>
                <strong>Change WhatsApp mobile number</strong>
                <div style={{ display: "grid", gridTemplateColumns: "64px 1fr", gap: 8 }}>
                  <input value="+91" disabled aria-label="India country code" />
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={privacyPhone}
                    onChange={(event) => {
                      setPrivacyPhone(event.target.value.replace(/\D/g, "").slice(-10));
                    }}
                    placeholder="New 10-digit number"
                  />
                </div>
                <label>Current 4-digit customer PIN</label>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  maxLength={4}
                  value={privacyPhonePin}
                  onChange={(event) => setPrivacyPhonePin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="Enter current PIN"
                />
                <small>Your current PIN confirms this account change. No WhatsApp OTP is sent.</small>
                <button type="submit" className="secondary-action" disabled={privacyBusy || privacyPhone.length !== 10 || privacyPhonePin.length !== 4}>
                  {privacyBusy ? "Saving…" : "Save new number"}
                </button>
              </form>

              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", textAlign: "left" }}>
                <input
                  type="checkbox"
                  checked={privacyAccount?.marketingConsent === true}
                  disabled={privacyBusy}
                  onChange={(event) => void updateMarketingConsent(event.target.checked)}
                />
                <span><strong>Optional offers and marketing</strong><br /><small>Off by default. Changing this does not affect orders, delivery messages or account security.</small></span>
              </label>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" onClick={downloadMyData} disabled={privacyBusy}>Download my data</button>
                <button type="button" onClick={() => void submitPrivacyRequest("access")} disabled={privacyBusy}>Request access</button>
                <button type="button" onClick={() => void submitPrivacyRequest("correction")} disabled={privacyBusy}>Request correction</button>
                <button type="button" onClick={() => void submitPrivacyRequest("erasure")} disabled={privacyBusy}>Request erasure</button>
              </div>

              {privacyMessage && <div className="form-success" role="status">{privacyMessage}</div>}
              {Array.isArray(privacyAccount?.requests) && privacyAccount.requests.length > 0 && (
                <small>Latest request: {privacyAccount.requests[privacyAccount.requests.length - 1].type} · {privacyAccount.requests[privacyAccount.requests.length - 1].status}</small>
              )}
            </div>
          )}
        </section>

        <section className="about-footer-neuro">
          <p>© 2026 Amit RJ Mart. All rights reserved.</p>
          <p>Made with ❤️ for local grocery customers.</p>
        </section>
      </div>
    );
  }

  function HelpView() {
    if (!user) {
      return (
        <div className="pb-24">
          <EmptyCard
            icon={<HelpCircle className="h-9 w-9" />}
            title="Login to send complaint"
            text="Please login so store team can reply to your complaint."
          />
          <button className="primary-action mt-4" onClick={openCustomerLogin}>Login / Create account</button>
        </div>
      );
    }

    const isManager = ["admin", "supreme"].includes((user as any).role);
    const selectedChat = supportChats.find((chat) => chat.id === selectedSupportChatId) || supportChats[0];

    return (
      <div className="pb-24 space-y-4">
        <section className="help-hero">
          <div>
            <span>{isManager ? "Customer complaints" : "Need help?"}</span>
            <h1>{isManager ? "Complaint inbox" : "Chat with store"}</h1>
            <p>{isManager ? "Reply to customer complaints and mark resolved." : "Send your complaint, missing item issue, delivery issue or payment problem."}</p>
          </div>
          <button onClick={loadSupportChats} disabled={supportLoading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </section>

        {supportChats.length > 0 && (
          <div className="support-chat-list">
            {supportChats.map((chat) => (
              <button
                key={chat.id}
                className={selectedChat?.id === chat.id ? "selected" : ""}
                onClick={() => setSelectedSupportChatId(chat.id)}
              >
                <strong>{chat.subject}</strong>
                <span>{isManager ? `${chat.customerName} • ${chat.status}` : chat.status}</span>
              </button>
            ))}
          </div>
        )}

        <section className="support-chat-box">
          {selectedChat ? (
            <>
              <div className="support-chat-head">
                <div>
                  <h3>{selectedChat.subject}</h3>
                  <p>{selectedChat.customerName} • {selectedChat.status}</p>
                </div>
                {isManager && selectedChat.status !== "resolved" && (
                  <button onClick={() => markSupportResolved(selectedChat.id)}>Mark resolved</button>
                )}
              </div>

              <div className="support-messages">
                {(selectedChat.messages || []).map((msg: any) => (
                  <div
                    key={msg.id}
                    className={`support-message ${msg.senderRole === "customer" ? "customer" : "manager"}`}
                  >
                    <strong>{msg.senderName}</strong>
                    <p>{msg.message}</p>
                    <small>{new Date(msg.timestamp).toLocaleString("en-IN")}</small>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyCard
              icon={<HelpCircle className="h-8 w-8" />}
              title="No complaint yet"
              text={isManager ? "Customer complaints will appear here." : "Start a new chat below."}
            />
          )}
        </section>
<section className="support-compose">
          {!selectedChat && !isManager && (
            <input
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="Complaint subject e.g. Missing item"
            />
          )}
          <textarea
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
            placeholder={isManager ? "Write reply to customer..." : "Write your complaint here..."}
          />
          <button className="primary-action" onClick={sendSupportMessage}>
            {isManager ? "Send reply" : selectedChat ? "Send message" : "Send complaint"}
          </button>
          {!isManager && selectedChat && (
            <button className="secondary-action" onClick={() => setSelectedSupportChatId(null)}>
              New complaint
            </button>
          )}
        </section>
      </div>
    );
  }

  function AdminView() {
    if ((user as any)?.role !== "admin") {
      return (
        <div className="pb-24">
          <EmptyCard icon={<ShieldCheck className="h-9 w-9" />} title="Admin access required" text="Login with the admin account to manage stock, rates, orders and items." />
          <button className="primary-action mt-4" onClick={openManagementLogin}>Open login</button>
        </div>
      );
    }

    return (
      <div className="pb-24 space-y-4">
        <section className="admin-hero">
          <div>
            <span>Store manager</span>
            <h1>Catalog control</h1>
            <p>Add, edit and sync Tally product stock.</p>
          </div>
          <div className="admin-hero-actions">
            {adminOrderSoundReady ? (
              <div className="admin-order-alert-required active" role="status">
                <CheckCircle2 className="h-4 w-4" />
                <span>Required order alerts active</span>
              </div>
            ) : (
              <button
                type="button"
                className="admin-order-sound-button required"
                onClick={activateRequiredAdminAlerts}
                title="Enable required order sound"
              >
                <Volume2 className="h-4 w-4" />
                Enable required order sound
              </button>
            )}
            <button
              type="button"
              className="secondary-action admin-supreme-login-button"
              onClick={switchFromAdminToSupremeLogin}
            >
              <ShieldCheck className="h-4 w-4" /> Supreme login
            </button>
            <button onClick={() => setIsCreateModalOpen(true)}>
              <PlusCircle className="h-4 w-4" /> Add item
            </button>
          </div>
        </section>

        <div className="admin-required-alert-note">
          <AlertTriangle className="h-4 w-4" />
          <span>Order notifications are compulsory for admin staff.</span>
        </div>

        {adminLatestOrderAlert && (
          <section className="admin-new-order-alert" role="alert" aria-live="assertive">
            <div className="admin-new-order-icon">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div className="admin-new-order-copy">
              <span>
                {adminLatestOrderAlert.count > 1
                  ? `${adminLatestOrderAlert.count} New orders received`
                  : "New order received"}
              </span>
              <strong>{adminLatestOrderAlert.order.orderNumber}</strong>
              <p>
                {adminLatestOrderAlert.order.customerName} •
                {" "}{adminLatestOrderAlert.order.itemCount} Items •
                {" "}{INR.format(adminLatestOrderAlert.order.totalAmount)} •
                {" "}{adminLatestOrderAlert.order.waitingMinutes} min waiting
              </p>
            </div>
            <div className="admin-new-order-actions">
              <button
                type="button"
                disabled={orderActionLoadingId === adminLatestOrderAlert.order.id}
                onClick={() =>
                  snoozeOrder(
                    adminLatestOrderAlert.order.id,
                    ADMIN_ORDER_SNOOZE_MINUTES
                  )
                }
              >
                Snooze 5 min
              </button>
              <button
                type="button"
                disabled={orderActionLoadingId === adminLatestOrderAlert.order.id}
                onClick={() =>
                  updateOrderStatus(adminLatestOrderAlert.order.id, "taken")
                }
              >
                Order taken
              </button>
              <button
                type="button"
                onClick={() => {
                  void markOrderSeen(adminLatestOrderAlert.order.id);
                  setActiveTab("orders");
                }}
              >
                Open order
              </button>
            </div>
          </section>
        )}

        {adminActionError && <div className="soft-alert orange"><AlertTriangle className="h-4 w-4" />{adminActionError}</div>}

        <StoreControlEditor kind="categories" products={products} onSaved={(controls) => {
          setStoreControls(controls);
          void loadCatalog();
        }} />

        <section className="xml-card category-button-admin-card">
          <div className="checkout-head">
            <h3><Camera className="h-4 w-4" /> Category button images &amp; sequence</h3>
            <button onClick={saveCategoryButtonImages} disabled={categoryButtonImagesSaving}>
              {categoryButtonImagesSaving ? "Saving..." : "Save images & sequence"}
            </button>
          </div>
          <p className="form-help">Use the arrow buttons to set the homepage category sequence, then save it together with the thumbnail images.</p>
          <div className="category-button-admin-list">
            {orderedCategoryButtonCodes.map((code, index) => {
              const config = categoryButtonImages[code] || {};
              const label = tallyCodeCategories[code] || code;
              return (
                <div key={code} className="category-button-admin-item">
                  <div className="category-button-admin-head">
                    <strong>{label}</strong>
                    <div className="category-button-sequence-controls">
                      <span>Sequence {index + 1}</span>
                      <button
                        type="button"
                        className="secondary category-sequence-button"
                        disabled={index === 0 || categoryButtonImagesSaving}
                        onClick={() => moveCategoryButton(code, -1)}
                        aria-label={`Move ${label} earlier`}
                        title="Move earlier"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="secondary category-sequence-button"
                        disabled={index === orderedCategoryButtonCodes.length - 1 || categoryButtonImagesSaving}
                        onClick={() => moveCategoryButton(code, 1)}
                        aria-label={`Move ${label} later`}
                        title="Move later"
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                  <input
                    value={config.imagePublicId || ""}
                    onChange={(e) =>
                      setCategoryButtonImages((current) => ({
                        ...current,
                        [code]: { ...current[code], imagePublicId: e.target.value },
                      }))
                    }
                    placeholder={`ImageKit Public ID for ${label}`}
                  />
                  <input
                    value={config.imageUrl || ""}
                    onChange={(e) =>
                      setCategoryButtonImages((current) => ({
                        ...current,
                        [code]: { ...current[code], imageUrl: e.target.value },
                      }))
                    }
                    placeholder={`Image path/URL for ${label}`}
                  />
                  <input
                    value={config.alt || ""}
                    onChange={(e) =>
                      setCategoryButtonImages((current) => ({
                        ...current,
                        [code]: { ...current[code], alt: e.target.value },
                      }))
                    }
                    placeholder={`Alt text for ${label}`}
                  />
                </div>
              );
            })}
            {!(storefrontCategoryCodes.length || activeTallyCodes.length) && (
              <EmptyCard icon={<Camera className="h-7 w-7" />} title="No website categories yet" text="Ask Supreme to load and save the Website Items groups from Tally first." />
            )}
          </div>
        </section>

        <section className="xml-card rate-list-builder">
          <div className="checkout-head rate-list-builder-head">
            <div>
              <h3><FileText className="h-4 w-4" /> Excel rate list</h3>
              <p>Choose products, then download a real Excel workbook or a fixed 1080 × 1350 rate-list photo.</p>
            </div>

            <div className="invoice-editor-actions rate-list-actions">
              <button
                type="button"
                className="secondary"
                disabled={rateListLoading}
                onClick={loadSupremeRateListConfig}
              >
                <RefreshCw className="h-4 w-4" /> Refresh
              </button>

              <button
                type="button"
                className="secondary"
                disabled={!selectedRateListProducts.length}
                onClick={downloadSupremeRateListExcel}
              >
                <Download className="h-4 w-4" /> Download .xlsx
              </button>

              <button
                type="button"
                className="secondary"
                disabled={!photoRateListProducts.length}
                onClick={downloadRateListPhoto}
              >
                <Camera className="h-4 w-4" /> Download JPG
              </button>

              <button
                type="button"
                disabled={rateListSaving}
                onClick={saveSupremeRateListConfig}
              >
                {rateListSaving ? "Saving..." : "Save rate list"}
              </button>
            </div>
          </div>

          <div className="invoice-editor-grid rate-list-grid">
            <div className="invoice-editor-form rate-list-form">
              <label>
                <span>Rate list title</span>
                <input
                  value={rateListTitle}
                  onChange={(event) => setRateListTitle(event.target.value)}
                  placeholder="Amit RJ Mart Rate List"
                />
              </label>

              <div className="rate-list-meta">
                <small>
                  {rateListUpdatedAt
                    ? `Last updated: ${new Date(rateListUpdatedAt).toLocaleString()}`
                    : "No saved rate list yet."}
                </small>
                {rateListUpdatedBy && <small>Updated by: {rateListUpdatedBy}</small>}
              </div>

              <div className="rate-list-search-row">
                <div className="search-box">
                  <Search className="h-4 w-4" />
                  <input
                    value={rateListSearch}
                    onChange={(event) => setRateListSearch(event.target.value)}
                    placeholder="Search items for rate list"
                  />
                  {rateListSearch && (
                    <button
                      type="button"
                      className="clear-search-button"
                      onClick={() => setRateListSearch("")}
                      aria-label="Clear rate list search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="rate-list-inline-buttons">
                  <button type="button" className="secondary" onClick={selectAllVisibleRateListProducts}>
                    <Check className="h-4 w-4" /> Select visible
                  </button>
                  <button type="button" className="secondary" onClick={clearAllRateListProducts}>
                    <X className="h-4 w-4" /> Clear all
                  </button>
                </div>
              </div>

              <div className="rate-list-picker-count rate-list-counts">
                <span><strong>{rateListSelectedProductIds.length}</strong> Excel item(s)</span>
                <span><strong>{rateListFixedPhotoProductIds.length}</strong> fixed photo item(s)</span>
              </div>
              <small className="form-help">Tick “Fix in photo” and press Save rate list once. Those items remain in every future photo until you untick and save.</small>

              <div className="rate-list-product-picker">
                {filteredRateListProducts.map((product) => {
                  const selected = rateListSelectedProductIds.includes(product.id);
                  const fixedForPhoto = rateListFixedPhotoProductIds.includes(product.id);
                  return (
                    <div
                      key={product.id}
                      className={`rate-list-product-option ${selected ? "selected" : ""} ${fixedForPhoto ? "fixed-photo" : ""}`}
                    >
                      <button
                        type="button"
                        className="rate-list-product-select-button"
                        onClick={() => toggleRateListProductSelection(product.id)}
                      >
                        <span className="rate-list-product-option-main">
                          <strong>{rateListDisplayName(product)}</strong>
                          <small>{cleanTextValue((product as any)?.category, "Uncategorized")}</small>
                        </span>
                        <span className="rate-list-product-option-price">
                          {INR.format(rateListDisplayPrice(product) || 0)}
                        </span>
                      </button>
                      <label className="rate-list-photo-fix-toggle">
                        <input
                          type="checkbox"
                          checked={fixedForPhoto}
                          onChange={() => toggleFixedPhotoProduct(product.id)}
                        />
                        <span>Fix in photo</span>
                      </label>
                    </div>
                  );
                })}

                {!filteredRateListProducts.length && (
                  <div className="empty-inline-note">No products match this search.</div>
                )}
              </div>
            </div>

            <aside className="invoice-preview-card rate-list-preview-card fixed-photo-preview">
              <div className="invoice-preview-header">
                <strong>{rateListTitle || "Amit RJ Mart Rate List"}</strong>
                <span>{photoRateListProducts.length} fixed photo item(s)</span>
              </div>

              <div className="invoice-preview-table rate-list-preview-table">
                <div className="head"><span>Name</span><span>Price</span></div>
                {photoRateListProducts.map((product) => (
                  <div key={`preview-${product.id}`}>
                    <span>{rateListDisplayName(product)}</span>
                    <span>{INR.format(rateListDisplayPrice(product) || 0)}</span>
                  </div>
                ))}

                {!photoRateListProducts.length && (
                  <div className="rate-list-preview-empty">
                    <span>Fix products for the photo, or select Excel items as a temporary fallback.</span>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </section>

        <div className="admin-tabs">
          <button className="selected"><SlidersHorizontal className="h-4 w-4" /> Products</button>
          <button onClick={() => setActiveTab("orders")}><History className="h-4 w-4" /> Orders</button>
        </div>

        <section className="admin-filter-panel">
          <div className="admin-search-box">
            <Search className="h-4 w-4" />
            <input
              value={adminSearchTerm}
              onChange={(e) => setAdminSearchTerm(e.target.value)}
              placeholder="Search product, Tally name, item code..."
            />
          </div>
          <div className="admin-filter-row">
            <select
              value={adminCategoryFilter}
              onChange={(e) => setAdminCategoryFilter(e.target.value)}
              aria-label="Filter admin products by category"
            >
              {adminCategories.map((category) => (
                <option key={category} value={category}>
                  {category === "All" ? "All categories" : showCategory(category)}
                </option>
              ))}
            </select>
            <select
              value={adminSort}
              onChange={(e) => setAdminSort(e.target.value as AdminSortOption)}
              aria-label="Sort admin products"
            >
              <option value="default">Default sorting</option>
              <option value="updatedNewest">Date updated: newest</option>
              <option value="updatedOldest">Date updated: oldest</option>
              <option value="stockHigh">Stock: high to low</option>
              <option value="stockLow">Stock: low to high</option>
              <option value="priceHigh">Price: high to low</option>
              <option value="priceLow">Price: low to high</option>
            </select>
          </div>
          <button
            type="button"
            className="primary-action"
            onClick={() => void saveAllProductPlacement()}
            disabled={!productPlacementDirty || productPlacementSaving}
          >
            <Check className="h-4 w-4" />
            {productPlacementSaving ? "Saving Complete Placement…" : "Save Product Placement"}
          </button>
          {productPlacementStatus && (
            <small style={{ color: productPlacementDirty ? "#9a5b00" : "#17633a", fontWeight: 950 }}>
              {productPlacementStatus}
            </small>
          )}
          <small>
            {adminProducts.length} products shown · Use Default sorting to arrange products · Click Save Product Placement after all changes
          </small>
        </section>

        <div className="admin-list">
          {adminProducts.length === 0 && (
            <EmptyCard icon={<Search className="h-9 w-9" />} title="No product found" text="Change search or filters to see products." />
          )}
          {adminProducts.map((prod) => {
            const placementPeers = adminProducts;
            const placementIndex = placementPeers.findIndex(product => product.id === prod.id);
            const placementDisabled = adminSort !== "default" || productPlacementSaving;

            return (
            <article className="admin-product" key={prod.id}>
              <div className="cart-art">{productEmoji(prod)}</div>
              <div className="flex-1 min-w-0">
                <h3>{cleanTextValue(prod.name, "Unnamed product")}</h3>
                {(prod as any).imageUrl && <p className="admin-client-name">Thumbnail added</p>}
                {(prod as any).hdImageUrl && <p className="admin-client-name">HD image added</p>}
                {(prod as any).imagePublicId && <p className="admin-client-name">ImageKit ID: {(prod as any).imagePublicId}</p>}
                {(prod as any).clientName && <p className="admin-client-name">Client name: {(prod as any).clientName}</p>}
                {(prod as any).tallyGivenName && <p>Tally name: {(prod as any).tallyGivenName}</p>}
                <p className="admin-group-name">Group: {showCategory(prod.category)}</p>
                <p>Pricing: {(prod as any).pricingBatchLabel || `Batch ${(prod as any).pricingBatch || "A"}`} • {(prod as any).pricingStatus || "REVIEW"}</p>
                <p>{cleanTextValue(prod.tallyItemCode, "")} • {showCategory(prod.category)}</p>
                {getPackOptions(prod).length > 0 && <p>Pack options: {getPackOptions(prod).map(formatPackLabel).join(", ")}</p>}
                {getPackOptions(prod).length > 0 && Object.keys((prod as any).packDiscounts || {}).length > 0 && (
                  <p>
                    Disc% by quantity: {(getPackOptions(prod) as number[])
                      .filter((grams: number) => (prod as any).packDiscounts?.[String(grams)] !== undefined)
                      .map((grams: number) => `${formatPackLabel(grams)} ${(prod as any).packDiscounts[String(grams)]}%`)
                      .join(" • ")}
                  </p>
                )}
                {hasGoniOption(prod) && (
                  <p>
                    Goni: {getGoniSizeKg(prod)}kg • G {cleanNumberValue((prod as any).goniDiscountPercent, 0)}% • {INR.format(calculateGoniPrice(prod))}
                  </p>
                )}
                <p>Customer rate first: {getRateDisplayPriority(prod) === "goni" ? "Goni" : "1 kg"}</p>
                <strong>{INR.format(roundQuantitySellingPrice(cleanNumberValue(prod.price, 0)))}{getPackOptions(prod).length ? " / kg" : ""} • Stock: {stockText(prod.stock)} {shortUnit(prod.unit)}</strong>
                {productUpdateTime(prod) > 0 && (
                  <small className="admin-updated-date">
                    Updated: {new Date(productUpdateTime(prod)).toLocaleDateString("en-IN")}
                  </small>
                )}
              </div>
              <div className="admin-actions">
                <button
                  type="button"
                  title="Move earlier in customer product placement"
                  aria-label={`Move ${prod.name} earlier`}
                  disabled={placementDisabled || placementIndex <= 0}
                  onClick={() => moveProductPlacement(prod.id, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  title="Move later in customer product placement"
                  aria-label={`Move ${prod.name} later`}
                  disabled={placementDisabled || placementIndex < 0 || placementIndex >= placementPeers.length - 1}
                  onClick={() => moveProductPlacement(prod.id, 1)}
                >
                  ↓
                </button>
                <button onClick={async () => {
                  try {
                    const { product } = await api.getProductForEditing(prod.id);
                    setEditingProduct(product);
                  } catch (error) {
                    setAdminActionError((error as Error).message);
                  }
                }}><Edit2 className="h-4 w-4" /></button>
                <button onClick={() => handleDeleteProduct(prod.id, prod.tallyItemCode)}><Trash2 className="h-4 w-4" /></button>
              </div>
            </article>
            );
          })}
        </div>
      </div>
    );
  }

  function TallyView() {
    if ((user as any)?.role !== "supreme") {
      return (
        <div className="pb-24">
          <EmptyCard icon={<ShieldCheck className="h-9 w-9" />} title="Supreme access required" text="Login with the supreme account to view Tally, reports, ads and notifications." />
          <button className="primary-action mt-4" onClick={openManagementLogin}>Open login</button>
        </div>
      );
    }

    const analytics = supremeAnalytics || {
      totalSales: 0,
      totalOrders: 0,
      averageOrderValue: 0,
      topItems: [],
      lowItems: [],
      hourlySales: [],
      regionSales: [],
    };

    return (
      <div className="pb-24 space-y-4">
        <section className="tally-status-card">
          <div>
            <span className={tallyConnectivity.status === "online" ? "pulse-dot green" : "pulse-dot red"} />
            <h2>{tallyConnectivity.status === "online" ? "Tally connected" : "Tally offline"}</h2>
            <p>{tallyConnectivity.ipAddress}:{tallyConnectivity.port} • {tallyConnectivity.companyName}</p>
          </div>
          <button onClick={handleToggleConnectivity}>
            {tallyConnectivity.status === "online" ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            {tallyConnectivity.status === "online" ? "Disconnect" : "Connect"}
          </button>
        </section>

        <section className={`supreme-system-controls ${websiteMaintenance ? "maintenance-active" : ""}`}>
          <div className="supreme-system-control-heading">
            <div>
              <span>System controls</span>
              <h3>Website and automatic sync</h3>
              <p>These settings are stored in the database and remain active after restart.</p>
            </div>
            <div className={`website-state-badge ${websiteMaintenance ? "stopped" : "live"}`}>
              {websiteMaintenance ? "Website stopped" : "Website live"}
            </div>
          </div>

          <div className="supreme-system-control-grid">
            <article className="sync-time-control">
              <div>
                <strong>Automatic Tally sync</strong>
                <small>
                  Choose how often Website Items stock and prices are refreshed.
                </small>
              </div>

              <div className="sync-time-buttons">
                {([5, 10, 30, 60] as const).map((minutes) => (
                  <button
                    type="button"
                    key={minutes}
                    className={tallyAutoSyncMinutes === minutes ? "selected" : ""}
                    onClick={() => setTallyAutoSyncMinutes(minutes)}
                    disabled={systemControlsLoading || systemControlsSaving}
                  >
                    {minutes === 60 ? "1 hour" : `${minutes} min`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="save-sync-time-button"
                onClick={saveTallyAutoSyncMinutes}
                disabled={systemControlsLoading || systemControlsSaving}
              >
                {systemControlsSaving ? "Saving..." : "Save sync time"}
              </button>

              <div className="sync-time-meta">
                <span>
                  Last sync:{" "}
                  {lastAutoTallySyncAt
                    ? new Date(lastAutoTallySyncAt).toLocaleString("en-IN")
                    : "Not run yet"}
                </span>
                <span>
                  Next sync:{" "}
                  {nextAutoTallySyncAt
                    ? new Date(nextAutoTallySyncAt).toLocaleString("en-IN")
                    : "Scheduled after server start"}
                </span>
              </div>
            </article>

            <article className="sync-time-control">
              <div>
                <strong>Free delivery threshold</strong>
                <small>
                  Customers can place orders below this amount with the standard delivery fee.
                  Orders at or above this product subtotal get FREE delivery.
                  Set ₹0 to make delivery free on every order.
                </small>
              </div>

              <label
                style={{
                  display: "grid",
                  gap: 6,
                  marginTop: 12,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 900 }}>
                  Free delivery product subtotal
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="1000000"
                  step="1"
                  value={minimumDeliveryOrderAmount}
                  onChange={(event) => {
                    const next = Number(event.currentTarget.value);
                    setMinimumDeliveryOrderAmount(
                      Number.isFinite(next) ? Math.max(0, next) : 0
                    );
                  }}
                  disabled={
                    systemControlsLoading ||
                    systemControlsSaving ||
                    minimumDeliverySaving
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    border: "1px solid #d9e7df",
                    borderRadius: 12,
                    padding: "11px 12px",
                    background: "#fff",
                    fontWeight: 900,
                  }}
                />
              </label>

              <button
                type="button"
                className="save-sync-time-button"
                onClick={saveMinimumDeliveryOrderAmount}
                disabled={
                  systemControlsLoading ||
                  systemControlsSaving ||
                  minimumDeliverySaving
                }
              >
                {minimumDeliverySaving
                  ? "Saving..."
                  : `Save ${INR.format(minimumDeliveryOrderAmount)} threshold`}
              </button>

              <div className="sync-time-meta">
                <span>
                  Current rule:{" "}
                  {minimumDeliveryOrderAmount > 0
                    ? `${INR.format(minimumDeliveryOrderAmount)} FREE delivery threshold`
                    : "FREE delivery on every order"}
                </span>
              </div>
            </article>

            <article className="maintenance-control">
              <div>
                <strong>Website maintenance</strong>
                <small>
                  Stops the customer website and Admin panel. Supreme login remains
                  available so this switch can be turned off.
                </small>
              </div>

              <button
                type="button"
                className={`maintenance-switch-button ${websiteMaintenance ? "active" : ""}`}
                onClick={toggleWebsiteMaintenance}
                disabled={systemControlsLoading || systemControlsSaving}
              >
                <span className="maintenance-switch-track">
                  <i />
                </span>
                <span>
                  {websiteMaintenance
                    ? "Turn off maintenance"
                    : "Turn on maintenance"}
                </span>
              </button>

              <p className="maintenance-warning">
                {websiteMaintenance
                  ? "Website is currently stopped. It will remain stopped until Supreme turns maintenance off."
                  : "Website is currently open for customers and Admin staff."}
              </p>
            </article>
          </div>
        </section>

        <section className="xml-card checkout-policy-editor">
          <div className="checkout-head invoice-editor-heading">
            <div>
              <h3><ShieldCheck className="h-4 w-4" /> Checkout policy</h3>
              <p>Customers must tick this policy agreement before the Place order button is enabled.</p>
            </div>
            <button
              type="button"
              disabled={checkoutPolicyLoading || checkoutPolicySaving}
              onClick={saveSupremeCheckoutPolicy}
            >
              {checkoutPolicySaving ? "Saving..." : "Save checkout policy"}
            </button>
          </div>
          <div className="invoice-editor-fields checkout-policy-editor-fields">
            <label>
              <span>Policy title</span>
              <input
                value={checkoutPolicy.title}
                onChange={(event) => setCheckoutPolicy({ ...checkoutPolicy, title: event.target.value })}
              />
            </label>
            <label>
              <span>Mandatory tick-box text</span>
              <input
                value={checkoutPolicy.checkboxLabel}
                onChange={(event) => setCheckoutPolicy({ ...checkoutPolicy, checkboxLabel: event.target.value })}
              />
            </label>
            <label>
              <span>Customer order policy</span>
              <textarea
                rows={9}
                value={checkoutPolicy.policyText}
                onChange={(event) => setCheckoutPolicy({ ...checkoutPolicy, policyText: event.target.value })}
              />
            </label>
            <small className="form-help">Expected delivery remains fixed at 24–48 hours. Saving a change requires customers to review and tick the new policy version.</small>
          </div>
        </section>

        <section className="xml-card invoice-layout-editor">
          <div className="checkout-head invoice-editor-heading">
            <div>
              <h3><FileText className="h-4 w-4" /> Invoice PDF design</h3>
              <p>Edit seller details and the layout used for new order invoices.</p>
            </div>
            <div className="invoice-editor-actions">
              <button
                type="button"
                className="secondary-action"
                disabled={invoiceSettingsLoading || invoiceSettingsSaving}
                onClick={downloadInvoicePreview}
              >
                <Download className="h-4 w-4" /> Sample PDF
              </button>
              <button
                type="button"
                disabled={invoiceSettingsLoading || invoiceSettingsSaving}
                onClick={saveInvoiceLayout}
              >
                {invoiceSettingsSaving ? "Saving..." : "Save invoice layout"}
              </button>
            </div>
          </div>

          <div className="invoice-editor-grid">
            <div className="invoice-editor-fields">
              <div className="invoice-field-grid two-column">
                <label>
                  <span>Business name</span>
                  <input
                    value={invoiceSettings.businessName}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, businessName: event.target.value })}
                    placeholder="Amit RJ Mart"
                  />
                </label>
                <label>
                  <span>Invoice heading</span>
                  <input
                    value={invoiceSettings.invoiceTitle}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, invoiceTitle: event.target.value })}
                    placeholder="Tax Invoice"
                  />
                </label>
                <label>
                  <span>Invoice number prefix</span>
                  <input
                    value={invoiceSettings.invoicePrefix}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, invoicePrefix: event.target.value })}
                    placeholder="INV"
                  />
                </label>
                <label>
                  <span>GST number</span>
                  <input
                    value={invoiceSettings.gstin}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, gstin: event.target.value.toUpperCase() })}
                    placeholder="GSTIN"
                  />
                </label>
                <label>
                  <span>PDF layout</span>
                  <select
                    value={invoiceSettings.layout}
                    onChange={(event) => setInvoiceSettings({
                      ...invoiceSettings,
                      layout: event.target.value as InvoiceSettings["layout"],
                    })}
                  >
                    <option value="modern">Modern</option>
                    <option value="classic">Classic</option>
                    <option value="minimal">Minimal</option>
                  </select>
                </label>
                <label>
                  <span>Accent colour</span>
                  <input
                    type="color"
                    value={invoiceSettings.accentColor}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, accentColor: event.target.value.toUpperCase() })}
                  />
                </label>
              </div>

              <label>
                <span>Logo URL or public path</span>
                <input
                  value={invoiceSettings.logoUrl}
                  onChange={(event) => setInvoiceSettings({ ...invoiceSettings, logoUrl: event.target.value })}
                  placeholder="/logo.png or https://.../logo.png"
                />
              </label>

              <label>
                <span>Business address</span>
                <textarea
                  value={invoiceSettings.address}
                  onChange={(event) => setInvoiceSettings({ ...invoiceSettings, address: event.target.value })}
                  placeholder="Full registered or shop address"
                />
              </label>

              <div className="invoice-field-grid three-column">
                <label>
                  <span>Phone</span>
                  <input value={invoiceSettings.phone} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, phone: event.target.value })} />
                </label>
                <label>
                  <span>Email</span>
                  <input value={invoiceSettings.email} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, email: event.target.value })} />
                </label>
                <label>
                  <span>Website</span>
                  <input value={invoiceSettings.website} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, website: event.target.value })} />
                </label>
              </div>

              <div className="invoice-tax-controls">
                <label className="ad-active-toggle">
                  <input
                    type="checkbox"
                    checked={invoiceSettings.showGstBreakup}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, showGstBreakup: event.target.checked })}
                  />
                  <span>Show configured GST breakup in PDF</span>
                </label>
                <label>
                  <span>Default GST percentage</span>
                  <select
                    value={invoiceSettings.defaultGstPercent}
                    disabled={!invoiceSettings.showGstBreakup}
                    onChange={(event) => setInvoiceSettings({ ...invoiceSettings, defaultGstPercent: Number(event.target.value) })}
                  >
                    {[0, 5, 12, 18, 28].map((rate) => <option value={rate} key={rate}>{rate}%</option>)}
                  </select>
                </label>
              </div>

              <label>
                <span>Invoice terms</span>
                <textarea value={invoiceSettings.terms} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, terms: event.target.value })} />
              </label>
              <label>
                <span>Return / replacement policy</span>
                <textarea value={invoiceSettings.returnPolicy} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, returnPolicy: event.target.value })} />
              </label>
              <div className="invoice-field-grid two-column">
                <label>
                  <span>Footer note</span>
                  <input value={invoiceSettings.footerNote} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, footerNote: event.target.value })} />
                </label>
                <label>
                  <span>Signature label</span>
                  <input value={invoiceSettings.signatureLabel} onChange={(event) => setInvoiceSettings({ ...invoiceSettings, signatureLabel: event.target.value })} />
                </label>
              </div>
              <small className="form-help">
                Saved settings apply to future orders. Existing invoices keep the seller details saved when their order was placed.
              </small>
            </div>

            <aside
              className={`invoice-live-preview layout-${invoiceSettings.layout}`}
              style={{ "--invoice-accent": invoiceSettings.accentColor } as React.CSSProperties}
            >
              <div className="invoice-preview-header">
                {invoiceSettings.logoUrl ? (
                  <img src={invoiceSettings.logoUrl} alt="Invoice logo preview" />
                ) : (
                  <div className="invoice-preview-logo">{invoiceSettings.businessName.slice(0, 1) || "A"}</div>
                )}
                <div>
                  <strong>{invoiceSettings.businessName || "Business name"}</strong>
                  <span>{invoiceSettings.address || "Business address"}</span>
                </div>
                <div className="invoice-preview-title">
                  <b>{invoiceSettings.invoiceTitle || "Invoice"}</b>
                  <span>{invoiceSettings.invoicePrefix || "INV"}-20260710-0001</span>
                </div>
              </div>
              <div className="invoice-preview-meta">
                <span><small>Bill to</small><strong>Sample Customer</strong></span>
                <span><small>Order</small><strong>AJM-20260710-0001</strong></span>
              </div>
              <div className="invoice-preview-table">
                <div className="head"><span>Item</span><span>Qty</span><span>Amount</span></div>
                <div><span>Premium Rice (5kg)</span><span>1</span><span>Rs. 620</span></div>
                <div><span>Chana Dal (1kg)</span><span>2</span><span>Rs. 236</span></div>
              </div>
              <div className="invoice-preview-total"><span>Grand total</span><strong>Rs. 856</strong></div>
              <p>{invoiceSettings.footerNote || "Invoice footer note"}</p>
            </aside>
          </div>
        </section>

        <div className="admin-tabs">
          {(["daily", "weekly", "yearly"] as const).map((period) => (
            <button
              key={period}
              className={analyticsPeriod === period ? "selected" : ""}
              onClick={() => setAnalyticsPeriod(period)}
            >
              <Activity className="h-4 w-4" /> {period}
            </button>
          ))}
        </div>

        <div className="tally-metrics">
          <div><strong>{INR.format(analytics.totalSales || 0)}</strong><span>Total sales</span></div>
          <div><strong>{analytics.totalOrders || 0}</strong><span>Total orders</span></div>
          <div><strong>{INR.format(analytics.averageOrderValue || 0)}</strong><span>Avg order</span></div>
        </div>

        <section className="customer-data-page">
          <div className="checkout-head">
            <h3><Activity className="h-4 w-4" /> Customer data page</h3>
            <button type="button" disabled={customerDataLoading} onClick={() => loadCustomerData(analyticsPeriod)}>
              {customerDataLoading ? "Loading..." : "Refresh"}
            </button>
          </div>

          <div className="customer-metric-grid">
            <div><span>Daily revenue</span><strong>{INR.format(customerData?.summary?.dailyRevenue || 0)}</strong></div>
            <div><span>Weekly revenue</span><strong>{INR.format(customerData?.summary?.weeklyRevenue || 0)}</strong></div>
            <div><span>Monthly revenue</span><strong>{INR.format(customerData?.summary?.monthlyRevenue || 0)}</strong></div>
            <div><span>Profit / order</span><strong>{INR.format(customerData?.summary?.profitPerOrder || 0)}</strong></div>
            <div><span>Customer lifetime value</span><strong>{INR.format(customerData?.summary?.customerLifetimeValue || 0)}</strong></div>
            <div><span>Peak order time</span><strong>{customerData?.summary?.peakOrderTime?.hour || "-"}</strong></div>
          </div>

          <div className="customer-best-strip">
            <div>
              <span>Best category</span>
              <strong>{customerData?.summary?.bestCategory?.category || "-"}</strong>
              <small>{INR.format(customerData?.summary?.bestCategory?.revenue || 0)} sales</small>
            </div>
            <div>
              <span>Estimated profit</span>
              <strong>{INR.format(customerData?.summary?.estimatedProfit || 0)}</strong>
              <small>{customerData?.notes?.profit || "Cost price not found uses estimated margin."}</small>
            </div>
          </div>

          <div className="customer-data-actions">
            <button
              type="button"
              onClick={() => {
                const nextOpen = !customerDetailsOpen;
                setCustomerDetailsOpen(nextOpen);
                if (nextOpen && !customerDetails) loadCustomerDetails();
              }}
            >
              {customerDetailsOpen ? "Hide all customer details" : "Show all customer details"}
            </button>
            <button type="button" onClick={exportCustomerExcel}>Export Excel</button>
            <label className="customer-import-btn">
              {customerImporting ? "Importing..." : "Import Excel / CSV"}
              <input
                type="file"
                accept=".csv,.tsv,.txt,.xls"
                disabled={customerImporting}
                onChange={(event) => {
                  importCustomerExcel(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          </div>

          {customerDetailsOpen && (
            <section className="customer-detail-page">
              <div className="checkout-head">
                <h3>All customer numbers, emails, address & events</h3>
                <button type="button" disabled={customerDetailsLoading} onClick={loadCustomerDetails}>
                  {customerDetailsLoading ? "Loading..." : "Refresh customers"}
                </button>
              </div>

              <div className="customer-detail-summary">
                <div><span>Total customers</span><strong>{customerDetails?.totalCustomers || 0}</strong></div>
                <div><span>Total events</span><strong>{customerDetails?.totalEvents || 0}</strong></div>
              </div>

              <div className="customer-detail-table">
                {(customerDetails?.customers || []).map((customer: any) => (
                  <article className="customer-detail-card" key={customer.key || customer.loginNumber}>
                    <div className="customer-detail-main">
                      <strong>{customer.name || "Customer"}</strong>
                      <span>Login no: {customer.loginNumber || "-"}</span>
                      <span>Phone: {customer.phone || "-"}</span>
                      <span>Email: {customer.email || "-"}</span>
                      <span>Address: {customer.address || "-"}</span>
                      <span>Area: {customer.area || "-"}</span>
                    </div>
                    <div className="customer-detail-stats">
                      <b>{customer.orderCount || 0} orders</b>
                      <b>{INR.format(customer.totalSpent || 0)}</b>
                      <b>{customer.eventCount || 0} events</b>
                    </div>
                    {customer.hasCustomerAccount && (
                      <div className="auth-form" style={{ textAlign: "left", marginTop: 10 }}>
                        <small>{customer.pinConfigured ? "Customer PIN is configured." : "Customer PIN is not configured yet."}</small>
                        <input
                          type="password"
                          inputMode="numeric"
                          autoComplete="new-password"
                          maxLength={4}
                          value={customerPinDrafts[String(customer.userId || "")] || ""}
                          onChange={(event) => {
                            const customerId = String(customer.userId || "");
                            const pin = event.target.value.replace(/\D/g, "").slice(0, 4);
                            setCustomerPinDrafts((current) => ({ ...current, [customerId]: pin }));
                          }}
                          placeholder={customer.pinConfigured ? "New 4-digit PIN" : "Set 4-digit PIN"}
                          aria-label={`Customer PIN for ${customer.name || customer.loginNumber || "customer"}`}
                        />
                        <button
                          type="button"
                          disabled={customerPinSavingId === String(customer.userId || "") || (customerPinDrafts[String(customer.userId || "")] || "").length !== 4}
                          onClick={() => void saveCustomerPinFromSupreme(customer)}
                        >
                          {customerPinSavingId === String(customer.userId || "") ? "Saving PIN…" : customer.pinConfigured ? "Reset customer PIN" : "Set customer PIN"}
                        </button>
                      </div>
                    )}
                    <div className="customer-event-list">
                      {(customer.events || []).slice(0, 5).map((event: any, index: number) => (
                        <small key={`${customer.key}-${index}`}>
                          {new Date(event.timestamp).toLocaleString("en-IN")} • {event.eventType} {event.item ? `• ${event.item}` : ""}
                        </small>
                      ))}
                      {!(customer.events || []).length && <small>No events yet.</small>}
                    </div>
                  </article>
                ))}
                {!(customerDetails?.customers || []).length && <p className="empty-mini">No customer details found.</p>}
              </div>
            </section>
          )}

          <div className="customer-data-grid">
            <section className="customer-data-panel">
              <h4>Top selling products</h4>
              {(customerData?.topSellingProducts || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`top-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{item.soldQty} qty • {INR.format(item.revenue)}</span>
                </div>
              ))}
              {!(customerData?.topSellingProducts || []).length && <p className="empty-mini">No sales yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Most profitable products</h4>
              {(customerData?.mostProfitableProducts || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`profit-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{INR.format(item.estimatedProfit)} {item.profitEstimated ? "est." : ""}</span>
                </div>
              ))}
              {!(customerData?.mostProfitableProducts || []).length && <p className="empty-mini">No profit data yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Fast-moving stock</h4>
              {(customerData?.fastMovingStock || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`fast-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{item.soldQty} sold • {item.stock} stock</span>
                </div>
              ))}
              {!(customerData?.fastMovingStock || []).length && <p className="empty-mini">No fast-moving stock yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Slow-moving stock</h4>
              {(customerData?.slowMovingStock || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`slow-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{item.soldQty} sold • {item.stock} stock</span>
                </div>
              ))}
              {!(customerData?.slowMovingStock || []).length && <p className="empty-mini">No slow stock data yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Searched but not purchased</h4>
              {(customerData?.searchedNotPurchased || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`search-${item.query}`}>
                  <strong>{item.query}</strong>
                  <span>{item.searches} searches • {item.resultCount} results</span>
                </div>
              ))}
              {!(customerData?.searchedNotPurchased || []).length && <p className="empty-mini">Tracking starts after this update.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Cart abandoned products</h4>
              {(customerData?.cartAbandonedProducts || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`cart-${item.product}`}>
                  <strong>{item.product}</strong>
                  <span>{item.quantity} qty • {INR.format(item.value)}</span>
                </div>
              ))}
              {!(customerData?.cartAbandonedProducts || []).length && <p className="empty-mini">Tracking starts after customers leave cart.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Repeat customers</h4>
              {(customerData?.repeatCustomers || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`repeat-${item.userId || item.customer}`}>
                  <strong>{item.customer}</strong>
                  <span>{item.orders} orders • {INR.format(item.revenue)}</span>
                </div>
              ))}
              {!(customerData?.repeatCustomers || []).length && <p className="empty-mini">No repeat customers yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Best delivery areas</h4>
              {(customerData?.bestDeliveryAreas || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`area-${item.area}`}>
                  <strong>{item.area}</strong>
                  <span>{item.orders} orders • {INR.format(item.revenue)}</span>
                </div>
              ))}
              {!(customerData?.bestDeliveryAreas || []).length && <p className="empty-mini">No area data yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Best category: Rice, Dal, Oil, Masala</h4>
              {(customerData?.categoryPerformance || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`cat-${item.category}`}>
                  <strong>{item.category}</strong>
                  <span>{item.quantity} qty • {INR.format(item.revenue)}</span>
                </div>
              ))}
              {!(customerData?.categoryPerformance || []).length && <p className="empty-mini">No category sales yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Which discount gives real sales</h4>
              {(customerData?.discountPerformance || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`discount-${item.discount}`}>
                  <strong>{item.discount}</strong>
                  <span>{item.quantity} qty • {INR.format(item.revenue)}</span>
                </div>
              ))}
              {!(customerData?.discountPerformance || []).length && <p className="empty-mini">No discount sales yet.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Dead stock</h4>
              {(customerData?.deadStock || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`dead-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{item.stock} stock • 0 sold</span>
                </div>
              ))}
              {!(customerData?.deadStock || []).length && <p className="empty-mini">No dead stock found.</p>}
            </section>

            <section className="customer-data-panel">
              <h4>Expiry risk products</h4>
              {(customerData?.expiryRiskProducts || []).slice(0, 6).map((item: any) => (
                <div className="customer-data-row" key={`expiry-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{item.riskReason || "Check expiry"} • {item.stock} stock</span>
                </div>
              ))}
              {!(customerData?.expiryRiskProducts || []).length && <p className="empty-mini">No expiry risk found.</p>}
            </section>
          </div>

          <p className="customer-data-note">
            {customerData?.notes?.search || "Search and cart data will appear after customers use the site."}
          </p>
        </section>

        <section className="xml-card website-items-group-card">
          <div className="checkout-head">
            <div>
              <h3><FileCode className="h-4 w-4" /> Tally groups to sync</h3>
              <p>{tallyWebsiteSubgroups.length} selected out of {availableTallyWebsiteSubgroups.length} available</p>
            </div>
            <div className="website-items-head-actions">
              <button
                type="button"
                disabled={tallyGroupsLoading}
                onClick={() => discoverWebsiteItemGroups("load")}
              >
                {tallyGroupsLoading ? "Reading Tally..." : "Load groups from Tally"}
              </button>
              <button
                type="button"
                disabled={tallyCodesSaving || !tallyWebsiteSubgroups.length}
                onClick={saveTallyCodes}
              >
                {tallyCodesSaving ? "Saving..." : "Save selected groups"}
              </button>
            </div>
          </div>

          <div className="website-items-head-actions">
            <button
              type="button"
              disabled={!availableTallyWebsiteSubgroups.length}
              onClick={selectAllTallyGroups}
            >
              Check all
            </button>
            <button
              type="button"
              disabled={!tallyWebsiteSubgroups.length}
              onClick={uncheckAllTallyGroups}
            >
              Uncheck all
            </button>
          </div>

          <div className="website-items-tree">
            <div className="website-items-root-node">
              <strong>All Tally Groups</strong>
              <small>Only checked and saved groups are synced automatically</small>
            </div>

            <div className="website-items-branch">
              {(availableTallyWebsiteSubgroups.length
                ? availableTallyWebsiteSubgroups
                : tallyWebsiteSubgroups
              ).map((group) => {
                const selected = tallyWebsiteSubgroups.includes(group);

                const batch = normalizeTallyPricingBatch(
                  tallyGroupPricingBatches[group],
                  defaultTallyPricingBatch(group)
                );

                return (
                  <div
                    className={`website-subgroup-option ${selected ? "selected" : ""}`}
                    key={group}
                    style={{ gridTemplateColumns: "auto minmax(0, 1fr) minmax(150px, 220px)" }}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleWebsiteSubgroup(group)}
                      aria-label={`Sync ${group}`}
                    />
                    <span style={{ minWidth: 0 }}>
                      <strong>{group}</strong>
                      <small>
                        {selected
                          ? batch === "A"
                            ? "Batch A: one retail price; goni and weight packs disabled"
                            : batch === "B"
                              ? "Batch B: weight prices such as 100g, 250g, 500g and 1kg"
                              : "Batch C: wholesale/goni price; small weight packs disabled"
                          : "This group will not sync"}
                      </small>
                    </span>
                    <select
                      value={batch}
                      disabled={!selected}
                      onChange={(event) =>
                        setTallyGroupPricingBatch(
                          group,
                          event.target.value as TallyPricingBatch
                        )
                      }
                      aria-label={`Pricing batch for ${group}`}
                      style={{ width: "100%", minWidth: 0 }}
                    >
                      <option value="A">A — Single price</option>
                      <option value="B">B — Weight prices</option>
                      <option value="C">C — Wholesale / goni</option>
                    </select>
                  </div>
                );
              })}

              {!availableTallyWebsiteSubgroups.length &&
                !tallyWebsiteSubgroups.length && (
                  <p className="empty-mini">
                    Press Load groups from Tally, check the required groups, and save.
                  </p>
                )}
            </div>
          </div>

          <small className="form-help">
            Manual and automatic sync use the same saved checklist and batch map.
            Batch A never shows goni or weight packs. Batch B shows configured weight
            packs. Batch C shows wholesale/goni only when valid wholesale data exists.
            Change a batch, save selected groups, then sync again.
          </small>
        </section>

        <section
          className="xml-card tally-price-inspector-card"
          style={{
            border: "1px solid #cfe4d8",
            background: "linear-gradient(180deg, #f8fcf9 0%, #ffffff 100%)",
          }}
        >
          <div className="checkout-head">
            <div>
              <h3>
                <CheckCircle2 className="h-4 w-4" /> Tally Description Price Recheck
              </h3>
              <p>
                Rechecks the current Tally Description against the website price. For Kg/Kgs,
                it reads <strong>1kg price + (Goni price)</strong> before MRP. For Pcs/Pkt/Bag,
                it reads the explicit final price immediately before MRP.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                disabled={tallyPriceAuditLoading || tallyLoading}
                onClick={() => runTallyPriceAudit(false)}
              >
                {tallyPriceAuditLoading ? "Rechecking..." : "Recheck all prices"}
              </button>
              <button
                type="button"
                className="primary-action"
                disabled={tallyPriceAuditLoading || tallyLoading || !tallyWebsiteSubgroups.length}
                onClick={() => runTallyPriceAudit(true)}
                title="Sync the selected Tally groups using the description-authoritative pricing engine, then recheck everything."
              >
                {tallyLoading ? "Syncing..." : "Sync + repair + recheck"}
              </button>
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              padding: "10px 12px",
              borderRadius: 12,
              background: "#eef8f2",
              color: "#174b31",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            <strong>Customer storefront scope:</strong> only products currently visible to customers are included.
            Hidden, zero-stock, internal and non-storefront products are excluded.
            <br />
            <strong>Price authority:</strong> current Tally Description explicit final price.
            Historical Price List rows cannot override a high-confidence Description value.
            No price is changed by the Recheck button itself.
          </div>

          {tallyPriceAuditError && (
            <div className="soft-alert orange" style={{ marginTop: 12 }}>
              <AlertTriangle className="h-4 w-4" />
              {tallyPriceAuditError}
            </div>
          )}

          {tallyPriceAuditResult && (
            <div style={{ marginTop: 14 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                  gap: 8,
                }}
              >
                {[
                  ["PASS", tallyPriceAuditResult.summary.pass, "#e9f8ef", "#17643c"],
                  ["MISMATCH", tallyPriceAuditResult.summary.mismatch, "#fff1ef", "#a52b20"],
                  ["REVIEW", tallyPriceAuditResult.summary.review, "#fff8e8", "#8a5a00"],
                  ["MISSING", tallyPriceAuditResult.summary.missing, "#f3f4f6", "#4b5563"],
                  ["SAFE FIX", tallyPriceAuditResult.summary.safeToRepair, "#edf4ff", "#23548a"],
                ].map(([label, value, background, color]) => (
                  <div
                    key={String(label)}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 12,
                      background: String(background),
                      color: String(color),
                      border: "1px solid rgba(0,0,0,0.05)",
                    }}
                  >
                    <small style={{ display: "block", fontWeight: 900, fontSize: 10 }}>
                      {label}
                    </small>
                    <strong style={{ fontSize: 20 }}>{String(value)}</strong>
                  </div>
                ))}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  margin: "12px 0 10px",
                }}
              >
                {([
                  ["problems", "Problems"],
                  ["all", "All customer products"],
                  ["pass", "Passed"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTallyPriceAuditFilter(value)}
                    style={{
                      border: "1px solid #d5e4dc",
                      borderRadius: 999,
                      padding: "7px 11px",
                      background: tallyPriceAuditFilter === value ? "#145c35" : "#fff",
                      color: tallyPriceAuditFilter === value ? "#fff" : "#315040",
                      fontWeight: 900,
                      cursor: "pointer",
                    }}
                  >
                    {label}
                  </button>
                ))}
                <span style={{ marginLeft: "auto", alignSelf: "center", fontSize: 11, color: "#66786d" }}>
                  Customer products checked {tallyPriceAuditResult.summary.totalChecked} • Tally read {tallyPriceAuditResult.totalTallyItemsRead || 0} • Excluded internal/hidden {tallyPriceAuditResult.summary.excluded || 0}
                  {tallyPriceAuditResult.auditedAt
                    ? ` • ${new Date(tallyPriceAuditResult.auditedAt).toLocaleString("en-IN")}`
                    : ""}
                </span>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: "1px solid #dce9e2",
                  borderRadius: 14,
                  background: "#fff",
                }}
              >
                <table style={{ width: "100%", minWidth: 900, borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: "#f4f8f5", textAlign: "left" }}>
                      <th style={{ padding: "10px 8px" }}>Status</th>
                      <th style={{ padding: "10px 8px" }}>Product</th>
                      <th style={{ padding: "10px 8px" }}>Unit</th>
                      <th style={{ padding: "10px 8px" }}>Description expected</th>
                      <th style={{ padding: "10px 8px" }}>Website</th>
                      <th style={{ padding: "10px 8px" }}>Goni</th>
                      <th style={{ padding: "10px 8px" }}>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tallyPriceAuditResult.items
                      .filter((item) =>
                        tallyPriceAuditFilter === "all"
                          ? true
                          : tallyPriceAuditFilter === "pass"
                            ? item.status === "PASS"
                            : item.status !== "PASS"
                      )
                      .map((item) => {
                        const statusMeta = item.status === "PASS"
                          ? { bg: "#eaf8ef", fg: "#17643c" }
                          : item.status === "MISMATCH"
                            ? { bg: "#fff0ee", fg: "#a52b20" }
                            : item.status === "MISSING"
                              ? { bg: "#f1f2f4", fg: "#4b5563" }
                              : { bg: "#fff7e6", fg: "#8a5a00" };
                        return (
                          <tr key={item.id} style={{ borderTop: "1px solid #edf1ee", verticalAlign: "top" }}>
                            <td style={{ padding: "9px 8px" }}>
                              <span style={{ display: "inline-block", padding: "4px 7px", borderRadius: 999, background: statusMeta.bg, color: statusMeta.fg, fontWeight: 900, fontSize: 10 }}>
                                {item.status}
                              </span>
                            </td>
                            <td style={{ padding: "9px 8px", minWidth: 180 }}>
                              <strong>{item.websiteName || item.rawTallyName}</strong>
                              <small style={{ display: "block", color: "#738177", marginTop: 2 }}>{item.rawTallyName}</small>
                            </td>
                            <td style={{ padding: "9px 8px", whiteSpace: "nowrap" }}>
                              {item.unit || "-"}
                              <small style={{ display: "block", color: "#738177" }}>{item.unitKind}</small>
                            </td>
                            <td style={{ padding: "9px 8px", whiteSpace: "nowrap" }}>
                              <strong>{item.expectedBasePrice !== null ? INR.format(item.expectedBasePrice) : "—"}</strong>
                              {item.descriptionConfidence !== "NONE" && (
                                <small style={{ display: "block", color: "#738177" }}>{item.descriptionConfidence} confidence</small>
                              )}
                            </td>
                            <td style={{ padding: "9px 8px", whiteSpace: "nowrap" }}>
                              <strong>{item.websiteBasePrice !== null ? INR.format(item.websiteBasePrice) : "—"}</strong>
                              {item.websiteOneKgPackPrice !== null && item.websiteOneKgPackPrice > 0 && (
                                <small style={{ display: "block", color: "#738177" }}>1kg pack: {INR.format(item.websiteOneKgPackPrice)}</small>
                              )}
                            </td>
                            <td style={{ padding: "9px 8px", whiteSpace: "nowrap" }}>
                              {item.expectedGoniPrice !== null ? (
                                <>
                                  <strong>{INR.format(item.websiteGoniPrice || 0)}</strong>
                                  <small style={{ display: "block", color: "#738177" }}>
                                    expected {INR.format(item.expectedGoniPrice)}{item.goniSizeKg ? ` • ${item.goniSizeKg}kg` : ""}
                                  </small>
                                </>
                              ) : "—"}
                            </td>
                            <td style={{ padding: "9px 8px", maxWidth: 360 }}>
                              <div style={{ lineHeight: 1.4 }}>{item.reason}</div>
                              {item.descriptionText && (
                                <details style={{ marginTop: 5 }}>
                                  <summary style={{ cursor: "pointer", color: "#315c45", fontWeight: 800 }}>Tally Description</summary>
                                  <div style={{ marginTop: 5, padding: 7, borderRadius: 8, background: "#f6f8f7", fontSize: 11, whiteSpace: "normal" }}>
                                    {item.descriptionText}
                                  </div>
                                </details>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {!tallyPriceAuditResult.items.some((item) =>
                tallyPriceAuditFilter === "all"
                  ? true
                  : tallyPriceAuditFilter === "pass"
                    ? item.status === "PASS"
                    : item.status !== "PASS"
              ) && (
                <p className="empty-mini" style={{ marginTop: 12 }}>
                  No products in this filter. The current audit has no remaining price errors in the selected view.
                </p>
              )}
            </div>
          )}
        </section>

        <section className="xml-card tally-price-inspector-card">
          <div className="checkout-head">
            <div>
              <h3><Search className="h-4 w-4" /> Tally Price Inspector</h3>
              <p>Reads item-specific Disc% from Price Level 1 CASH / UPI. Requests are split by Tally Stock Group to prevent timeout.</p>
            </div>
            <button
              type="button"
              disabled={tallyInspectorLoading}
              onClick={() => inspectTallyPriceValues()}
            >
              {tallyInspectorLoading ? "Reading Tally..." : "Inspect values"}
            </button>
          </div>

          <div className="tally-inspector-search">
            <input
              value={tallyInspectorQuery}
              onChange={(event) => setTallyInspectorQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  inspectTallyPriceValues();
                }
              }}
              placeholder="Search Tally stock item, for example Chana"
            />
          </div>

          {tallyInspectorError && (
            <div className="soft-alert orange">
              <AlertTriangle className="h-4 w-4" />
              {tallyInspectorError}
            </div>
          )}

          {tallyInspectorResult && (
            <div className="tally-inspector-results">
              <div className="tally-inspector-summary">
                <div>
                  <span>Tally item</span>
                  <strong>{tallyInspectorResult.inspection.identity.rawTallyName}</strong>
                  <small>{tallyInspectorResult.inspection.identity.websiteName}</small>
                </div>
                <div>
                  <span>Parent group</span>
                  <strong>{tallyInspectorResult.inspection.identity.parentGroup || "-"}</strong>
                  <small>
                    {tallyInspectorResult.inspection.identity.groupChain.join(" → ") || "-"}
                  </small>
                </div>
                <div>
                  <span>MRP selected from Tally</span>
                  <strong>{INR.format(tallyInspectorResult.inspection.mrp.selectedValue || 0)}</strong>
                  <small>{tallyInspectorResult.inspection.mrp.selectedSource}</small>
                </div>
                <div>
                  <span>Discount source</span>
                  <strong>{tallyInspectorResult.inspection.discounts.sourceGroup || "-"}</strong>
                  <small>
                    Price Level: {tallyInspectorResult.inspection.discounts.selectedPriceLevel || "1 CASH / UPI"}
                    {" • "}{tallyInspectorResult.inspection.discounts.normalizedRows.length} rows
                  </small>
                </div>
              </div>

              {tallyInspectorResult.matches.length > 1 && (
                <div className="tally-inspector-matches">
                  <span>Other matching items</span>
                  <div>
                    {tallyInspectorResult.matches.slice(0, 8).map((match) => (
                      <button
                        type="button"
                        key={`${match.rawTallyName}-${match.parentGroup}`}
                        onClick={() => inspectTallyPriceValues(match.rawTallyName)}
                      >
                        <strong>{match.rawTallyName}</strong>
                        <small>{match.parentGroup || "No parent group"}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="tally-inspector-section">
                <h4>Calculated selling prices</h4>
                <div className="tally-inspector-table-wrap">
                  <table className="tally-inspector-table">
                    <thead>
                      <tr>
                        <th>Pack</th>
                        <th>Quantity MRP</th>
                        <th>Tally Disc%</th>
                        <th>Discount</th>
                        <th>Before round</th>
                        <th>Final price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tallyInspectorResult.inspection.calculations.map((row) => (
                        <tr key={row.grams}>
                          <td>{row.packLabel}</td>
                          <td>{INR.format(row.quantityMrp)}</td>
                          <td>{row.discountPercent}%</td>
                          <td>{INR.format(row.discountAmount)}</td>
                          <td>{INR.format(row.beforeRound)}</td>
                          <td><strong>{INR.format(row.finalSellingPrice)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="tally-inspector-section">
                <h4>MRP candidates received from Tally</h4>
                {tallyInspectorResult.inspection.mrp.candidates.length ? (
                  <div className="tally-inspector-value-list">
                    {tallyInspectorResult.inspection.mrp.candidates.map((candidate, index) => (
                      <div key={`${candidate.source}-${index}`}>
                        <strong>{INR.format(candidate.value)}</strong>
                        <span>
                          {candidate.effectiveAt
                            ? new Date(candidate.effectiveAt).toLocaleDateString("en-IN")
                            : "No effective date"}
                        </span>
                        <small>{candidate.source}</small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty-mini">Tally did not return an MRP Details row for this item.</p>
                )}
              </div>

              <div className="tally-inspector-section">
                <h4>Item-specific Disc% rows received from Tally</h4>
                {tallyInspectorResult.inspection.discounts.normalizedRows.length ? (
                  <div className="tally-inspector-value-list">
                    {tallyInspectorResult.inspection.discounts.normalizedRows.map((row, index) => (
                      <div key={`${row.sourcePath}-${index}`}>
                        <strong>
                          {row.exactGrams !== null
                            ? `${row.exactGrams}gm`
                            : `${row.fromGrams ?? "start"}gm → ${row.toGrams ?? "above"}gm`}
                        </strong>
                        <span>{row.discountPercent}%</span>
                        <small>
                          {row.priceLevel}
                          {row.effectiveDateText ? ` • From ${row.effectiveDateText}` : ""}
                          {" • "}{row.sourcePath}
                        </small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty-mini">
                    No Disc% rows matched Price Level 1 CASH / UPI. Open Raw item price-list JSON and check the exact exported PriceLevel value.
                  </p>
                )}
              </div>

              <details className="tally-inspector-raw">
                <summary>Raw MRP details</summary>
                <pre>{tallyInspectorResult.inspection.rawMrpBranchesJson}</pre>
              </details>

              <details className="tally-inspector-raw">
                <summary>Raw item price-list JSON</summary>
                <pre>{tallyInspectorResult.inspection.rawDiscountGroupJson}</pre>
              </details>

              <details className="tally-inspector-raw">
                <summary>Raw Tally item JSON</summary>
                <pre>{tallyInspectorResult.inspection.rawItemJson}</pre>
              </details>
            </div>
          )}
        </section>

        <div className="website-items-head-actions">
          <button className="primary-action" disabled={tallyLoading || !tallyWebsiteSubgroups.length} onClick={forceTallySync}>
            {tallyLoading ? "Syncing..." : "Sync selected Tally groups now"}
          </button>
          {lastTallySyncCompleted && (
            <button
              type="button"
              disabled={tallyGroupsLoading}
              onClick={() => discoverWebsiteItemGroups("add")}
            >
              {tallyGroupsLoading ? "Reading Tally..." : "Add more groups from Tally"}
            </button>
          )}
        </div>

        <section className="log-card">
          <h3>High sales items</h3>
          {(analytics.topItems || []).slice(0, 8).map((item: any) => (
            <div className="analytics-row" key={item.item}>
              <strong>{item.item}</strong>
              <span>{item.quantity} qty • {INR.format(item.sales)}</span>
            </div>
          ))}
          {(!analytics.topItems || analytics.topItems.length === 0) && <p className="empty-mini">No sales yet.</p>}
        </section>

        <section className="log-card">
          <h3>Low sales items</h3>
          {(analytics.lowItems || []).slice(0, 8).map((item: any) => (
            <div className="analytics-row" key={item.item}>
              <strong>{item.item}</strong>
              <span>{item.quantity} qty • {INR.format(item.sales)}</span>
            </div>
          ))}
          {(!analytics.lowItems || analytics.lowItems.length === 0) && <p className="empty-mini">No low-sales data yet.</p>}
        </section>

        <section className="log-card">
          <h3>Sales by time</h3>
          {(analytics.hourlySales || []).filter((row: any) => row.orders > 0).slice(0, 12).map((row: any) => (
            <div className="analytics-row" key={row.hour}>
              <strong>{row.hour}</strong>
              <span>{row.orders} orders • {INR.format(row.sales)}</span>
            </div>
          ))}
          {!(analytics.hourlySales || []).some((row: any) => row.orders > 0) && <p className="empty-mini">No hourly sales yet.</p>}
        </section>

        <section className="log-card">
          <h3>Sales by region</h3>
          {(analytics.regionSales || []).map((row: any) => (
            <div className="analytics-row" key={row.region}>
              <strong>{row.region}</strong>
              <span>{row.orders} orders • {INR.format(row.sales)}</span>
            </div>
          ))}
        </section>

        <StoreControlEditor kind="featured" products={products} onSaved={setStoreControls} />

        <section className="xml-card supreme-ad-crud-card">
          <div className="checkout-head">
            <h3><Camera className="h-4 w-4" /> Home page ad</h3>
            <div className="ad-crud-head-actions">
              {editingAdId && <button type="button" className="secondary-action" onClick={resetAdDraft}>Cancel edit</button>}
              <button onClick={createHomeAd}>{editingAdId ? "Update ad" : "Save ad"}</button>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.7fr) minmax(150px, .7fr)", gap: 10 }}>
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 900 }}>Slider product</span>
              <select
                value={adDraft.productId}
                onChange={(e) => {
                  const productId = e.target.value;
                  const selected = products.find((product) => String(product.id) === String(productId));
                  setAdDraft({
                    ...adDraft,
                    productId,
                    link: productId ? `product:${productId}` : "",
                    title: adDraft.title || selected?.name || "",
                  });
                }}
              >
                <option value="">Select product</option>
                {[...products]
                  .sort((a, b) => cleanTextValue(a.name, "").localeCompare(cleanTextValue(b.name, "")))
                  .map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} • {showCategory(product.category)} • Stock {stockText(product.stock)}
                    </option>
                  ))}
              </select>
            </label>
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 900 }}>Fullscreen line</span>
              <select
                value={adDraft.carouselRow}
                onChange={(e) => setAdDraft({ ...adDraft, carouselRow: Number(e.target.value) === 2 ? 2 : 1 })}
              >
                <option value={1}>Line 1</option>
                <option value={2}>Line 2</option>
              </select>
            </label>
          </div>
          <input value={adDraft.title} onChange={(e) => setAdDraft({ ...adDraft, title: e.target.value })} placeholder="Slider title (optional; product name is used automatically)" />
          <input value={adDraft.subtitle} onChange={(e) => setAdDraft({ ...adDraft, subtitle: e.target.value })} placeholder="Slider subtitle" />
          <input value={adDraft.imageUrl} onChange={(e) => setAdDraft({ ...adDraft, imageUrl: e.target.value })} placeholder="Optional banner image URL; leave blank to use product image" />
          <input value={adDraft.link} onChange={(e) => setAdDraft({ ...adDraft, link: e.target.value })} placeholder="Product target is filled automatically; manual name/ID/Tally code still supported" />
          <label className="ad-active-toggle">
            <input
              type="checkbox"
              checked={adDraft.isActive}
              onChange={(e) => setAdDraft({ ...adDraft, isActive: e.target.checked })}
            />
            <span>{adDraft.isActive ? "Active on homepage" : "Hidden from homepage"}</span>
          </label>
          <div className="mt-3 space-y-2">
            {supremeAds.map((ad) => (
              <div className="analytics-row ad-crud-row" key={ad.id}>
                <div className="ad-crud-info">
                  <strong>{ad.title}</strong>
                  {ad.subtitle && <small>{ad.subtitle}</small>}
                </div>
                <span>{ad.isActive ? "Active" : "Off"} • Line {Number(ad.carouselRow) === 2 ? 2 : 1}</span>
                <div className="ad-crud-actions">
                  <button type="button" onClick={() => editHomeAd(ad)}>Edit</button>
                  <button type="button" onClick={() => toggleHomeAd(ad)}>{ad.isActive ? "Hide" : "Show"}</button>
                  <button type="button" className="danger" onClick={() => deleteHomeAd(ad.id)}>Delete</button>
                </div>
              </div>
            ))}
            {supremeAds.length === 0 && <p className="empty-mini">No home page ads yet.</p>}
          </div>
        </section>

        <section className="xml-card">
          <div className="checkout-head">
            <h3><Volume2 className="h-4 w-4" /> Send notification</h3>
            <button onClick={sendSupremeNotification}>Send notification</button>
          </div>
          <input value={notificationDraft.title} onChange={(e) => setNotificationDraft({ ...notificationDraft, title: e.target.value })} placeholder="Title" />
          <textarea value={notificationDraft.message} onChange={(e) => setNotificationDraft({ ...notificationDraft, message: e.target.value })} placeholder="Message to customers or one account" />
          <div className="grid grid-cols-2 gap-2">
            <select value={notificationDraft.channel} onChange={(e) => setNotificationDraft({ ...notificationDraft, channel: e.target.value })}>
              <option value="website">Website marquee + device notification</option>
              <option value="whatsapp">WhatsApp to all login numbers</option>
              <option value="sms">SMS queue</option>
            </select>
            <select value={notificationDraft.audience} onChange={(e) => setNotificationDraft({ ...notificationDraft, audience: e.target.value })}>
              <option value="all">All accounts</option>
              <option value="customers">Customers only</option>
              <option value="admins">Admins only</option>
              <option value="single">Single email</option>
            </select>
          </div>
          {notificationDraft.audience === "single" && (
            <input value={notificationDraft.targetEmail} onChange={(e) => setNotificationDraft({ ...notificationDraft, targetEmail: e.target.value })} placeholder="email or login number / WhatsApp number" />
          )}
          <small className="form-help">Website notification appears on homepage marquee and customer device notification after permission. WhatsApp sends to saved login numbers automatically when WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set; otherwise it is safely queued.</small>
        </section>

        <section className="log-card supreme-only-change-log">
          <h3>Supreme change notifications</h3>
          {(todayChangesList || []).slice(0, 8).map((change) => (
            <div className="log-row" key={change.id}>
              <span className="green" />
              <div>
                <strong>{change.action}</strong>
                <p>{change.details}</p>
              </div>
              <small>{new Date(change.timestamp).toLocaleTimeString("en-IN")}</small>
            </div>
          ))}
          {todayChangesList.length === 0 && <p className="empty-mini">No change notifications today.</p>}
        </section>

        <section className="log-card">
          <h3>Recent secure sync logs</h3>
          {[...syncLogs].slice(0, 6).map((log) => (
            <div className="log-row" key={log.id}>
              <span className={log.status === "success" ? "green" : "red"} />
              <div>
                <strong>{log.syncType}</strong>
                <p>{log.message}</p>
              </div>
              <small>{new Date(log.timestamp).toLocaleTimeString("en-IN")}</small>
            </div>
          ))}
          {syncLogs.length === 0 && <p className="empty-mini">No sync logs yet.</p>}
        </section>
      </div>
    );
  }

  function BottomNav() {
    const itemClass = (tab: AppTab) => (activeTab === tab ? "active" : "");
    return (
      <nav
        className="bottom-nav"
        style={{
          position: "fixed",
          left: "50%",
          transform: "translateX(-50%)",
          bottom: "env(safe-area-inset-bottom)",
          width:
            activeTab === "admin" || activeTab === "tally"
              ? "min(1180px, calc(100vw - 16px))"
              : "min(520px, calc(100vw - 16px))",
          // index.css modal-backdrop uses z-index: 50.
          // Keep navigation below every modal so Add item / Save buttons remain clickable.
          zIndex: 40,
          boxSizing: "border-box",
        }}
      >
        <button className={itemClass("store")} onClick={() => setActiveTab("store")}><Home className="h-4 w-4" /><span>{t.home}</span></button>
        <button onClick={() => { setActiveTab("store"); setTimeout(() => document.getElementById("store-search-field")?.focus(), 50); }}><Search className="h-4 w-4" /><span>{t.search}</span></button>
        <button className={itemClass("cart")} onClick={() => goToCart("review")}><ShoppingCart className="h-4 w-4" /><span>{t.cart}</span>{cartItemCount > 0 && <b>{cartItemCount}</b>}</button>
        <button className={itemClass("orders")} onClick={() => setActiveTab("orders")}><History className="h-4 w-4" /><span>{t.orders}</span></button>
        {(user as any)?.role === "admin" ? (
          <button className={itemClass("admin")} onClick={() => setActiveTab("admin")}><SlidersHorizontal className="h-4 w-4" /><span>Admin</span></button>
        ) : (user as any)?.role === "supreme" ? (
          <button className={itemClass("tally")} onClick={() => setActiveTab("tally")}><ShieldCheck className="h-4 w-4" /><span>Supreme</span></button>
        ) : (
          <button className={itemClass("about")} onClick={() => setActiveTab("about")}><HelpCircle className="h-4 w-4" /><span>About</span></button>
        )}
      </nav>
    );
  }

  function ProductDescriptionModal() {
    if (!descriptionProduct) return null;
    const description = String((descriptionProduct as any).publicDescription || "").trim();
    return (
      <div className="modal-backdrop" onClick={() => setDescriptionProduct(null)}>
        <section
          className="auth-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-description-title"
          onClick={(event) => event.stopPropagation()}
        >
          <button className="sheet-close" type="button" onClick={() => setDescriptionProduct(null)} aria-label="Close description">
            <X className="h-4 w-4" />
          </button>
          <h2 id="product-description-title">{cleanTextValue(descriptionProduct.name, "Product")}</h2>
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.65, textAlign: "left" }}>
            {description || "Product description is not available yet."}
          </p>
          <button className="primary-action" type="button" onClick={() => setDescriptionProduct(null)}>Close</button>
        </section>
      </div>
    );
  }

  function ProductBottomSheet() {
    if (!selectedProduct) return null;
    const availableLeft = availableAdditionalPacks(
      selectedProduct,
      selectedPackGrams,
      cart
    );
    const selectedSellingPrice = calculatePackPrice(selectedProduct, selectedPackGrams);
    const selectedMrp = calculatePackMrp(selectedProduct, selectedPackGrams);
    const selectedDiscount = calculateDisplayedDiscount(selectedProduct, selectedPackGrams);
    const selectedHasDualPaymentPrice =
      hasDualPaymentPrice(selectedProduct) &&
      !selectedPackIsGoni &&
      !isSelectedGoniPack(selectedProduct, selectedPackGrams);
    const selectedCardPrice = selectedHasDualPaymentPrice
      ? calculatePaymentPackPrice(selectedProduct, selectedPackGrams, "Card")
      : 0;
    const selectedUpiPrice = selectedHasDualPaymentPrice
      ? calculatePaymentPackPrice(selectedProduct, selectedPackGrams, "UPI")
      : 0;
    const selectedCardDiscount = selectedHasDualPaymentPrice
      ? calculatePaymentDisplayedDiscount(selectedProduct, selectedPackGrams, "Card")
      : 0;
    const selectedUpiDiscount = selectedHasDualPaymentPrice
      ? calculatePaymentDisplayedDiscount(selectedProduct, selectedPackGrams, "UPI")
      : 0;
    const selectedGoniRates = selectedPackIsGoni
      ? getGoniRateBreakdown(selectedProduct)
      : null;

    return (
      <div className={`modal-backdrop ${productSheetFullscreen ? "carousel-product-fullscreen-v21" : ""}`} onClick={() => { setSelectedProduct(null); setProductSheetFullscreen(false); }}>
        <section className="product-sheet" onClick={(e) => e.stopPropagation()}>
          <div className="sheet-handle" />
          <button className="sheet-close" onClick={() => { setSelectedProduct(null); setProductSheetFullscreen(false); }}><X className="h-4 w-4" /></button>
          <div className="sheet-art has-image">
            <OptimizedImage
              publicId={productImagePublicId(selectedProduct)}
              src={productHighQualityImageUrl(selectedProduct)}
              alt={productImageAlt(selectedProduct)}
              type="detail"
              priority
            />
          </div>
          <button className="soft-alert orange speak-product-btn" type="button" onClick={() => speakProductDetails(selectedProduct)}>
            <Volume2 className="h-4 w-4" />
            <span>{t.hearProduct}</span>
          </button>
          <div className="sheet-product-row">
            <span>{productEmoji(selectedProduct)}</span>
            <div>
              <h2>{cleanTextValue(selectedProduct.name, "Unnamed product")}</h2>
              <p>{shortUnit(selectedProduct.unit)} • {t.todayDelivery}</p>
              {selectedHasDualPaymentPrice ? (
                <>
                  <strong style={{ display: "block" }}>
                    Card: {INR.format(selectedCardPrice)}
                    {getPackOptions(selectedProduct).length
                      ? ` / ${formatProductPackLabel(selectedProduct, selectedPackGrams)}`
                      : ""}
                  </strong>
                  <strong style={{ display: "block", color: "#0f7a45", marginTop: 2 }}>
                    UPI: {INR.format(selectedUpiPrice)}
                    {getPackOptions(selectedProduct).length
                      ? ` / ${formatProductPackLabel(selectedProduct, selectedPackGrams)}`
                      : ""}
                  </strong>
                  <small style={{ display: "block", marginTop: 3 }}>
                    {selectedMrp > Math.min(selectedCardPrice, selectedUpiPrice) ? (
                      <>
                        MRP <del>{INR.format(selectedMrp)}</del>
                        {selectedCardDiscount > 0 ? ` • Card ${selectedCardDiscount}% off` : ""}
                        {selectedUpiDiscount > 0 ? ` • UPI ${selectedUpiDiscount}% off` : ""}
                      </>
                    ) : (
                      <>Final price depends on payment method.</>
                    )}
                  </small>
                </>
              ) : (
                <>
                  {selectedGoniRates ? (
                    <>
                      <strong style={{ display: "block" }}>
                        Goni rate: {INR.format(selectedGoniRates.totalPrice)} / {selectedGoniRates.sizeKg}kg bag
                      </strong>
                      <small style={{ display: "block", marginTop: 3 }}>
                        Goni {INR.format(selectedGoniRates.goniPerKg)}/kg • Retail 1kg {INR.format(selectedGoniRates.retailOneKgPrice)}
                      </small>
                    </>
                  ) : (
                    <>
                      <strong>
                        {INR.format(selectedSellingPrice)}
                        {getPackOptions(selectedProduct).length || selectedPackIsGoni
                          ? ` / ${formatProductPackLabel(selectedProduct, selectedPackGrams)}`
                          : ""}
                      </strong>
                      {selectedDiscount > 0 && selectedMrp > selectedSellingPrice && (
                        <small><del>{INR.format(selectedMrp)}</del> • <span style={{ color: "#55B783", fontWeight: 900 }}>{selectedDiscount}% off</span></small>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {(getPackOptions(selectedProduct).length > 0 || hasGoniOption(selectedProduct)) && (
            <div className="pack-selector">
              <span>Select pack size</span>
              <div>
                {getPackOptions(selectedProduct).map((grams) => (
                  <button
                    key={grams}
                    className={selectedPackGrams === grams && !selectedPackIsGoni ? "selected" : ""}
                    onClick={() => {
                      const available = availableAdditionalPacks(
                        selectedProduct,
                        grams,
                        cart
                      );
                      setSelectedPackIsGoni(false);
                      setSelectedPackGrams(grams);
                      setSheetQty(available > 0 ? 1 : 0);
                    }}
                  >
                    {formatPackLabel(grams)}
                  </button>
                ))}
                {hasGoniOption(selectedProduct) && (
                  <button
                    type="button"
                    className={`goni-pack-option ${selectedPackIsGoni ? "selected" : ""}`}
                    onClick={() => {
                      const goniGrams = getGoniGrams(selectedProduct);
                      const available = availableAdditionalPacks(
                        selectedProduct,
                        goniGrams,
                        cart
                      );
                      setSelectedPackIsGoni(true);
                      setSelectedPackGrams(goniGrams);
                      setSheetQty(available > 0 ? 1 : 0);
                    }}
                  >
                    <strong>Goni rate</strong>
                    <span>
                      {selectedPackIsGoni
                        ? `${getGoniSizeKg(selectedProduct)}kg bag • ${INR.format(calculateGoniPrice(selectedProduct))}`
                        : `${getGoniSizeKg(selectedProduct)}kg`}
                    </span>
                  </button>
                )}
              </div>
              <small>
                {selectedPackIsGoni
                  ? selectedGoniRates
                    ? `Goni ${INR.format(selectedGoniRates.goniPerKg)}/kg • Retail 1kg ${INR.format(selectedGoniRates.retailOneKgPrice)}. Add to cart to buy one Goni.`
                    : `Goni rate for ${getGoniSizeKg(selectedProduct)}kg. Add to cart to buy one Goni.`
                  : "Final price for the selected pack size."}
              </small>
            </div>
          )}
          <div className="sheet-qty-row">
            <button disabled={sheetQty <= 1} onClick={() => setSheetQty((q) => Math.max(1, q - 1))}><Minus className="h-4 w-4" /></button>
            <strong>{sheetQty} {t.pack}</strong>
            <button disabled={sheetQty >= availableLeft} onClick={() => setSheetQty((q) => Math.min(availableLeft, q + 1))}><Plus className="h-4 w-4" /></button>
          </div>
          <button
            className="primary-action"
            disabled={availableLeft <= 0 || sheetQty <= 0}
            onClick={() => {
              addManyToCart(selectedProduct, sheetQty, selectedPackGrams);
              setSelectedProduct(null);
              setProductSheetFullscreen(false);
            }}
          >
            {availableLeft <= 0 ? t.stockLimitReached : t.addToCart}
          </button>
        </section>
      </div>
    );
  }

  function AuthModal() {
    if (!isAuthModalOpen) return null;
    return (
      <div className="modal-backdrop" onClick={closeAuthModal}>
        <section className="auth-modal" onClick={(e) => e.stopPropagation()}>
          <button className="sheet-close" onClick={closeAuthModal}><X className="h-4 w-4" /></button>
          <div className="brand-orb small"><UserRound className="h-6 w-6" /></div>
          {managementLoginMode ? (
            <>
              <h2>Management login</h2>
              <p>Administrator and Supreme access only.</p>
              <form onSubmit={handleAuthSubmit} className="auth-form">
                <input required type="text" value={authPhone} onChange={(e) => setAuthPhone(e.target.value)} placeholder="Management name / number / email" />
                <input required type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder={t.password} />
                {authError && <div className="form-error">{authError}</div>}
                {authSuccessMsg && <div className="form-success">{authSuccessMsg}</div>}
                <button className="primary-action" type="submit" disabled={managementAuthBusy}>
                  {managementAuthBusy ? "Signing in…" : "Management login"}
                </button>
              </form>
              <button className="support-link" type="button" onClick={openCustomerLogin}>Customer number + PIN login</button>
            </>
          ) : (
            <>
              <h2>Welcome to Amit RJ Mart</h2>
              <p>Login or create your account. Your cart stays saved.</p>
              <form onSubmit={submitCustomerPinLogin} className="auth-form">
                <label htmlFor="customer-login-name" style={{ textAlign: "left", fontWeight: 800 }}>Name</label>
                <input id="customer-login-name" required autoComplete="name" maxLength={120}
                  value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="Enter your full name" />
                <label htmlFor="customer-login-mobile" style={{ textAlign: "left", fontWeight: 800 }}>Mobile Number</label>
                <div style={{ display: "grid", gridTemplateColumns: "64px 1fr", gap: 8 }}>
                  <input value="+91" disabled aria-label="India country code" />
                  <input
                    required
                    id="customer-login-mobile"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={authPhone}
                    onChange={(e) => {
                      setAuthPhone(e.target.value.replace(/\D/g, "").slice(-10));
                      setCustomerAuthStatus("");
                    }}
                    placeholder="Enter 10-digit mobile number"
                  />
                </div>
                <label htmlFor="customer-login-pin" style={{ textAlign: "left", fontWeight: 800 }}>
                  {customerUsesLegacyPassword ? "Choose a 4-digit customer PIN" : "4-digit customer PIN"}
                </label>
                <input
                  required
                  id="customer-login-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete={customerUsesLegacyPassword ? "new-password" : "current-password"}
                  maxLength={4}
                  value={customerPin}
                  onChange={(e) => {
                    setCustomerPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                    setCustomerAuthStatus("");
                  }}
                  placeholder="Enter 4-digit PIN"
                />
                {customerUsesLegacyPassword && (
                  <>
                    <label htmlFor="customer-old-password" style={{ textAlign: "left", fontWeight: 800 }}>Existing account password</label>
                    <input id="customer-old-password" type="password" autoComplete="current-password" required
                      value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="Enter your existing password" />
                  </>
                )}
                <label style={{ display: "flex", alignItems: "flex-start", gap: 9, textAlign: "left", fontSize: 13 }}>
                  <input type="checkbox" checked={customerPrivacyAccepted} onChange={(e) => setCustomerPrivacyAccepted(e.target.checked)} />
                  <span>I have read the Privacy Policy and agree to use my name and mobile number for account access, shopping, orders and delivery.</span>
                </label>
                {authError && <div className="form-error">{authError}</div>}
                {customerAuthStatus && <div className="form-success">{customerAuthStatus}</div>}
                <button
                  className="primary-action"
                  type="submit"
                  disabled={customerAuthBusy || !authName.trim() || authPhone.length !== 10 || customerPin.length !== 4 ||
                    !customerPrivacyAccepted || (customerUsesLegacyPassword && !authPassword)}
                >
                  {customerAuthBusy ? "Signing in…" : "Login / Create account"}
                </button>
              </form>
              <small style={{ display: "block", marginTop: 10, lineHeight: 1.45 }}>
                First use creates a customer account with your name, number and PIN. Keep your PIN private and use it when you return.
              </small>
              <button className="support-link" type="button" onClick={() => { setActiveTab("about"); closeAuthModal(); setAboutPolicy("privacy"); }}>Read Privacy Policy</button>
              <button className="support-link" type="button" onClick={openManagementLogin}>Management login</button>
            </>
          )}
        </section>
      </div>
    );
  }

  function ReviewMakerModalV41() {
    if (!reviewMakerOpen) return null;

    return (
      <div
        className="modal-backdrop"
        onClick={() => setReviewMakerOpen(false)}
        style={{ zIndex: 100180 }}
      >
        <section
          className="auth-modal"
          onClick={(event) => event.stopPropagation()}
          style={{ width: "min(720px, calc(100vw - 24px))", maxWidth: 720 }}
        >
          <button
            className="sheet-close"
            onClick={() => setReviewMakerOpen(false)}
            aria-label="Close review maker"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="brand-orb small">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2>Google review maker</h2>
          <p>
            Select only the points that genuinely match your experience. The
            sentence is copied first, then Google opens so you can paste it,
            edit it and choose your own star rating.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14, marginBottom: 14 }}>
            {REVIEW_EXPERIENCE_OPTIONS.map((option) => {
              const selected = reviewExperienceIds.includes(option.id);
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => toggleReviewExperienceV41(option.id)}
                  style={{
                    border: selected ? "1px solid #16814d" : "1px solid #dbe7df",
                    background: selected ? "#e6f7ed" : "#ffffff",
                    color: selected ? "#0d673c" : "#40584d",
                    borderRadius: 999,
                    padding: "8px 11px",
                    fontSize: 12,
                    fontWeight: 850,
                    cursor: "pointer",
                  }}
                >
                  {selected ? "✓ " : ""}{option.label}
                </button>
              );
            })}
          </div>

          <div style={{ border: "1px solid #dce8e1", background: "#f7fbf8", borderRadius: 16, padding: 14 }}>
            <small style={{ color: "#607268", fontWeight: 900 }}>YOUR REVIEW SENTENCE</small>
            <p style={{ margin: "8px 0 0", color: "#17382b", lineHeight: 1.6, fontSize: 15, fontWeight: 750, userSelect: "text" }}>
              {reviewSentenceV41}
            </p>
          </div>

          <button
            type="button"
            className="secondary-action"
            style={{ marginTop: 10 }}
            onClick={() => {
              setReviewSentenceSeed(Date.now() + Math.floor(Math.random() * 100000));
              setReviewCopyStatus("");
            }}
            disabled={!reviewExperienceIds.length}
          >
            Generate another sentence
          </button>

          <label style={{ display: "flex", alignItems: "flex-start", gap: 9, marginTop: 14, color: "#40584d", fontSize: 12, fontWeight: 800, lineHeight: 1.45 }}>
            <input
              type="checkbox"
              checked={reviewTruthConfirmed}
              onChange={(event) => {
                setReviewTruthConfirmed(event.target.checked);
                setReviewCopyStatus("");
              }}
              style={{ marginTop: 2 }}
            />
            <span>
              I selected only points that reflect my real experience. I will
              choose the star rating myself on Google.
            </span>
          </label>

          {reviewCopyStatus && (
            <div
              className={reviewCopyStatus.startsWith("Review sentence copied") ? "form-success" : "form-error"}
              style={{ marginTop: 10 }}
            >
              {reviewCopyStatus}
            </div>
          )}

          <button
            type="button"
            className="primary-action"
            style={{ marginTop: 14 }}
            onClick={copyReviewAndOpenGoogleV41}
          >
            Copy sentence & open Google Review
          </button>

          <small style={{ display: "block", marginTop: 10, color: "#6b7c73", lineHeight: 1.45 }}>
            Nothing is posted automatically. You decide the stars, final wording
            and whether to publish.
          </small>
        </section>
      </div>
    );
  }

  function ProductFormModal({ mode }: { mode: "create" | "edit" }) {
    const isEdit = mode === "edit";
    const visible = isEdit ? !!editingProduct : isCreateModalOpen;
    if (!visible) return null;
    const product = isEdit ? editingProduct! : newProduct;
    const currentProductCategory = cleanTextValue((product as any).category, "Other");
    const productCategoryOptions = Array.from(
      new Set(
        [
          currentProductCategory,
          ...adminCategories.filter((category) => category !== "All"),
          ...defaultCategories.filter((category) => category !== "All"),
        ].filter(Boolean)
      )
    );
    const updateField = (field: string, value: any) => {
      if (isEdit) setEditingProduct({ ...(editingProduct as any), [field]: value } as Product);
      else setNewProduct({ ...newProduct, [field]: value });
    };

    const updatePackOptions = (rawValue: string) => {
      const packOptionsGrams = Array.from(
        new Set(
          rawValue
            .split(/[ ,]+/)
            .map((value) => Number(value.replace(/[^0-9]/g, "")))
            .filter((value) => Number.isFinite(value) && value >= 10 && value <= 50000)
            .map((value) => Math.round(value))
        )
      ).sort((left, right) => left - right);
      const currentPricingBatch = String((product as any).pricingBatch || "A").toUpperCase();
      const nextPricingBatch =
        packOptionsGrams.length > 0 &&
        clientStockUnitKind((product as any).unit) === "kg" &&
        currentPricingBatch !== "C"
          ? "B"
          : currentPricingBatch;
      const nextProduct = {
        ...(product as any),
        packOptionsInputDraft: rawValue,
        packOptionsGrams,
        pricingBatch: nextPricingBatch,
        pricingBatchLabel:
          nextPricingBatch === "B"
            ? "B — multiple weight prices"
            : (product as any).pricingBatchLabel,
      };
      if (isEdit) setEditingProduct(nextProduct as Product);
      else setNewProduct(nextProduct);
    };

    const updateGoniSizeKg = (value: number) => {
      const next = Number(value) === 26 ? 26 : 30;
      if (isEdit) {
        setEditingProduct({
          ...(editingProduct as any),
          goniSizeKg: next,
          goniSizeManualOverride: true,
          goniManualOverride: true,
        } as Product);
      } else {
        setNewProduct({
          ...newProduct,
          goniSizeKg: next,
          goniSizeManualOverride: true,
          goniManualOverride: true,
        });
      }
    };

    // ADMIN EDIT PRODUCT UI: 2026-08-13-broad-simple-edit-v15 (layout only; existing handlers/logic preserved)
    if (isEdit) {
      const pricingMode = String((product as any).pricingBatch || "A").toUpperCase();
      const isMultiplePackMode = pricingMode === "B";
      const isWholesaleMode = pricingMode === "C";
      const isKgProduct =
        /^(kg|kgs|kilogram|kilograms)$/i.test(String((product as any).unit || "").trim());
      const canConfigureGoniRate = isKgProduct && (
        isWholesaleMode ||
        (product as any).goniFromDescription === true ||
        (product as any).goniEnabled === true ||
        cleanNumberValue((product as any).goniPrice, 0) > 0
      );
      const goniSourceText = [
        (product as any).tallyGivenName,
        (product as any).name,
        (product as any).tallyName,
        (product as any).description,
      ]
        .filter(Boolean)
        .join(" ");
      const goniSizeMatch = goniSourceText.match(/\b(26|30)\s*(?:kg|kgs|kilogram|kilograms)\b/i);
      const goniDetectedSizeKg = goniSizeMatch ? Number(goniSizeMatch[1]) : 30;
      const storedGoniSizeKg = Number((product as any).goniSizeKg);
      const currentGoniSizeKg =
        ((product as any).goniSizeManualOverride === true || (product as any).goniManualOverride === true) && (storedGoniSizeKg === 26 || storedGoniSizeKg === 30)
          ? storedGoniSizeKg
          : goniDetectedSizeKg;
      const dualCashPrice = cleanNumberValue((product as any).cashPrice, 0);
      const dualUpiPrice = cleanNumberValue((product as any).upiPrice, 0);
      const smartSavingEnabled = (product as any).smartSavingEnabled !== false;
      const hasThumbnailImage = Boolean(productImagePublicId(product) || productImageUrl(product));
      const hasHdImage = Boolean(productImagePublicId(product) || productHighQualityImageUrl(product));

      return (
        <div className="modal-backdrop admin-edit-v15-backdrop" onClick={() => setEditingProduct(null)}>
          <style>{`
            .admin-edit-v15-backdrop {
              padding: 22px;
              align-items: center;
              justify-content: center;
              overflow: auto;
            }
            .admin-edit-v15-modal {
              width: min(1180px, calc(100vw - 44px));
              max-width: 1180px;
              max-height: min(92vh, 980px);
              padding: 0 !important;
              border-radius: 24px !important;
              overflow: hidden !important;
              background: #fff;
              box-shadow: 0 28px 80px rgba(15, 23, 42, .28);
              display: flex;
              flex-direction: column;
            }
            .admin-edit-v15-header {
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              gap: 20px;
              padding: 26px 30px 20px;
              border-bottom: 1px solid #e5e7eb;
              background: #fff;
              flex: 0 0 auto;
            }
            .admin-edit-v15-header h2 {
              margin: 0;
              font-size: 28px;
              line-height: 1.1;
              color: #0f172a;
              letter-spacing: -.03em;
            }
            .admin-edit-v15-header p {
              margin: 7px 0 0;
              color: #64748b;
              font-size: 14px;
            }
            .admin-edit-v15-close {
              position: static !important;
              width: 40px !important;
              height: 40px !important;
              min-width: 40px;
              border: 0 !important;
              border-radius: 999px !important;
              background: #f1f5f9 !important;
              color: #0f172a !important;
              display: inline-flex !important;
              align-items: center;
              justify-content: center;
            }
            .admin-edit-v15-form {
              min-height: 0;
              display: flex;
              flex-direction: column;
              flex: 1 1 auto;
            }
            .admin-edit-v15-scroll {
              min-height: 0;
              overflow-y: auto;
              padding: 22px 30px 24px;
              scrollbar-gutter: stable;
            }
            .admin-edit-v15-grid {
              display: grid;
              grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
              gap: 18px;
              align-items: start;
            }
            .admin-edit-v15-column {
              display: grid;
              gap: 18px;
              min-width: 0;
            }
            .admin-edit-v15-section {
              border: 1px solid #e2e8f0;
              border-radius: 17px;
              padding: 19px;
              background: #fff;
              min-width: 0;
            }
            .admin-edit-v15-section-title {
              margin: 0 0 16px;
              display: flex;
              align-items: center;
              gap: 9px;
              color: #08753d;
              font-weight: 850;
              font-size: 16px;
            }
            .admin-edit-v15-section-title span {
              width: 25px;
              height: 25px;
              border-radius: 8px;
              background: #ecfdf3;
              color: #08753d;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              font-size: 12px;
              font-weight: 900;
              flex: 0 0 auto;
            }
            .admin-edit-v15-fields {
              display: grid;
              gap: 14px;
            }
            .admin-edit-v15-two {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 12px;
            }
            .admin-edit-v15-three {
              display: grid;
              grid-template-columns: 1.2fr 1fr .75fr;
              gap: 12px;
            }
            .admin-edit-v15-field {
              display: grid;
              gap: 7px;
              min-width: 0;
            }
            .admin-edit-v15-field > label,
            .admin-edit-v15-label {
              color: #111827;
              font-weight: 750;
              font-size: 13px;
            }
            .admin-edit-v15-required {
              color: #ef4444;
            }
            .admin-edit-v15-field input,
            .admin-edit-v15-field select,
            .admin-edit-v15-field textarea {
              width: 100%;
              min-width: 0;
              border: 1px solid #dbe2ea !important;
              border-radius: 12px !important;
              background: #fff !important;
              color: #0f172a !important;
              min-height: 46px;
              padding: 11px 13px !important;
              font-size: 14px !important;
              outline: none;
              box-sizing: border-box;
            }
            .admin-edit-v15-field textarea {
              min-height: 88px;
              resize: vertical;
            }
            .admin-edit-v15-field input:focus,
            .admin-edit-v15-field select:focus,
            .admin-edit-v15-field textarea:focus {
              border-color: #1d9b57 !important;
              box-shadow: 0 0 0 3px rgba(29, 155, 87, .10) !important;
            }
            .admin-edit-v15-field input:disabled,
            .admin-edit-v15-field input[readonly] {
              background: #f8fafc !important;
              color: #475569 !important;
            }
            .admin-edit-v15-help {
              color: #64748b;
              font-size: 11px;
              line-height: 1.45;
            }
            .admin-edit-v15-image-previews {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 12px;
            }
            .admin-edit-v15-preview-card {
              display: grid;
              grid-template-columns: 86px minmax(0, 1fr);
              align-items: center;
              gap: 12px;
              border: 1px solid #e2e8f0;
              border-radius: 14px;
              padding: 10px;
              min-width: 0;
              background: #fbfefc;
            }
            .admin-edit-v15-preview-image {
              height: 78px;
              border-radius: 10px;
              overflow: hidden;
              background: #f8fafc;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .admin-edit-v15-preview-image img,
            .admin-edit-v15-preview-image picture,
            .admin-edit-v15-preview-image picture img {
              width: 100%;
              height: 100%;
              object-fit: contain;
            }
            .admin-edit-v15-preview-meta {
              min-width: 0;
              display: grid;
              gap: 4px;
            }
            .admin-edit-v15-preview-meta strong {
              font-size: 13px;
              color: #0f172a;
            }
            .admin-edit-v15-preview-meta span {
              font-size: 11px;
              color: #64748b;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }
            .admin-edit-v15-status {
              display: inline-flex;
              align-items: center;
              gap: 5px;
              color: #08753d !important;
              font-weight: 750;
            }
            .admin-edit-v15-mode {
              border: 1px solid #e2e8f0;
              border-radius: 13px;
              padding: 12px;
              background: #f8fafc;
              display: grid;
              gap: 9px;
            }
            .admin-edit-v15-radio-row {
              display: flex;
              flex-wrap: wrap;
              gap: 16px;
            }
            .admin-edit-v15-radio {
              display: inline-flex;
              align-items: center;
              gap: 7px;
              font-size: 13px;
              font-weight: 700;
              color: #334155;
            }
            .admin-edit-v15-radio input {
              accent-color: #08753d;
              width: 16px;
              height: 16px;
            }
            .admin-edit-v15-dual-price {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 10px;
              padding: 12px;
              border-radius: 13px;
              border: 1px solid #bbf7d0;
              background: #f0fdf4;
            }
            .admin-edit-v15-dual-price div {
              display: grid;
              gap: 3px;
            }
            .admin-edit-v15-dual-price span {
              color: #64748b;
              font-size: 11px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: .04em;
            }
            .admin-edit-v15-dual-price strong {
              color: #065f36;
              font-size: 18px;
            }
            .admin-edit-v15-stock-wrap {
              display: grid;
              grid-template-columns: minmax(0, 1fr) auto;
            }
            .admin-edit-v15-stock-wrap input {
              border-radius: 12px 0 0 12px !important;
            }
            .admin-edit-v15-unit-tail {
              min-width: 84px;
              border: 1px solid #dbe2ea;
              border-left: 0;
              border-radius: 0 12px 12px 0;
              background: #f8fafc;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 0 14px;
              font-weight: 800;
              color: #475569;
              font-size: 13px;
            }
            .admin-edit-v15-toggle {
              display: flex;
              align-items: flex-start;
              gap: 10px;
              padding: 10px 0 4px;
              font-size: 13px;
              color: #0f172a;
              font-weight: 650;
            }
            .admin-edit-v15-toggle input {
              width: 17px;
              height: 17px;
              margin-top: 1px;
              accent-color: #08753d;
            }
            .admin-edit-v15-advanced {
              margin-top: 12px;
              padding-top: 14px;
              border-top: 1px dashed #dbe2ea;
              display: grid;
              gap: 12px;
            }
            .admin-edit-v15-goni {
              margin-top: 2px;
              padding: 13px;
              border: 1px solid #d1fae5;
              background: #f0fdf4;
              border-radius: 13px;
              display: grid;
              gap: 11px;
            }
            .admin-edit-v15-footer {
              flex: 0 0 auto;
              display: grid;
              grid-template-columns: 160px minmax(220px, 360px);
              justify-content: space-between;
              align-items: center;
              gap: 16px;
              padding: 16px 30px 20px;
              border-top: 1px solid #e5e7eb;
              background: rgba(255,255,255,.97);
              box-shadow: 0 -8px 24px rgba(15, 23, 42, .04);
            }
            .admin-edit-v15-cancel,
            .admin-edit-v15-save {
              min-height: 48px;
              border-radius: 12px;
              font-weight: 850;
              font-size: 14px;
              cursor: pointer;
            }
            .admin-edit-v15-cancel {
              border: 1px solid #dbe2ea;
              background: #fff;
              color: #334155;
            }
            .admin-edit-v15-save {
              border: 0;
              background: #08753d;
              color: #fff;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 8px;
              box-shadow: 0 8px 18px rgba(8, 117, 61, .18);
            }
            .admin-edit-v15-save:hover { background: #066333; }
            @media (max-width: 900px) {
              .admin-edit-v15-backdrop { padding: 8px; align-items: flex-start; }
              .admin-edit-v15-modal {
                width: calc(100vw - 16px);
                max-height: calc(100vh - 16px);
                border-radius: 18px !important;
              }
              .admin-edit-v15-header { padding: 20px 18px 16px; }
              .admin-edit-v15-header h2 { font-size: 23px; }
              .admin-edit-v15-scroll { padding: 16px 18px 18px; }
              .admin-edit-v15-grid { grid-template-columns: 1fr; }
              .admin-edit-v15-footer { padding: 14px 18px 16px; }
            }
            @media (max-width: 560px) {
              .admin-edit-v15-two,
              .admin-edit-v15-three,
              .admin-edit-v15-image-previews,
              .admin-edit-v15-dual-price { grid-template-columns: 1fr; }
              .admin-edit-v15-footer { grid-template-columns: 1fr 1.5fr; }
              .admin-edit-v15-section { padding: 15px; }
            }
          `}</style>

          <section className="auth-modal product-form-modal admin-edit-v15-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-edit-v15-header">
              <div>
                <h2>Edit Product</h2>
                <p>Update product details easily. Tally pricing and product-sync rules stay unchanged.</p>
              </div>
              <button type="button" className="sheet-close admin-edit-v15-close" onClick={() => setEditingProduct(null)} aria-label="Close edit product">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateProduct} className="admin-edit-v15-form">
              <div className="admin-edit-v15-scroll">
                <div className="admin-edit-v15-grid">
                  <div className="admin-edit-v15-column">
                    <section className="admin-edit-v15-section">
                      <h3 className="admin-edit-v15-section-title"><span>1</span>Basic Information</h3>
                      <div className="admin-edit-v15-fields">
                        <div className="admin-edit-v15-field">
                          <label>Customer-facing Product Name</label>
                          <input
                            value={(product as any).clientName || ""}
                            onChange={(e) => updateField("clientName", e.target.value)}
                            placeholder="Example: Khushboo Maida 1kg"
                          />
                          <small className="admin-edit-v15-help">Optional. When filled, this is the friendly name customers see on the website.</small>
                        </div>

                        <div className="admin-edit-v15-field">
                          <label>Product / System Name <span className="admin-edit-v15-required">*</span></label>
                          <input required value={product.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Tally/Product name" />
                          <small className="admin-edit-v15-help">Keep the synced product name unless you intentionally need to change the app record.</small>
                        </div>

                        {(product as any).tallyGivenName && (
                          <div className="admin-edit-v15-field">
                            <label>Original Tally Name</label>
                            <input disabled value={(product as any).tallyGivenName || ""} placeholder="Tally given name" />
                            <small className="admin-edit-v15-help">Read only. This is the original name received from Tally.</small>
                          </div>
                        )}

                        <div className="admin-edit-v15-field">
                          <label>Customer Product Description</label>
                          <textarea
                            rows={4}
                            maxLength={2000}
                            value={String((product as any).publicDescription || "")}
                            onChange={(e) => updateField("publicDescription", e.target.value)}
                            placeholder="Example: Aashirvaad Atta 5kg is suitable for soft everyday rotis. Store in a cool, dry place."
                          />
                          <small className="admin-edit-v15-help">Shown only after the customer taps Description. Tally sync and pricing descriptions are not changed.</small>
                        </div>
                      </div>
                    </section>

                    <section className="admin-edit-v15-section">
                      <h3 className="admin-edit-v15-section-title"><span>2</span>Pack &amp; Pricing</h3>
                      <div className="admin-edit-v15-fields">
                        <div className="admin-edit-v15-field">
                          <label>Pack Sizes</label>
                          <input
                            value={
                              typeof (product as any).packOptionsInputDraft === "string"
                                ? (product as any).packOptionsInputDraft
                                : Array.isArray((product as any).packOptionsGrams)
                                  ? (product as any).packOptionsGrams.join(",")
                                  : ""
                            }
                            onChange={(e) => updatePackOptions(e.target.value)}
                            placeholder="Example: 100, 250, 500, 1000"
                          />
                          <small className="admin-edit-v15-help">Comma-separated values in grams. Existing automatic Pcs/Pkt/Bag/fixed-pack rules are not changed.</small>
                        </div>

                        <div className="admin-edit-v15-field">
                          <label>Pricing Type</label>
                          <div className="admin-edit-v15-mode">
                            <div className="admin-edit-v15-radio-row">
                              <label className="admin-edit-v15-radio">
                                <input type="radio" disabled checked={!isMultiplePackMode && !isWholesaleMode} readOnly />
                                <span>Single Price (Fixed)</span>
                              </label>
                              <label className="admin-edit-v15-radio">
                                <input type="radio" disabled checked={isMultiplePackMode} readOnly />
                                <span>Multiple Pack Sizes</span>
                              </label>
                              {isWholesaleMode && (
                                <label className="admin-edit-v15-radio">
                                  <input type="radio" disabled checked readOnly />
                                  <span>Wholesale / Goni</span>
                                </label>
                              )}
                            </div>
                            <small className="admin-edit-v15-help">Automatic, view only. Pricing mode is still controlled by the existing Tally/unit/category logic.</small>
                          </div>
                        </div>

                        <div className="admin-edit-v15-two">
                          <div className="admin-edit-v15-field">
                            <label>Current Selling Price (₹) <span className="admin-edit-v15-required">*</span></label>
                            <input required type="number" min={1} value={product.price || ""} onChange={(e) => updateField("price", Number(e.target.value))} placeholder="Price" />
                            <small className="admin-edit-v15-help">The same existing product price field. Tally sync can refresh synced pricing as before.</small>
                          </div>
                          <div className="admin-edit-v15-field">
                            <label>Unit <span className="admin-edit-v15-required">*</span></label>
                            <input required value={product.unit} onChange={(e) => updateField("unit", e.target.value)} placeholder="kgs, Pcs, Pkt, Bag..." />
                            <small className="admin-edit-v15-help">Examples: kgs, gms, Pcs, Pkt, Bag.</small>
                          </div>
                        </div>

                        {hasDualPaymentPrice(product) && (
                          <div className="admin-edit-v15-field">
                            <label>Cash / UPI Pricing from Tally</label>
                            <div className="admin-edit-v15-dual-price">
                              <div><span>Cash</span><strong>{INR.format(dualCashPrice)}</strong></div>
                              <div><span>UPI</span><strong>{INR.format(dualUpiPrice)}</strong></div>
                            </div>
                            <small className="admin-edit-v15-help">Read only. These values continue to come from the existing Tally dual-payment pricing logic.</small>
                          </div>
                        )}

                        {canConfigureGoniRate && (
                          <div className="admin-edit-v15-goni">
                            <label className="admin-edit-v15-toggle">
                              <input
                                type="checkbox"
                                checked={(product as any).goniEnabled === true}
                                onChange={(e) => updateField("goniEnabled", e.target.checked)}
                                disabled={
                                  (product as any).goniDiscountPercent === null ||
                                  (product as any).goniDiscountPercent === undefined ||
                                  !Number.isFinite(Number((product as any).goniDiscountPercent))
                                }
                              />
                              <span>Show Goni option for this product</span>
                            </label>
                            <div className="admin-edit-v15-two">
                              <div className="admin-edit-v15-field">
                                <label>Goni Size (kg)</label>
                                <select
                                  value={String(currentGoniSizeKg)}
                                  onChange={(e) => updateGoniSizeKg(Number(e.target.value))}
                                >
                                  <option value="26">26 kg</option>
                                  <option value="30">30 kg</option>
                                </select>
                                <small className="admin-edit-v15-help">Choose the actual goni size. 26 kg / 30 kg is saved with the product.</small>
                              </div>
                              <div className="admin-edit-v15-field">
                                <label>Tally G Discount</label>
                                <input
                                  type="text"
                                  value={
                                    (product as any).goniDiscountPercent !== null &&
                                    (product as any).goniDiscountPercent !== undefined &&
                                    Number.isFinite(Number((product as any).goniDiscountPercent))
                                      ? `${(product as any).goniDiscountPercent}%`
                                      : "Not found"
                                  }
                                  readOnly
                                />
                              </div>
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Customer Rate Shown First</label>
                              <select
                                value={getRateDisplayPriority(product)}
                                onChange={(e) => updateField("rateDisplayPriority", e.target.value)}
                              >
                                <option value="one_kg">1 kg rate first</option>
                                <option value="goni">Goni rate first</option>
                              </select>
                              <small className="admin-edit-v15-help">
                                This changes only the first rate and initial pack shown to customers. Existing price calculations remain unchanged.
                              </small>
                            </div>
                            <small className="admin-edit-v15-help">Existing rule unchanged. Calculated Goni price: {INR.format(calculateGoniPrice(product))}.</small>
                          </div>
                        )}
                      </div>
                    </section>
                  </div>

                  <div className="admin-edit-v15-column">
                    <section className="admin-edit-v15-section">
                      <h3 className="admin-edit-v15-section-title"><span>3</span>Images</h3>
                      <div className="admin-edit-v15-fields">
                        <div className="admin-edit-v15-image-previews">
                          <div className="admin-edit-v15-preview-card">
                            <div className="admin-edit-v15-preview-image">
                              {hasThumbnailImage ? (
                                <OptimizedImage publicId={productImagePublicId(product)} src={productImageUrl(product)} alt={productImageAlt(product)} type="card" priority />
                              ) : (
                                <Camera className="h-6 w-6 text-slate-400" />
                              )}
                            </div>
                            <div className="admin-edit-v15-preview-meta">
                              <strong>Thumbnail</strong>
                              <span className="admin-edit-v15-status"><CheckCircle2 className="h-4 w-4" /> {hasThumbnailImage ? "Image available" : "No image"}</span>
                              <span>Recommended: 300×300+</span>
                            </div>
                          </div>
                          <div className="admin-edit-v15-preview-card">
                            <div className="admin-edit-v15-preview-image">
                              {hasHdImage ? (
                                <OptimizedImage publicId={productImagePublicId(product)} src={productHighQualityImageUrl(product)} alt={productImageAlt(product)} type="detail" priority />
                              ) : (
                                <Camera className="h-6 w-6 text-slate-400" />
                              )}
                            </div>
                            <div className="admin-edit-v15-preview-meta">
                              <strong>HD Image</strong>
                              <span className="admin-edit-v15-status"><CheckCircle2 className="h-4 w-4" /> {hasHdImage ? "Image available" : "No image"}</span>
                              <span>Recommended: 1200×1200+</span>
                            </div>
                          </div>
                        </div>

                        <div className="admin-edit-v15-field">
                          <label>Product Image URL</label>
                          <input value={(product as any).imageUrl || ""} onChange={(e) => updateField("imageUrl", e.target.value)} placeholder="https://... or /product-images/item.webp" />
                          <small className="admin-edit-v15-help">Paste the same direct product image URL/path supported by the existing admin form.</small>
                        </div>
                        <div className="admin-edit-v15-field">
                          <label>HD Image URL</label>
                          <input value={(product as any).hdImageUrl || ""} onChange={(e) => updateField("hdImageUrl", e.target.value)} placeholder="Optional high-quality image URL" />
                        </div>
                        <div className="admin-edit-v15-two">
                          <div className="admin-edit-v15-field">
                            <label>ImageKit Public ID</label>
                            <input value={(product as any).imagePublicId || ""} onChange={(e) => updateField("imagePublicId", e.target.value)} placeholder="products/category/item" />
                          </div>
                          <div className="admin-edit-v15-field">
                            <label>Image Alt Text</label>
                            <input value={(product as any).imageAlt || ""} onChange={(e) => updateField("imageAlt", e.target.value)} placeholder="Example: Khushboo Maida 1kg" />
                          </div>
                        </div>
                        <small className="admin-edit-v15-help">No upload logic was added or changed. Paste ImageKit/direct image values exactly as before.</small>
                      </div>
                    </section>

                    <section className="admin-edit-v15-section">
                      <h3 className="admin-edit-v15-section-title"><span>4</span>Product &amp; Tally Details</h3>
                      <div className="admin-edit-v15-fields">
                        <div className="admin-edit-v15-two">
                          <div className="admin-edit-v15-field">
                            <label>Tally Item Code <span className="admin-edit-v15-required">*</span></label>
                            <input required value={product.tallyItemCode} onChange={(e) => updateField("tallyItemCode", e.target.value)} placeholder="TALLY-..." />
                          </div>
                          <div className="admin-edit-v15-field">
                            <label>Category</label>
                            <select value={currentProductCategory} onChange={(e) => updateField("category", e.target.value)}>
                              {productCategoryOptions.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                            </select>
                          </div>
                        </div>
                        <small className="admin-edit-v15-help">These are the same existing product/category fields used by Admin and Tally sync.</small>
                      </div>
                    </section>

                    <section className="admin-edit-v15-section">
                      <h3 className="admin-edit-v15-section-title"><span>5</span>Stock</h3>
                      <div className="admin-edit-v15-field">
                        <label>Stock Quantity <span className="admin-edit-v15-required">*</span></label>
                        <div className="admin-edit-v15-stock-wrap">
                          <input required type="number" min={0} step="any" inputMode="decimal" value={product.stock ?? 0} onChange={(e) => updateField("stock", Number(e.target.value))} placeholder="Stock" />
                          <div className="admin-edit-v15-unit-tail">{cleanTextValue(product.unit, "Pcs")}</div>
                        </div>
                        <small className="admin-edit-v15-help">Same stock field as before. Existing Tally/admin stock-source behaviour is unchanged.</small>
                      </div>
                    </section>

                    <section className="admin-edit-v15-section">
                      <h3 className="admin-edit-v15-section-title"><span>6</span>Smart Saving <small style={{ color: "#64748b", fontWeight: 650 }}>(Optional)</small></h3>
                      <label className="admin-edit-v15-toggle">
                        <input
                          type="checkbox"
                          checked={smartSavingEnabled}
                          onChange={(e) => updateField("smartSavingEnabled", e.target.checked)}
                        />
                        <span>Show this product in Smart Saving suggestions</span>
                      </label>

                      {smartSavingEnabled && (
                        <div className="admin-edit-v15-advanced">
                          <div className="admin-edit-v15-two">
                            <div className="admin-edit-v15-field">
                              <label>Cost / Purchase Price</label>
                              <input type="number" min={0} value={(product as any).costPrice || ""} onChange={(e) => updateField("costPrice", Number(e.target.value))} placeholder="Cost / purchase price" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Suggestion Final Price</label>
                              <input type="number" min={0} value={(product as any).smartSavingFinalPrice || ""} onChange={(e) => updateField("smartSavingFinalPrice", Number(e.target.value))} placeholder="Final selling price" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Total Cart Discount</label>
                              <input type="number" min={0} value={(product as any).smartSavingCartDiscount || ""} onChange={(e) => updateField("smartSavingCartDiscount", Number(e.target.value))} placeholder="Total discount distributed to cart" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Discount Per Cart Product</label>
                              <input type="number" min={0} value={(product as any).smartSavingDiscountPerLine || ""} onChange={(e) => updateField("smartSavingDiscountPerLine", Number(e.target.value))} placeholder="Discount per cart product" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Max Products Discounted</label>
                              <input type="number" min={1} max={20} value={(product as any).smartSavingMaxDiscountLines || 3} onChange={(e) => updateField("smartSavingMaxDiscountLines", Number(e.target.value))} placeholder="3" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Minimum Profit</label>
                              <input type="number" min={0} value={(product as any).minSmartSavingProfit ?? 10} onChange={(e) => updateField("minSmartSavingProfit", Number(e.target.value))} placeholder="Minimum profit" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Absolute Minimum Price</label>
                              <input type="number" min={0} value={(product as any).minOfferPrice || ""} onChange={(e) => updateField("minOfferPrice", Number(e.target.value))} placeholder="Minimum final price" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Priority</label>
                              <input type="number" value={(product as any).smartSavingPriority || 0} onChange={(e) => updateField("smartSavingPriority", Number(e.target.value))} placeholder="Higher shows first" />
                            </div>
                          </div>

                          <div className="admin-edit-v15-two">
                            <div className="admin-edit-v15-field">
                              <label>Placement</label>
                              <select value={(product as any).smartSavingPlacement || "both"} onChange={(e) => updateField("smartSavingPlacement", e.target.value)}>
                                <option value="both">Cart and checkout</option>
                                <option value="cart">Cart review only</option>
                                <option value="checkout">Checkout only</option>
                              </select>
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Trigger Match</label>
                              <select value={(product as any).smartSavingTriggerMatch || "any"} onChange={(e) => updateField("smartSavingTriggerMatch", e.target.value)}>
                                <option value="all">Require all triggers</option>
                                <option value="any">Any trigger can match</option>
                              </select>
                            </div>
                          </div>

                          <div className="admin-edit-v15-two">
                            <div className="admin-edit-v15-field">
                              <label>Minimum Cart Lines</label>
                              <input type="number" min={1} value={(product as any).smartSavingMinCartLines || 1} onChange={(e) => updateField("smartSavingMinCartLines", Number(e.target.value))} placeholder="1" />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>Minimum Cart Value</label>
                              <input type="number" min={0} value={(product as any).smartSavingMinCartTotal || ""} onChange={(e) => updateField("smartSavingMinCartTotal", Number(e.target.value))} placeholder="Minimum cart value" />
                            </div>
                          </div>

                          <div className="admin-edit-v15-field">
                            <label>Related Keywords</label>
                            <input value={(product as any).relatedKeywords || ""} onChange={(e) => updateField("relatedKeywords", e.target.value)} placeholder="Example: sugar, tea, bread" />
                          </div>
                          <div className="admin-edit-v15-field">
                            <label>Related Product IDs</label>
                            <input value={Array.isArray((product as any).relatedProductIds) ? (product as any).relatedProductIds.join(",") : ((product as any).relatedProductIds || "")} onChange={(e) => updateField("relatedProductIds", e.target.value)} placeholder="Optional product IDs, comma separated" />
                          </div>

                          <div className="admin-edit-v15-two">
                            <div className="admin-edit-v15-field">
                              <label>Start Date &amp; Time</label>
                              <input type="datetime-local" value={(product as any).smartSavingStartAt || ""} onChange={(e) => updateField("smartSavingStartAt", e.target.value)} />
                            </div>
                            <div className="admin-edit-v15-field">
                              <label>End Date &amp; Time</label>
                              <input type="datetime-local" value={(product as any).smartSavingEndAt || ""} onChange={(e) => updateField("smartSavingEndAt", e.target.value)} />
                            </div>
                          </div>
                          <small className="admin-edit-v15-help">Same Smart Saving controls as before; only their layout and labels are simplified.</small>
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              </div>

              <div className="admin-edit-v15-footer">
                <button type="button" className="admin-edit-v15-cancel" onClick={() => setEditingProduct(null)}>Cancel</button>
                <button className="admin-edit-v15-save" type="submit"><Check className="h-4 w-4" /> Save Changes</button>
              </div>
            </form>
          </section>
        </div>
      );
    }

    return (
      <div className="modal-backdrop" onClick={() => (isEdit ? setEditingProduct(null) : setIsCreateModalOpen(false))}>
        <section className="auth-modal product-form-modal" onClick={(e) => e.stopPropagation()}>
          <button className="sheet-close" onClick={() => (isEdit ? setEditingProduct(null) : setIsCreateModalOpen(false))}><X className="h-4 w-4" /></button>
          <h2>{isEdit ? "Edit product" : "Add product"}</h2>
          <form onSubmit={isEdit ? handleUpdateProduct : handleCreateProduct} className="auth-form">
            {isEdit && (product as any).tallyGivenName && (
              <input disabled value={(product as any).tallyGivenName || ""} placeholder="Tally given name" />
            )}
            <input
              value={(product as any).clientName || ""}
              onChange={(e) => updateField("clientName", e.target.value)}
              placeholder="Client product name optional — this replaces Tally name on website"
            />
            <input
              value={(product as any).imageUrl || ""}
              onChange={(e) => updateField("imageUrl", e.target.value)}
              placeholder="Product image path/URL e.g. /product-images/oil-1l.jpg"
            />
            <input
              value={(product as any).hdImageUrl || ""}
              onChange={(e) => updateField("hdImageUrl", e.target.value)}
              placeholder="HD detail image optional e.g. /product-images/oil-1l-hd.webp"
            />
            <input
              value={(product as any).imagePublicId || ""}
              onChange={(e) => updateField("imagePublicId", e.target.value)}
              placeholder="ImageKit Public ID e.g. products/oil/fortune-sunflower-oil-1l"
            />
            <input
              value={(product as any).imageAlt || ""}
              onChange={(e) => updateField("imageAlt", e.target.value)}
              placeholder="Image alt text e.g. Fortune Sunflower Oil 1L pouch"
            />
            <small className="form-help">
              Upload product image to ImageKit and paste the public ID here. Example: products/oil/dalda-1l. Existing image URL still works.
            </small>
            <input
              value={
                typeof (product as any).packOptionsInputDraft === "string"
                  ? (product as any).packOptionsInputDraft
                  : Array.isArray((product as any).packOptionsGrams)
                    ? (product as any).packOptionsGrams.join(",")
                    : ""
              }
              onChange={(e) => updatePackOptions(e.target.value)}
              placeholder="Pack sizes in grams e.g. 100, 250, 500, 1000"
            />
            {
              /rice/i.test(String((product as any).category || "")) &&
              /^(kg|kgs|kilogram|kilograms)$/i.test(String((product as any).unit || "").trim()) && (
            <div className="goni-admin-fields">
              <label className="ad-active-toggle">
                <input
                  type="checkbox"
                  checked={(product as any).goniEnabled === true}
                  onChange={(e) => updateField("goniEnabled", e.target.checked)}
                  disabled={
                    (product as any).goniDiscountPercent === null ||
                    (product as any).goniDiscountPercent === undefined ||
                    !Number.isFinite(Number((product as any).goniDiscountPercent))
                  }
                />
                <span>Show Goni option for this product</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span>Goni size in kg</span>
                  <select
                    value={String(
                      (product as any).goniManualOverride === true && Number((product as any).goniSizeKg) === 26
                        ? 26
                        : (product as any).goniManualOverride === true && Number((product as any).goniSizeKg) === 30
                          ? 30
                          : (String((product as any).tallyGivenName || product.name || "").match(/\b(26|30)\s*(?:kg|kgs|kilogram|kilograms)\b/i)?.[1] || "30")
                    )}
                    onChange={(e) => updateGoniSizeKg(Number(e.target.value))}
                  >
                    <option value="26">26 kg</option>
                    <option value="30">30 kg</option>
                  </select>
                </label>
                <label>
                  <span>Tally G discount</span>
                  <input
                    type="text"
                    value={
                      (product as any).goniDiscountPercent !== null &&
                      (product as any).goniDiscountPercent !== undefined &&
                      Number.isFinite(Number((product as any).goniDiscountPercent))
                        ? `${(product as any).goniDiscountPercent}%`
                        : "Not found"
                    }
                    readOnly
                  />
                </label>
              </div>

              <small>
                Rice KG products can use a 26 kg or 30 kg Goni. Tally G discount remains the source for the discount.
                Calculated price: {INR.format(calculateGoniPrice(product))}.
              </small>
            </div>
            )}
            <input required value={product.name} onChange={(e) => updateField("name", e.target.value)} placeholder="Tally/Product name" />
            <input required value={product.tallyItemCode} onChange={(e) => updateField("tallyItemCode", e.target.value)} placeholder="Tally item code" />
            <select value={currentProductCategory} onChange={(e) => updateField("category", e.target.value)}>
              {productCategoryOptions.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input required type="number" min={1} value={product.price || ""} onChange={(e) => updateField("price", Number(e.target.value))} placeholder="Price" />
              <input required type="number" min={0} step="any" inputMode="decimal" value={product.stock ?? 0} onChange={(e) => updateField("stock", Number(e.target.value))} placeholder="Stock" />
              <input required value={product.unit} onChange={(e) => updateField("unit", e.target.value)} placeholder="Unit" />
            </div>

            <div className="smart-saving-admin-fields">
              <label className="ad-active-toggle">
                <input
                  type="checkbox"
                  checked={(product as any).smartSavingEnabled !== false}
                  onChange={(e) => updateField("smartSavingEnabled", e.target.checked)}
                />
                <span>Show this product in Smart Saving suggestions</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={0} value={(product as any).costPrice || ""} onChange={(e) => updateField("costPrice", Number(e.target.value))} placeholder="Cost / purchase price" />
                <input type="number" min={0} value={(product as any).smartSavingFinalPrice || ""} onChange={(e) => updateField("smartSavingFinalPrice", Number(e.target.value))} placeholder="Final selling price in suggestion" />
                <input type="number" min={0} value={(product as any).smartSavingCartDiscount || ""} onChange={(e) => updateField("smartSavingCartDiscount", Number(e.target.value))} placeholder="Total discount distributed to cart" />
                <input type="number" min={0} value={(product as any).smartSavingDiscountPerLine || ""} onChange={(e) => updateField("smartSavingDiscountPerLine", Number(e.target.value))} placeholder="Discount per cart product" />
                <input type="number" min={1} max={20} value={(product as any).smartSavingMaxDiscountLines || 3} onChange={(e) => updateField("smartSavingMaxDiscountLines", Number(e.target.value))} placeholder="Max cart products discounted" />
                <input type="number" min={0} value={(product as any).minSmartSavingProfit ?? 10} onChange={(e) => updateField("minSmartSavingProfit", Number(e.target.value))} placeholder="Minimum profit after cart discount" />
                <input type="number" min={0} value={(product as any).minOfferPrice || ""} onChange={(e) => updateField("minOfferPrice", Number(e.target.value))} placeholder="Absolute minimum final price" />
                <input type="number" value={(product as any).smartSavingPriority || 0} onChange={(e) => updateField("smartSavingPriority", Number(e.target.value))} placeholder="Priority: higher shows first" />
              </div>

              <select value={(product as any).smartSavingPlacement || "both"} onChange={(e) => updateField("smartSavingPlacement", e.target.value)}>
                <option value="both">Show in cart and checkout</option>
                <option value="cart">Show only in cart review</option>
                <option value="checkout">Show only in checkout</option>
              </select>

              <select value={(product as any).smartSavingTriggerMatch || "any"} onChange={(e) => updateField("smartSavingTriggerMatch", e.target.value)}>
                <option value="all">Require all entered trigger keywords/product IDs</option>
                <option value="any">Show when any entered trigger matches</option>
              </select>

              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={1} value={(product as any).smartSavingMinCartLines || 1} onChange={(e) => updateField("smartSavingMinCartLines", Number(e.target.value))} placeholder="Minimum cart product lines" />
                <input type="number" min={0} value={(product as any).smartSavingMinCartTotal || ""} onChange={(e) => updateField("smartSavingMinCartTotal", Number(e.target.value))} placeholder="Minimum cart value" />
              </div>

              <input value={(product as any).relatedKeywords || ""} onChange={(e) => updateField("relatedKeywords", e.target.value)} placeholder="Show when cart contains names/keywords e.g. sugar, tea, bread" />
              <input value={Array.isArray((product as any).relatedProductIds) ? (product as any).relatedProductIds.join(",") : ((product as any).relatedProductIds || "")} onChange={(e) => updateField("relatedProductIds", e.target.value)} placeholder="Optional exact related product IDs, comma separated" />

              <div className="grid grid-cols-2 gap-2">
                <input type="datetime-local" value={(product as any).smartSavingStartAt || ""} onChange={(e) => updateField("smartSavingStartAt", e.target.value)} aria-label="Suggestion start date and time" />
                <input type="datetime-local" value={(product as any).smartSavingEndAt || ""} onChange={(e) => updateField("smartSavingEndAt", e.target.value)} aria-label="Suggestion end date and time" />
              </div>

              <small className="form-help">
                Manual control only: you choose the product, final selling price, cart discount, placement and trigger. Behaviour is logged for reports but never changes these settings automatically.
              </small>
            </div>

            <small className="form-help">Stock edited here becomes Supreme/Admin stock and will be shown on home product cards. For fastest loading with premium quality: use a small WebP thumbnail for cards and an HD WebP/AVIF image for product detail.</small>
            <textarea
              rows={3}
              maxLength={2000}
              value={String((product as any).publicDescription || "")}
              onChange={(e) => updateField("publicDescription", e.target.value)}
              placeholder="Customer product description"
            />
            <button className="primary-action" type="submit">{isEdit ? "Save changes" : "Add item"}</button>
          </form>
        </section>
      </div>
    );
  }

  function OfflineSavedCard() {
    return (
      <div className="offline-card">
        <span>No internet</span>
        <h2>Your cart is saved.</h2>
        <p>When internet returns, refresh price and stock before placing order.</p>
        <div className="cart-item compact">
          <span className="cart-art">{productEmoji(cart[0]?.product)}</span>
          <div>
            <h3>{cart[0]?.product.name || "Saved item"}</h3>
            <p>Saved locally</p>
          </div>
          <strong>{cartItemCount}</strong>
        </div>
      </div>
    );
  }

  function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
    return (
      <div className={`summary-row ${strong ? "strong" : ""}`}>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    );
  }

  function Step({ title, text, done = false }: { title: string; text: string; done?: boolean }) {
    return (
      <div className="track-step">
        <span className={done ? "done" : ""}>{done ? <Check className="h-3.5 w-3.5" /> : ""}</span>
        <div>
          <strong>{title}</strong>
          <p>{text}</p>
        </div>
      </div>
    );
  }
}

function LoadingCard({ text }: { text: string }) {
  return (
    <div className="empty-card">
      <RefreshCw className="h-8 w-8 animate-spin text-emerald-700" />
      <h2>{text}</h2>
    </div>
  );
}

function EmptyCard({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="empty-card">
      <div className="empty-icon">{icon}</div>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}
