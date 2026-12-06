import type { User, Product, Order, TallyStatusResponse } from "./types";

const API_BASE = "/api";

export type InvoiceLayoutStyle = "classic" | "modern" | "minimal";

export type InvoiceSettings = {
  businessName: string;
  invoiceTitle: string;
  invoicePrefix: string;
  logoUrl: string;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  terms: string;
  returnPolicy: string;
  footerNote: string;
  signatureLabel: string;
  layout: InvoiceLayoutStyle;
  accentColor: string;
  showGstBreakup: boolean;
  defaultGstPercent: number;
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`The store API returned an unexpected response (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    throw Object.assign(new Error(data?.error || `The store API returned HTTP ${res.status}.`), { code: data?.code });
  }

  return data as T;
}

async function requestDownload(path: string): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const text = await res.text();
    let message = text || `Download failed with status ${res.status}`;
    try {
      const data = JSON.parse(text);
      message = data.error || data.message || message;
    } catch {
      // Keep plain response text.
    }
    throw new Error(message);
  }

  const disposition = res.headers.get("Content-Disposition") || "";
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  return {
    blob: await res.blob(),
    filename: filenameMatch?.[1] || "invoice.pdf",
  };
}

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

export type SupremeSystemControls = {
  success: boolean;
  changed?: boolean;
  autoSyncMinutes: 5 | 10 | 30 | 60;
  allowedAutoSyncMinutes: number[];
  nextAutoTallySyncAt: string;
  lastAutoTallySyncAt: string;
  maintenance: boolean;
  maintenanceUpdatedAt: string;
  maintenanceUpdatedBy: string;
};

export type PublicSystemStatus = {
  maintenance: boolean;
  message: string;
  updatedAt: string;
  supremeAccess?: boolean;
};


export type SupremeRateListConfig = {
  success: boolean;
  title: string;
  selectedProductIds: string[];
  fixedPhotoProductIds: string[];
  updatedAt: string;
  updatedBy: string;
  items: Array<{
    id: string;
    name: string;
    price: number;
  }>;
  fixedPhotoItems: Array<{
    id: string;
    name: string;
    price: number;
  }>;
};

export type CheckoutPolicySettings = {
  success?: boolean;
  title: string;
  checkboxLabel: string;
  policyText: string;
  version: string;
  updatedAt: string;
  updatedBy: string;
};

export type AdminOrderReport = {
  totalOrders: number;
  totalRevenue: number;
  statusCounts: Record<OrderFlowStatus, number>;
  attentionRequired: number;
  snoozed: number;
  unseen: number;
  averageTakeMinutes: number;
  averageShipMinutes: number;
  averageDeliveryMinutes: number;
  generatedAt: string;
};

export type TallyPriceInspectionResult = {
  success: boolean;
  company: string;
  inspectedAt: string;
  query: string;
  totalStockItemsRead: number;
  configuredPriceLevel?: string;
  fetchTimeoutMs?: number;
  matches: Array<{
    rawTallyName: string;
    websiteName: string;
    parentGroup: string;
    score: number;
  }>;
  inspection: {
    identity: {
      rawTallyName: string;
      websiteName: string;
      parentGroup: string;
      websiteCategory: string;
      rootGroup: string;
      groupChain: string[];
      stock: number;
      unit: string;
    };
    exactTallyValues: {
      directName: unknown;
      directParent: unknown;
      directClosingBalance: unknown;
      directBaseUnits: unknown;
      pricingTexts: string[];
    };
    mrp: {
      selectedValue: number;
      selectedSource: string;
      valid: boolean;
      selectedCandidate: {
        value: number;
        effectiveAt: string | null;
        source: string;
        order: number;
      } | null;
      candidates: Array<{
        value: number;
        effectiveAt: string | null;
        source: string;
        order: number;
      }>;
      rawMrpBranches: Array<{ path: string; value: unknown }>;
    };
    discounts: {
      sourceGroup: string;
      selectedPriceLevel?: string;
      configuredPriceLevel?: string;
      availablePriceLevels?: string[];
      rawRows: Array<{
        fromGrams: number | null;
        toGrams: number | null;
        exactGrams: number | null;
        discountPercent: number;
        source: string;
        priceLevel: string;
        sourcePath: string;
        order: number;
        effectiveAt?: number | null;
        effectiveDateText?: string;
      }>;
      normalizedRows: Array<{
        fromGrams: number | null;
        toGrams: number | null;
        exactGrams: number | null;
        discountPercent: number;
        source: string;
        priceLevel: string;
        sourcePath: string;
        order: number;
        effectiveAt?: number | null;
        effectiveDateText?: string;
      }>;
    };
    calculations: Array<{
      grams: number;
      packLabel: string;
      quantityMrp: number;
      discountPercent: number;
      discountAmount: number;
      beforeRound: number;
      finalSellingPrice: number;
    }>;
    rawItemJson: string;
    rawMrpBranchesJson: string;
    rawDiscountGroupJson: string;
  };
};


export type TallyPriceAuditResult = {
  success: boolean;
  auditVersion: string;
  company: string;
  auditedAt: string;
  configuredPriceLevel?: string;
  totalTallyItemsRead?: number;
  totalWebsiteProducts?: number;
  summary: {
    totalChecked: number;
    pass: number;
    mismatch: number;
    review: number;
    missing: number;
    excluded: number;
    safeToRepair: number;
  };
  items: Array<{
    id: string;
    rawTallyName: string;
    websiteName: string;
    parentGroup: string;
    websiteCategory: string;
    unit: string;
    unitKind: string;
    stock: number;
    mrp: number;
    mrpValid: boolean;
    mrpSource: string;
    descriptionText: string;
    descriptionSource: string;
    descriptionConfidence: "HIGH" | "MEDIUM" | "NONE";
    expectedBasePrice: number | null;
    websiteBasePrice: number | null;
    websiteOneKgPackPrice: number | null;
    baseDifference: number | null;
    expectedGoniPrice: number | null;
    websiteGoniPrice: number | null;
    goniDifference: number | null;
    goniSizeKg: number | null;
    goniEnabledOnWebsite: boolean;
    safeToRepair: boolean;
    websitePricingSource: string;
    websitePricingStatus: string;
    status: "PASS" | "MISMATCH" | "REVIEW" | "MISSING";
    reason: string;
  }>;
};

export const api = {
  async downloadOrderInvoice(orderId: string): Promise<{ blob: Blob; filename: string }> {
    return requestDownload(`/orders/${encodeURIComponent(orderId)}/invoice.pdf`);
  },

  async getInvoiceSettings(): Promise<{ success: boolean; settings: InvoiceSettings }> {
    return request<{ success: boolean; settings: InvoiceSettings }>("/supreme/invoice-settings");
  },

  async updateInvoiceSettings(settings: InvoiceSettings): Promise<{ success: boolean; settings: InvoiceSettings }> {
    return request<{ success: boolean; settings: InvoiceSettings }>("/supreme/invoice-settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  },

  async getSupremeRateListConfig(): Promise<SupremeRateListConfig> {
    return request<SupremeRateListConfig>("/supreme/rate-list");
  },

  async updateSupremeRateListConfig(payload: {
    title: string;
    selectedProductIds: string[];
    selectedItems: Array<{ id: string; name: string; price: number }>;
    fixedPhotoProductIds: string[];
    fixedPhotoItems: Array<{ id: string; name: string; price: number }>;
  }): Promise<SupremeRateListConfig> {
    return request<SupremeRateListConfig>("/supreme/rate-list", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async downloadSupremeRateListExcel(): Promise<{ blob: Blob; filename: string }> {
    return requestDownload("/supreme/rate-list/export.xlsx");
  },

  async downloadInvoicePreview(): Promise<{ blob: Blob; filename: string }> {
    return requestDownload("/supreme/invoice-preview.pdf");
  },

  async getCheckoutPolicy(): Promise<CheckoutPolicySettings> {
    return request<CheckoutPolicySettings>("/checkout-policy");
  },

  async getSupremeCheckoutPolicy(): Promise<CheckoutPolicySettings> {
    return request<CheckoutPolicySettings>("/supreme/checkout-policy");
  },

  async updateSupremeCheckoutPolicy(payload: {
    title: string;
    checkboxLabel: string;
    policyText: string;
  }): Promise<CheckoutPolicySettings> {
    return request<CheckoutPolicySettings>("/supreme/checkout-policy", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async getPublicSystemStatus(): Promise<PublicSystemStatus> {
    return request<PublicSystemStatus>("/system/status");
  },

  async getSupremeSystemControls(): Promise<SupremeSystemControls> {
    return request<SupremeSystemControls>("/supreme/system-controls");
  },

  async updateSupremeSystemControls(payload: {
    autoSyncMinutes?: 5 | 10 | 30 | 60;
    maintenance?: boolean;
  }): Promise<SupremeSystemControls> {
    return request<SupremeSystemControls>("/supreme/system-controls", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  // Authentication Gateway
  async getCurrentUser(): Promise<{ user: User | null }> {
    return request<{ user: User | null }>("/auth/me");
  },

  async customerPinLogin(name: string, phone: string, pin: string, privacyAccepted: boolean, noticeVersion: string, legacyPassword?: string) {
    return request<{ success: boolean; status: "created" | "authenticated"; user: User }>("/auth/customer/pin", {
      method: "POST",
      body: JSON.stringify({ name, phone, pin, privacyAccepted, noticeVersion, legacyPassword }),
    });
  },

  async updateCustomerPhone(phone: string, pin: string) {
    return request<{ success: boolean; user: User }>("/privacy/phone", {
      method: "PUT",
      body: JSON.stringify({ phone, pin }),
    });
  },

  async setCustomerPin(customerId: string, pin: string) {
    return request<{ success: boolean; customerId: string; pinConfigured: boolean }>(
      `/supreme/customers/${encodeURIComponent(customerId)}/pin`,
      { method: "PUT", body: JSON.stringify({ pin }) }
    );
  },

  async login(loginNumber: string, password: string, managementOnly = false): Promise<{ success: boolean; user: User }> {
    return request<{ success: boolean; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ loginNumber, password, managementOnly }),
    });
  },

  async register(name: string, email: string, password: string, phone: string): Promise<{ success: boolean; user: User }> {
    return request<{ success: boolean; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, phone, number: phone, loginNumber: phone }),
    });
  },

  async googleLogin(credential: string): Promise<{ success: boolean; user: User }> {
    return request<{ success: boolean; user: User }>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    });
  },

  async logout(): Promise<{ success: boolean }> {
    return request<{ success: boolean }>("/auth/logout", {
      method: "POST",
    });
  },

  // E-Commerce Inventory CRUD
  async getProducts(): Promise<{ products: Product[] }> {
    return request<{ products: Product[] }>("/products");
  },

  async getProductForEditing(productId: string): Promise<{ product: Product }> {
    return request<{ product: Product }>(`/admin/products/${encodeURIComponent(productId)}`);
  },

  async saveProductPlacement(productOrder: string[]): Promise<{ success: boolean; productOrder: string[] }> {
    return request<{ success: boolean; productOrder: string[] }>("/admin/product-placement", {
      method: "PUT",
      body: JSON.stringify({ productOrder }),
    });
  },

  async createProduct(payload: Omit<Product, "id" | "syncStatus">): Promise<{ success: boolean; product: Product }> {
    return request<{ success: boolean; product: Product }>("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(id: string, payload: Partial<Product>): Promise<{ success: boolean; product: Product }> {
    return request<{ success: boolean; product: Product }>(`/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async deleteProduct(id: string): Promise<{ success: boolean; id: string }> {
    return request<{ success: boolean; id: string }>(`/products/${id}`, {
      method: "DELETE",
    });
  },

  // Checkout & Order Placement (AES-256 protected)
  async checkout(
    items: any[],
    paymentMethod: string,
    sessionId?: string,
    checkoutRequestId?: string,
    deliveryAddress?: string,
    deliveryArea?: string,
    customerPhone?: string,
    policyAccepted?: boolean,
    policyVersion?: string,
    deliveryWithinFiveKmConfirmed?: boolean
  ): Promise<{
    success: boolean;
    orderId: string;
    orderNumber: string;
    orderStatus: OrderFlowStatus;
    totalAmount: number;
    deliveryAddress?: string;
    customerPhone?: string;
    expectedDelivery?: string;
    tallyStatus: string;
    vouchId?: string;
    replayed?: boolean;
    paymentStatus?: "paid" | "pay_on_delivery";
    paymentProviderOrderId?: string;
    receiptToken?: string;
    thankYouUrl?: string;
    deliveryFee?: number;
    whatsappConfirmation?: {
      redirectUrl: string;
      message: string;
      invoiceUrl: string;
      customerPhone: string;
      deliveryStatus: string;
    };
  }> {
    return request("/checkout", {
      method: "POST",
      headers: checkoutRequestId ? { "X-Idempotency-Key": checkoutRequestId } : undefined,
      body: JSON.stringify({
        items,
        paymentMethod,
        sessionId,
        checkoutRequestId,
        deliveryAddress,
        deliveryArea,
        customerPhone,
        policyAccepted,
        policyVersion,
        deliveryWithinFiveKmConfirmed,
      }),
    });
  },

  async getPublicThankYou(token: string): Promise<{
    success: boolean;
    receipt: {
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
  }> {
    return request(`/public/orders/thank-you/${encodeURIComponent(token)}`);
  },

  async getOrders(): Promise<{ orders: Order[] }> {
    return request<{ orders: Order[] }>("/orders");
  },

  async getAdminOrderAlerts(limit = 25): Promise<{
    orders: AdminOrderAlertSummary[];
    attentionCount: number;
    snoozedCount: number;
    unseenCount: number;
    compulsory: boolean;
    serverTime: string;
  }> {
    const safeLimit = Math.max(1, Math.min(50, Math.round(Number(limit || 25))));
    return request<{
      orders: AdminOrderAlertSummary[];
      attentionCount: number;
      snoozedCount: number;
      unseenCount: number;
      compulsory: boolean;
      serverTime: string;
    }>(`/admin/order-alert-status?limit=${safeLimit}`);
  },

  async markAdminOrderSeen(orderId: string): Promise<{ success: boolean; order: Order }> {
    return request<{ success: boolean; order: Order }>(
      `/admin/orders/${encodeURIComponent(orderId)}/seen`,
      {
        method: "POST",
        body: JSON.stringify({}),
      }
    );
  },

  async snoozeAdminOrder(
    orderId: string,
    minutes = 5
  ): Promise<{ success: boolean; order: Order; snoozedUntil: string; minutes: number }> {
    return request<{ success: boolean; order: Order; snoozedUntil: string; minutes: number }>(
      `/admin/orders/${encodeURIComponent(orderId)}/snooze`,
      {
        method: "POST",
        body: JSON.stringify({ minutes }),
      }
    );
  },

  async updateAdminOrderStatus(
    orderId: string,
    status: Exclude<OrderFlowStatus, "placed">
  ): Promise<{ success: boolean; changed: boolean; order: Order; report: AdminOrderReport }> {
    return request<{ success: boolean; changed: boolean; order: Order; report: AdminOrderReport }>(
      `/admin/orders/${encodeURIComponent(orderId)}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    );
  },

  async getAdminOrderReport(): Promise<{ success: boolean; report: AdminOrderReport }> {
    return request<{ success: boolean; report: AdminOrderReport }>(
      "/admin/orders/report"
    );
  },

  // Tally Gold Manage Portal
  async getTallyStatus(): Promise<TallyStatusResponse> {
    return request<TallyStatusResponse>("/tally/status");
  },

  async inspectTallyPriceValues(
    query: string
  ): Promise<TallyPriceInspectionResult> {
    return request<TallyPriceInspectionResult>(
      `/tally/price-inspector?query=${encodeURIComponent(query.trim())}`
    );
  },

  async auditTallyPrices(): Promise<TallyPriceAuditResult> {
    return request<TallyPriceAuditResult>("/tally/price-audit");
  },

  async getTallyCodes(): Promise<{
    success: boolean;
    rootGroup: string;
    subgroups: string[];
    availableSubgroups?: string[];
    codes: string[];
    codeText: string;
    categoryMap: Record<string, string>;
    imageMap?: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>;
    categoryOrder?: string[];
    packOptionMap?: Record<string, number[]>;
    pricingBatchMap?: Record<string, "A" | "B" | "C">;
  }> {
    return request("/tally/codes");
  },

  async discoverTallyWebsiteGroups(
    rootGroup: string
  ): Promise<{
    success: boolean;
    rootGroup: string;
    subgroups: string[];
    rootFound: boolean;
    pricingBatchMap?: Record<string, "A" | "B" | "C">;
  }> {
    return request(
      `/tally/website-groups?rootGroup=${encodeURIComponent(rootGroup || "Website Items")}`
    );
  },

  async saveTallyCodes(
    rootGroup: string,
    subgroups: string[],
    pricingBatchMap: Record<string, "A" | "B" | "C"> = {}
  ): Promise<{
    success: boolean;
    rootGroup: string;
    subgroups: string[];
    availableSubgroups?: string[];
    codes: string[];
    codeText: string;
    categoryMap: Record<string, string>;
    imageMap?: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>;
    categoryOrder?: string[];
    packOptionMap?: Record<string, number[]>;
    pricingBatchMap?: Record<string, "A" | "B" | "C">;
    removedProductsCount?: number;
  }> {
    return request("/tally/codes", {
      method: "PUT",
      body: JSON.stringify({ rootGroup, subgroups, pricingBatchMap }),
    });
  },

  async triggerTallySync(
    rootGroup?: string,
    subgroups: string[] = [],
    pricingBatchMap: Record<string, "A" | "B" | "C"> = {}
  ): Promise<{
    success: boolean;
    count: number;
    updatedCount: number;
    rootGroup?: string;
    subgroups?: string[];
    codes?: string[];
    pricingBatchMap?: Record<string, "A" | "B" | "C">;
  }> {
    return request("/tally/sync-now", {
      method: "POST",
      body: JSON.stringify(
        rootGroup ? { rootGroup, subgroups, pricingBatchMap } : {}
      ),
    });
  },

  async getStorefrontCategoryButtons(): Promise<{ success: boolean; rootGroup?: string; subgroups?: string[]; codes: string[]; codeText: string; categoryMap: Record<string, string>; imageMap: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>; categoryOrder?: string[]; packOptionMap?: Record<string, number[]> }> {
    return request<{ success: boolean; rootGroup?: string; subgroups?: string[]; codes: string[]; codeText: string; categoryMap: Record<string, string>; imageMap: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>; categoryOrder?: string[]; packOptionMap?: Record<string, number[]> }>("/storefront-category-buttons");
  },

  async saveCategoryButtonImages(
    imageMap: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>,
    categoryOrder: string[]
  ): Promise<{ success: boolean; imageMap: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>; categoryOrder: string[]; codes: string[]; categoryMap: Record<string, string> }> {
    return request<{ success: boolean; imageMap: Record<string, { imageUrl?: string; imagePublicId?: string; alt?: string }>; categoryOrder: string[]; codes: string[]; categoryMap: Record<string, string> }>("/admin/category-button-images", {
      method: "PUT",
      body: JSON.stringify({ imageMap, categoryOrder }),
    });
  },

  async getCategoryPackOptions(): Promise<{ success: boolean; codes: string[]; categoryMap: Record<string, string>; packOptionMap: Record<string, number[]> }> {
    return request<{ success: boolean; codes: string[]; categoryMap: Record<string, string>; packOptionMap: Record<string, number[]> }>("/admin/category-pack-options");
  },

  async saveCategoryPackOptions(
    packOptionMap: Record<string, number[]>
  ): Promise<{ success: boolean; codes: string[]; categoryMap: Record<string, string>; packOptionMap: Record<string, number[]>; updatedProductsCount?: number }> {
    return request<{ success: boolean; codes: string[]; categoryMap: Record<string, string>; packOptionMap: Record<string, number[]>; updatedProductsCount?: number }>("/admin/category-pack-options", {
      method: "PUT",
      body: JSON.stringify({ packOptionMap }),
    });
  },

  async toggleTallyConnection(): Promise<{ success: boolean; status: "online" | "offline" }> {
    return request<{ success: boolean; status: "online" | "offline" }>("/tally/toggle-connection", {
      method: "POST",
    });
  },

  // Direct XML posting to test diagnostic XML flow (the DIY XML API endpoint)
  async postDirectXML(rawXml: string): Promise<string> {
    const res = await fetch("/api/tally-gateway", {
      method: "POST",
      headers: {
        "Content-Type": "text/xml",
      },
      body: rawXml,
    });
    return res.text();
  },
};
