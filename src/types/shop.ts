export type CategoryFilter = "todas" | "desenhos" | "mandalas" | "mobiles";

export type ArtStatus = "disponivel" | "vendida";

export type ShippingOption = "uberaba" | "retirada";

export interface ArtMedia {
  type: "image" | "video";
  src: string;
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
}

export interface UserAccount {
  id: string;
  login: string;
  fullName: string;
  birthDate: string;
  cpf: string;
  whatsapp: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
  avatarUrl: string;
  createdAt: string;
}

export interface UserRegistrationInput {
  login: string;
  fullName: string;
  birthDate: string;
  cpf: string;
  whatsapp: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
  avatarUrl?: string;
}

export interface UserProfileUpdateInput {
  login: string;
  fullName: string;
  birthDate: string;
  whatsapp: string;
  password: string;
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
  avatarUrl?: string;
}

export interface CartItem {
  artId: number;
  title: string;
  price: string;
  priceValue: number;
  cover: string;
  measures: string;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  userId: string;
  items: CartItem[];
  subtotalValue: number;
  shippingOption: ShippingOption;
  shippingValue: number;
  totalValue: number;
  pixKey: string;
  pixPayload: string;
  createdAt: string;
  paidAt?: string;
  status: "pendente_pagamento" | "pago";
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
