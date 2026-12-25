export type Localized = string | Record<string, string> | null | undefined;
export type BookFormat = 'AUDIO' | 'EBOOK';
export type AccessType = 'FREE' | 'SUBSCRIPTION' | 'PURCHASE';

export interface Author {
  id: string;
  name: Localized;
  photoUrl: string | null;
}
export interface Category {
  id: string;
  name: Localized;
  iconUrl: string | null;
}
export interface Edition {
  id: string;
  format: BookFormat;
  narrator: string | null;
  durationSeconds: number | null;
  pageCount: number | null;
  hasPreview: boolean;
}
export interface Book {
  id: string;
  slug: string | null;
  title: Localized;
  description: Localized;
  coverUrl: string | null;
  accessType: AccessType;
  price: number | null;
  ebookPrice: number | null;
  audioPrice: number | null;
  avgRating: string;
  reviewCount: number;
  authors: Author[];
  categories: Category[];
  editions: Edition[];
  isSaved: boolean;
  myProgress?: { percent: number; status: string } | null;
}
export interface Banner {
  id: string;
  title: Localized;
  subtitle: Localized;
  imageUrl: string | null;
  targetBookId: string | null;
  targetUrl: string | null;
  backgroundColor: string | null;
}
export interface Page<T> {
  items: T[];
  meta?: { total: number; page: number; totalPages: number; hasNextPage: boolean };
}
export interface Me {
  id: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
  linkedAccounts?: Array<{ provider: string; identifier: string }>;
}
export interface Tokens {
  accessToken: string;
  refreshToken: string;
}
export interface AuthResult {
  user: { id: string; fullName: string | null; phone: string | null };
  tokens: Tokens;
}
export interface Plan {
  id: string;
  name?: Localized;
  title?: Localized;
  description?: Localized;
  price: number;
  oldPrice?: number | null;
  periodDays: number;
}
export interface Subscription {
  id: string;
  status: string;
  expiresAt: string | null;
}
