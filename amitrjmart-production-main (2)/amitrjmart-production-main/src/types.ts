export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "supreme" | "customer";
}

export interface Product {
  id: string;
  tallyItemCode: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  unit: string;
  description: string;
  publicDescription?: string;
  rateDisplayPriority?: "one_kg" | "goni";
  lastSyncedFromTally?: string;
  syncStatus: "synced" | "pending" | "error";
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  items: OrderItem[];
  totalAmount: number;
  paymentMethod: string;
  createdAt: string;
  tallyStatus: "synced" | "pending" | "error";
  tallyVoucherId?: string;
  decryptedPayment?: {
    cardNumber?: string;
    cardHolder?: string;
    expiryDate?: string;
    cvv?: string;
  } | null;
}

export interface TallySyncLog {
  id: string;
  timestamp: string;
  syncType: string;
  status: "success" | "failed";
  recordsCount: number;
  message: string;
}

export interface ChangeLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  user: string;
}

export interface TallyConnectivity {
  status: "online" | "offline";
  ipAddress: string;
  port: number;
  companyName: string;
}

export interface TallyStatusResponse {
  connectivity: TallyConnectivity;
  todayChangesCount: number;
  todayChangesList: ChangeLog[];
  syncStatsToday: {
    total: number;
    success: number;
    failed: number;
    logs: TallySyncLog[];
  };
}
