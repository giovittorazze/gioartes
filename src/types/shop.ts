export type ArtStatus = "disponivel" | "vendida";
export type ArtCategory = "desenhos" | "mandalas" | "mobiles";
export type CategoryFilter = "todas" | ArtCategory;
export type ShippingOption = "uberaba" | "retirada";
export type OrderStatus = "pendente_pagamento" | "pago";

export interface MediaItem {
  type: "image" | "video";
  src: string;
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
  media: MediaItem[];
}

export interface UserAccount {
  id: string;
  fullName: string; // Obrigatório (*)
  birthDate: string; // Obrigatório (*) YYYY-MM-DD
  cpf: string; // Não pode ser alterado após cadastrar
  whatsapp: string; // Obrigatório (*) com DDD
  password: string; // Obrigatório (*) para login
  street: string;
  number: string;
  neighborhood: string;
  cityState: string;
  avatarUrl: string;
  createdAt: string;
}

export interface UserRegistrationInput {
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
  status: OrderStatus;
}
