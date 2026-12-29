export type ArtCategory = "desenhos" | "mandalas" | "mobiles";
export type CategoryFilter = "todas" | ArtCategory;
export type ArtStatus = "disponivel" | "vendida";
export type ShippingOption = "uberaba" | "correios";
export type ShippingPackageFormat = "box" | "roll" | "packet";
export type PaymentMethod = "pix" | "credit_card";
export type OrderDeliveryStatus = "pendente" | "entregue";
export type CouponType = "discount" | "shipping";
export type CouponStatus = "available" | "used";

export interface ArtShippingSpec {
  weightKg: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
  format?: ShippingPackageFormat;
  declaredValue?: boolean;
  isFragile?: boolean;
}

export interface ShippingQuoteOption {
  id: string;
  code?: string;
  serviceName: string;
  name?: string;
  label?: string;
  price: number;
  value?: number;
  deliveryDays: number;
  days?: number;
  isEstimated?: boolean;
  error?: string;
}

export interface InstallmentOption {
  installments: number;
  installmentAmount?: number;
  installmentValue?: number;
  totalAmount?: number;
  totalValue?: number;
  recommendedMessage?: string;
  label?: string;
}

export interface ArtItem {
  id: number;
  title: string;
  category: ArtCategory;
  measures: string;
  description: string;
  price: string;
  priceValue: number;
  status: ArtStatus;
  cover: string;
  shippingSpec?: ArtShippingSpec;
  media: Array<
    | { type: "image"; src: string }
    | { type: "video"; src: string; mobileSrc?: string }
  >;
}

export interface UserCoupon {
  id: string;
  userId: string;
  type: CouponType;
  title: string;
  description: string;
  amount: number;
  sourceKey: string;
  firstPurchaseOnly: boolean;
  minLevel: number;
  status: CouponStatus;
  usedOrderId?: string | null;
  usedAt?: string | null;
  createdAt: string;
}

export interface AppliedCouponsSummary {
  discountCouponId?: string | null;
  shippingCouponId?: string | null;
  discountCouponAmount?: number;
  shippingCouponAmount?: number;
  eligibleSubtotal?: number;
}

export interface UserAddress {
  cep?: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city?: string;
  state?: string;
  cityState: string;
}

export interface UserAccount {
  id: string;
  login: string;
  email: string;
  fullName: string;
  birthDate: string;
  cpf: string;
  whatsapp: string;
  phone?: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
  avatarUrl: string;
  createdAt: string;
  address?: UserAddress;
}

export interface UserRegistrationInput {
  login?: string;
  email?: string;
  fullName: string;
  birthDate?: string;
  cpf?: string;
  whatsapp?: string;
  phone?: string;
  password: string;
  street?: string;
  number?: string;
  neighborhood?: string;
  cityState?: string;
  avatarUrl?: string;
  address?: Partial<UserAddress>;
}

export interface UserProfileUpdateInput {
  login?: string;
  email?: string;
  fullName?: string;
  birthDate?: string;
  cpf?: string;
  whatsapp?: string;
  phone?: string;
  password?: string;
  street?: string;
  number?: string;
  neighborhood?: string;
  cityState?: string;
  avatarUrl?: string;
  address?: Partial<UserAddress>;
}

export interface CartItem {
  artId: number;
  title: string;
  price: string;
  priceValue: number;
  cover: string;
  measures: string;
  quantity: number;
  category?: ArtCategory;
  shippingSpec?: ArtShippingSpec;
}

export interface OrderRecord {
  id: string;
  userId: string;
  items: CartItem[];
  subtotalValue: number;
  shippingOption: ShippingOption;
  shippingServiceName?: string;
  shippingCep?: string;
  shippingValue: number;
  totalValue: number;
  paymentMethod?: PaymentMethod;
  installments?: number;
  installmentValue?: number;
  mpPaymentId?: string;
  pixKey: string;
  pixPayload: string;
  createdAt: string;
  paidAt?: string;
  status: "pendente_pagamento" | "pago";
  deliveryStatus?: OrderDeliveryStatus;
  deliveredAt?: string;
  appliedDiscountCouponId?: string | null;
  appliedShippingCouponId?: string | null;
  discountCouponAmount?: number;
  shippingCouponAmount?: number;
}

export interface ArtComment {
  id: string;
  artId: number;
  userId: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  createdAt: string;
}

export interface ArtEngagementState {
  likesCountByArt: Record<number, number>;
  likedArtIds: number[];
  commentsByArt: Record<number, ArtComment[]>;
}
