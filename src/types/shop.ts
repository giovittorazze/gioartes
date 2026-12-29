export type CategoryFilter = "todas" | "desenhos" | "mandalas" | "mobiles";

export type ArtStatus = "disponivel" | "vendida";

export type ShippingOption = "uberaba" | "correios";

export type OrderDeliveryStatus = "pendente" | "entregue";

export type ShippingPackageFormat = "box" | "roll" | "envelope";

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
  serviceName: string;
  price: number;
  deliveryDays: number;
  isEstimated?: boolean;
}

export interface ArtMedia {
  type: "image" | "video";
  src: string;
  mobileSrc?: string;
}

export interface ArtItem {
  id: number;
  title: string;
  category: Exclude<CategoryFilter, "todas">;
  measures: string;
  description: string;
  price: string;
  priceValue: number;
  status: ArtStatus;
  cover: string;
  media: ArtMedia[];
  shippingSpec?: ArtShippingSpec;
}

export interface UserAddress {
  cep?: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city?: string;
  state?: string;
  cityState?: string;
}

export interface UserAccount {
  id: string;
  login?: string;
  email: string;
  fullName: string;
  cpf?: string;
  birthDate?: string;
  phone: string;
  whatsapp?: string;
  password?: string;
  avatarUrl?: string;
  street?: string;
  number?: string;
  neighborhood?: string;
  cityState?: string;
  createdAt?: string;
  address?: {
    cep?: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city?: string;
    state?: string;
    cityState?: string;
  };
}

export interface UserRegistrationInput {
  login?: string;
  email: string;
  fullName: string;
  cpf?: string;
  birthDate?: string;
  phone: string;
  whatsapp?: string;
  password: string;
  avatarUrl?: string;
  street?: string;
  number?: string;
  neighborhood?: string;
  cityState?: string;
  address?: UserAddress;
}

export interface UserProfileUpdateInput {
  login?: string;
  email?: string;
  fullName?: string;
  cpf?: string;
  birthDate?: string;
  phone?: string;
  whatsapp?: string;
  password?: string;
  avatarUrl?: string;
  street?: string;
  number?: string;
  neighborhood?: string;
  cityState?: string;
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
  shippingSpec?: ArtShippingSpec;
}

export type PaymentMethod = "pix" | "credit_card";

export interface InstallmentOption {
  installments: number;
  installmentValue: number;
  totalValue: number;
  recommendedMessage: string;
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
  pixKey?: string;
  pixPayload?: string;
  createdAt: string;
  paidAt?: string;
  status: "pendente_pagamento" | "pago";
  deliveryStatus?: OrderDeliveryStatus;
  deliveredAt?: string;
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
