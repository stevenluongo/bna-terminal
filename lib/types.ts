export type ProductItem = {
  id: string;
  name: string;
  priceId: string;
  unitAmount: number;
  currency: string;
  image: string | null;
};

export type CartLineInput = {
  priceId?: string;
  name?: string;
  /** cents; only honored for custom (non-priceId) lines */
  amount?: number;
  quantity: number;
};

export type ReaderInfo = {
  id: string;
  label: string;
  status: string;
  deviceType: string;
};

export type PaymentStatus = {
  id: string;
  status: string;
  amount: number;
  tipAmount: number | null;
  declined: boolean;
  declineMessage: string | null;
};

export type TransactionItem = {
  id: string;
  amount: number;
  tipAmount: number | null;
  status: string;
  created: number;
  description: string | null;
  last4: string | null;
  brand: string | null;
  refunded: boolean;
  receiptEmail: string | null;
};
