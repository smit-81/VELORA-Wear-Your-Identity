export type Gender = 'men' | 'women';

export type MenCategory =
  | 'T-Shirts'
  | 'Shirts'
  | 'Jeans'
  | 'Trousers'
  | 'Jackets'
  | 'Hoodies'
  | 'Sneakers';

export type WomenCategory =
  | 'Dresses'
  | 'Tops'
  | 'Jeans'
  | 'Trousers'
  | 'Jackets'
  | 'Skirts'
  | 'Handbags';

export type ProductCategory = MenCategory | WomenCategory;

export type CollectionTag = 'new-arrivals' | 'best-sellers' | 'trending' | 'editorial';

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductImage {
  url: string;
  focalPosition: string;
  zoomScale?: number;
  label: string;
}

export interface Product {
  id: string;
  slug: string;
  sku: string;
  name: string;
  subtitle: string;
  description: string;
  materialAndCare: string;
  gender: Gender;
  category: ProductCategory;
  collectionTags: CollectionTag[];
  priceInr: number;
  discountPriceInr: number | null;
  sizes: string[];
  colors: ProductColor[];
  images: ProductImage[];
  rating: number;
  reviewCount: number;
  stock: number;
  featured: boolean;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  priceInr: number;
  discountPriceInr: number | null;
  size: string;
  color: string;
  colorHex: string;
  quantity: number;
  imageUrl: string;
  focalPosition: string;
  category: ProductCategory;
}

export interface Address {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  createdAt: string;
}

export interface Review {
  id: string;
  productId: string;
  productName: string;
  userId?: string;
  authorName: string;
  authorCity: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  fitFeedback: 'Runs Small' | 'True to Size' | 'Runs Large';
  createdAt: string;
}

export type DeliveryMethod = 'standard' | 'express' | 'sameday';
export type PaymentMethod = 'razorpay' | 'upi' | 'card' | 'cod';
export type OrderStatus =
  | 'Confirmed'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export interface OrderItem {
  productId: string;
  slug: string;
  name: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceInr: number;
  imageUrl: string;
  focalPosition: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: Omit<Address, 'id' | 'label' | 'isDefault'>;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  paymentStatus: 'Paid' | 'Pending COD' | 'Failed';
  paymentReference: string;
  promoCode: string | null;
  subtotalInr: number;
  discountInr: number;
  shippingInr: number;
  gstIncludedInr: number;
  totalInr: number;
  status: OrderStatus;
  estimatedDelivery: string;
  trackingCode: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export type EmailDeliveryStatus = 'sent' | 'preview' | 'failed';
export type EmailProvider = 'resend' | 'smtp' | 'none';

export interface EmailLogEntry {
  id: string;
  userId: string;
  toEmail: string;
  toName: string;
  subject: string;
  previewText: string;
  bodyText: string;
  type: 'welcome' | 'signin' | 'order_confirmation' | 'otp';
  status: EmailDeliveryStatus;
  provider: EmailProvider;
  statusMessage: string;
  createdAt: string;
}

export interface WelcomeEmailResult {
  status: EmailDeliveryStatus;
  provider: EmailProvider;
  message: string;
}

export interface FilterState {
  gender: 'all' | Gender;
  collection: 'all' | CollectionTag | 'sale';
  category: string;
  size: string;
  color: string;
  minPrice: number;
  maxPrice: number;
  search: string;
  sort: 'popular' | 'newest' | 'price-asc' | 'price-desc';
}
