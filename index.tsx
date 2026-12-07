import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import Svg, {
  Circle,
  G,
  Path,
  Rect,
} from 'react-native-svg';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';

// ============================================================================
// 1. DESIGN TOKENS — MESKEREM HOTEL 3D SHOWCASE + CULINARY MENU THEME
// ============================================================================
const THEME = {
  bg: '#080808',
  bgDeep: '#0A0908',
  stage: '#14120b',
  surface: '#171411',
  surfaceElevated: '#1C1814',
  surfaceMuted: '#241F19',
  border: 'rgba(230, 194, 84, 0.24)',
  borderSubtle: 'rgba(255, 255, 255, 0.1)',
  borderStrong: 'rgba(244, 210, 122, 0.55)',
  gold: '#e6c254',
  goldBright: '#F4D27A',
  goldDark: '#9B7424',
  orange: '#FF6B1A',
  orangeBright: '#FF8A3D',
  orangeDeep: '#D94A00',
  lime: '#B7E32C',
  slate: '#626a8a',
  label: '#8790b0',
  ink: '#eeede8',
  ivory: '#FAF4E8',
  muted: '#A69B88',
  success: '#2E9F68',
  info: '#3B82F6',
  warning: '#E59524',
  purple: '#9B6BFF',
  danger: '#D94B4B',
} as const;

interface ShowcaseDish {
  index: string;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  shortName: string;
  thumbSub: string;
  tagline: string;
  description: string;
  ingredients: string[];
  accentColor: string;
  badgeTextColor: string;
  ribbonColor: string;
  imageKey: 'doro_wot' | 'tibs' | 'shiro' | 'pizza';
  menuItemId: string;
  price: number;
  prepMinutes: number;
}

const SHOWCASE_DISHES: ShowcaseDish[] = [
  {
    index: '01',
    eyebrow: '01 / ETHIOPIAN CLASSIC',
    titleLine1: 'DORO',
    titleLine2: 'WOT',
    shortName: 'Doro Wot',
    thumbSub: 'Aged berbere & egg',
    tagline: 'A little taste of home.',
    description:
      'Slow-simmered free-range chicken in aged red berbere sauce with a farm-fresh egg and warm teff injera.',
    ingredients: ['Free-range Chicken', 'Aged Berbere Spice', 'Niter Kibbeh', 'Farm Egg', 'Teff Injera'],
    accentColor: '#E5B82E',
    badgeTextColor: '#1C1B19',
    ribbonColor: '#ECD37A',
    imageKey: 'doro_wot',
    menuItemId: 'item-doro',
    price: 280,
    prepMinutes: 25,
  },
  {
    index: '02',
    eyebrow: '02 / HIGHLAND ON A PLATE',
    titleLine1: 'SPECIAL',
    titleLine2: 'BEEF TIBS',
    shortName: 'Beef Tibs',
    thumbSub: 'Sizzling prime cuts',
    tagline: 'A taste of Addis.',
    description:
      'Seared prime beef cubes tossed with caramelized red onions, fresh rosemary, green chili, and spicy awaze.',
    ingredients: ['Prime Beef Cubes', 'Red Onions', 'Fresh Rosemary', 'Green Chili', 'Awaze Dip'],
    accentColor: '#2F6540',
    badgeTextColor: '#FAF4E8',
    ribbonColor: '#A9C8AF',
    imageKey: 'tibs',
    menuItemId: 'item-tibs',
    price: 320,
    prepMinutes: 20,
  },
  {
    index: '03',
    eyebrow: '03 / THE SUITE FAVOURITE',
    titleLine1: 'SHIRO',
    titleLine2: 'TEGAMINO',
    shortName: 'Shiro Platter',
    thumbSub: 'Clay-pot chickpea',
    tagline: 'Warm clay-pot comfort.',
    description:
      'Velvety roasted chickpea stew simmered with garlic and berbere in a clay pot alongside crisp flatbread and injera.',
    ingredients: ['Roasted Chickpea Flour', 'Spiced Garlic', 'Crisp Flatbread', 'Teff Injera', 'Lime & Red Onion'],
    accentColor: '#DE7822',
    badgeTextColor: '#FAF4E8',
    ribbonColor: '#F3B882',
    imageKey: 'shiro',
    menuItemId: 'item-shiro',
    price: 180,
    prepMinutes: 15,
  },
  {
    index: '04',
    eyebrow: '04 / MESKEREM CLASSIC',
    titleLine1: 'ARTISAN',
    titleLine2: 'PIZZA',
    shortName: 'Artisan Pizza',
    thumbSub: 'Wood-fired sourdough',
    tagline: 'Comfort in every bowl & slice.',
    description:
      'Hand-stretched sourdough baked crisp with San Marzano tomato sauce, fresh mozzarella medallions, and sweet basil.',
    ingredients: ['Sourdough Crust', 'San Marzano Tomato', 'Fresh Mozzarella', 'Sweet Basil', 'Extra Virgin Olive Oil'],
    accentColor: '#B83424',
    badgeTextColor: '#FAF4E8',
    ribbonColor: '#DF958A',
    imageKey: 'pizza',
    menuItemId: 'item-pizza',
    price: 350,
    prepMinutes: 18,
  },
];

// ============================================================================
// 2. STRICT TYPESCRIPT DOMAIN MODELS (NO `any`)
// ============================================================================
type PortalMode = 'showcase' | 'customer' | 'kitchen' | 'manager';

type CustomerScreen =
  | 'splash'
  | 'qr_scanner'
  | 'manual_room'
  | 'menu_home'
  | 'categories'
  | 'food_details'
  | 'cart'
  | 'checkout'
  | 'success'
  | 'tracking'
  | 'guest_info';

type KitchenScreen = 'login' | 'dashboard' | 'order_details' | 'order_history' | 'profile';

type ManagerScreen =
  | 'login'
  | 'dashboard'
  | 'menu'
  | 'menu_edit'
  | 'categories'
  | 'rooms'
  | 'qr_codes'
  | 'orders'
  | 'staff'
  | 'reports'
  | 'notifications'
  | 'settings';

type StaffRole = 'kitchen' | 'manager';
type RoomStatus = 'Available' | 'Occupied' | 'Maintenance';
type OrderStatus = 'Pending' | 'Accepted' | 'Preparing' | 'Ready' | 'Delivered' | 'Cancelled';

interface Room {
  id: string;
  room_number: string;
  floor_label: string;
  status: RoomStatus;
  qr_token: string;
}

interface MenuCategory {
  id: string;
  name: string;
  sort_order: number;
  active: boolean;
}

interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  image_url: string | null;
  local_image_key?: string;
  available: boolean;
  featured: boolean;
  prep_minutes: number;
}

interface CartLine {
  menu_item_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  note: string;
  image_url: string | null;
  local_image_key?: string;
}

interface OrderItemSnapshot {
  id: string;
  menu_item_id: string | null;
  item_name_snapshot: string;
  unit_price_snapshot: number;
  quantity: number;
  line_total: number;
  note: string;
}

interface OrderRecord {
  id: string;
  order_number: string;
  room_id: string;
  room_number: string;
  customer_note: string;
  status: OrderStatus;
  subtotal: number;
  total: number;
  tracking_token: string;
  idempotency_key: string;
  cancellation_reason: string | null;
  created_at: string;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  items: OrderItemSnapshot[];
}

interface StaffProfile {
  id: string;
  email: string;
  full_name: string;
  role: StaffRole;
  active: boolean;
  created_at: string;
}

interface NotificationItem {
  id: string;
  recipient_profile_id: string | null;
  recipient_role: StaffRole | null;
  order_id: string | null;
  type: string;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

interface AuditLogItem {
  id: string;
  actor_id: string | null;
  actor_label: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

interface HotelInfo {
  name: string;
  tagline: string;
  subtitle: string;
  currency: string;
  phone: string;
  address: string;
}

interface NotificationPreferences {
  new_order: boolean;
  order_status: boolean;
  low_stock_alerts: boolean;
}

// ============================================================================
// 3. SUPABASE CLIENT INITIALIZATION (ANON KEY ONLY — NEVER SERVICE ROLE)
// ============================================================================
const SUPABASE_URL =
  typeof process !== 'undefined' ? (process.env?.EXPO_PUBLIC_SUPABASE_URL ?? '') : '';
const SUPABASE_ANON_KEY =
  typeof process !== 'undefined' ? (process.env?.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '') : '';
const IS_SUPABASE_CONFIGURED =
  SUPABASE_URL.startsWith('https://') &&
  !SUPABASE_URL.includes('your-project-ref') &&
  SUPABASE_ANON_KEY.length > 20;

const supabase: SupabaseClient | null = IS_SUPABASE_CONFIGURED
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

async function safeGetItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function safeSetItem(key: string, val: string): Promise<void> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, val);
      return;
    }
    await AsyncStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

// ============================================================================
// 4. LOCAL ASSETS & DEMO FALLBACK DATA (ONLY USED WHEN ENV VARS ABSENT)
// ============================================================================
const KITCHEN_LOGIN_IMAGE =
  'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=1400&q=80';
const MANAGER_LOGIN_IMAGE =
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1400&q=80';
const SERIF_FONT = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' });

const LOCAL_IMAGES: Record<string, ImageSourcePropType> = {
  hero: require('./assets/images/hero_meskerem_dining.jpg'),
  doro_wot: require('./assets/images/dish_doro_wot.jpg'),
  tibs: require('./assets/images/dish_tibs.jpg'),
  shiro: require('./assets/images/dish_shiro_platter.jpg'),
  pizza: require('./assets/images/dish_artisan_pizza.jpg'),
  drinks: require('./assets/images/drink_coffee_juice.jpg'),
};

const SEED_CATEGORIES: MenuCategory[] = [
  { id: 'cat-trad', name: 'Traditional', sort_order: 1, active: true },
  { id: 'cat-food', name: 'Food', sort_order: 2, active: true },
  { id: 'cat-break', name: 'Breakfast', sort_order: 3, active: true },
  { id: 'cat-drink', name: 'Drinks', sort_order: 4, active: true },
  { id: 'cat-dess', name: 'Desserts', sort_order: 5, active: true },
];

const SEED_ROOMS: Room[] = [
  { id: 'rm-101', room_number: '101', floor_label: '1st Floor · Lotus Wing', status: 'Available', qr_token: 'MH-QR-101-A9F2' },
  { id: 'rm-102', room_number: '102', floor_label: '1st Floor · Lotus Wing', status: 'Occupied', qr_token: 'MH-QR-102-B7C4' },
  { id: 'rm-103', room_number: '103', floor_label: '1st Floor · Lotus Wing', status: 'Available', qr_token: 'MH-QR-103-C8D1' },
  { id: 'rm-110', room_number: '110', floor_label: '1st Floor · Garden Suite', status: 'Occupied', qr_token: 'MH-QR-110-D3E6' },
  { id: 'rm-201', room_number: '201', floor_label: '2nd Floor · Royal Wing', status: 'Maintenance', qr_token: 'MH-QR-201-M5K9' },
  { id: 'rm-205', room_number: '205', floor_label: '2nd Floor · Royal Suite', status: 'Available', qr_token: 'MH-QR-205-E4P7' },
];

const SEED_MENU_ITEMS: MenuItem[] = [
  {
    id: 'item-doro',
    category_id: 'cat-trad',
    name: 'Doro Wot',
    description: 'Slow-simmered spiced Ethiopian chicken stew in aged berbere sauce with farm egg and warm teff injera.',
    price: 280,
    image_url: null,
    local_image_key: 'doro_wot',
    available: true,
    featured: true,
    prep_minutes: 25,
  },
  {
    id: 'item-tibs',
    category_id: 'cat-trad',
    name: 'Special Beef Tibs',
    description: 'Sizzling prime beef cubes sautéed with red onions, fresh rosemary, garlic, and green chili.',
    price: 320,
    image_url: null,
    local_image_key: 'tibs',
    available: true,
    featured: true,
    prep_minutes: 20,
  },
  {
    id: 'item-shiro',
    category_id: 'cat-trad',
    name: 'Shiro Tegamino',
    description: 'Velvety roasted chickpea stew simmered in traditional clay pot with warm rolled injera.',
    price: 180,
    image_url: null,
    local_image_key: 'shiro',
    available: true,
    featured: true,
    prep_minutes: 15,
  },
  {
    id: 'item-pizza',
    category_id: 'cat-food',
    name: 'Artisan Margherita Pizza',
    description: 'Wood-fired sourdough crust topped with San Marzano tomato sauce, mozzarella, and fresh basil.',
    price: 350,
    image_url: null,
    local_image_key: 'pizza',
    available: true,
    featured: true,
    prep_minutes: 18,
  },
  {
    id: 'item-chechebsa',
    category_id: 'cat-break',
    name: 'Chechebsa & Honey Platter',
    description: 'Warm shredded flatbread tossed in spiced niter kibbeh and berbere, drizzled with golden Tigray honey.',
    price: 195,
    image_url: null,
    local_image_key: 'shiro',
    available: true,
    featured: false,
    prep_minutes: 12,
  },
  {
    id: 'item-coffee',
    category_id: 'cat-drink',
    name: 'Jebena Buna Espresso',
    description: 'Single-origin Yirgacheffe coffee roasted in-house and brewed strong in ceramic finjal.',
    price: 75,
    image_url: null,
    local_image_key: 'drinks',
    available: true,
    featured: true,
    prep_minutes: 6,
  },
  {
    id: 'item-juice',
    category_id: 'cat-drink',
    name: 'Mango & Avocado Spritzer',
    description: 'Chilled layered fresh seasonal mango and creamy avocado purée finished with mint.',
    price: 120,
    image_url: null,
    local_image_key: 'drinks',
    available: true,
    featured: false,
    prep_minutes: 5,
  },
  {
    id: 'item-tiramisu',
    category_id: 'cat-dess',
    name: 'Dark Espresso Tiramisu',
    description: 'Mascarpone cream layered with Yirgacheffe espresso-soaked savoiardi and cocoa dust.',
    price: 190,
    image_url: null,
    local_image_key: 'drinks',
    available: false,
    featured: false,
    prep_minutes: 10,
  },
];

const SEED_STAFF: StaffProfile[] = [
  {
    id: 'staff-kitchen-1',
    email: 'kitchen@meskeremhotel.com',
    full_name: 'Chef Michael Bekele',
    role: 'kitchen',
    active: true,
    created_at: new Date(Date.now() - 86400000 * 30).toISOString(),
  },
  {
    id: 'staff-manager-1',
    email: 'manager@meskeremhotel.com',
    full_name: 'Selam Tesfaye',
    role: 'manager',
    active: true,
    created_at: new Date(Date.now() - 86400000 * 45).toISOString(),
  },
];

const SEED_ORDERS: OrderRecord[] = [
  {
    id: 'ord-101',
    order_number: 'MH-000101',
    room_id: 'rm-101',
    room_number: '101',
    customer_note: 'Less spicy berbere please',
    status: 'Pending',
    subtotal: 475,
    total: 475,
    tracking_token: 'demo-track-101-token',
    idempotency_key: 'demo-idem-101',
    cancellation_reason: null,
    created_at: new Date(Date.now() - 60000 * 4).toISOString(),
    accepted_at: null,
    preparing_at: null,
    ready_at: null,
    delivered_at: null,
    cancelled_at: null,
    items: [
      {
        id: 'oi-1',
        menu_item_id: 'item-doro',
        item_name_snapshot: 'Doro Wot',
        unit_price_snapshot: 280,
        quantity: 1,
        line_total: 280,
        note: 'Extra egg',
      },
      {
        id: 'oi-2',
        menu_item_id: 'item-chechebsa',
        item_name_snapshot: 'Chechebsa & Honey Platter',
        unit_price_snapshot: 195,
        quantity: 1,
        line_total: 195,
        note: '',
      },
    ],
  },
  {
    id: 'ord-102',
    order_number: 'MH-000102',
    room_id: 'rm-110',
    room_number: '110',
    customer_note: '',
    status: 'Preparing',
    subtotal: 440,
    total: 440,
    tracking_token: 'demo-track-102-token',
    idempotency_key: 'demo-idem-102',
    cancellation_reason: null,
    created_at: new Date(Date.now() - 60000 * 14).toISOString(),
    accepted_at: new Date(Date.now() - 60000 * 11).toISOString(),
    preparing_at: new Date(Date.now() - 60000 * 8).toISOString(),
    ready_at: null,
    delivered_at: null,
    cancelled_at: null,
    items: [
      {
        id: 'oi-3',
        menu_item_id: 'item-tibs',
        item_name_snapshot: 'Special Beef Tibs',
        unit_price_snapshot: 320,
        quantity: 1,
        line_total: 320,
        note: 'Medium well',
      },
      {
        id: 'oi-4',
        menu_item_id: 'item-juice',
        item_name_snapshot: 'Mango & Avocado Spritzer',
        unit_price_snapshot: 120,
        quantity: 1,
        line_total: 120,
        note: '',
      },
    ],
  },
  {
    id: 'ord-103',
    order_number: 'MH-000103',
    room_id: 'rm-102',
    room_number: '102',
    customer_note: '',
    status: 'Delivered',
    subtotal: 425,
    total: 425,
    tracking_token: 'demo-track-103-token',
    idempotency_key: 'demo-idem-103',
    cancellation_reason: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    accepted_at: new Date(Date.now() - 86400000 + 180000).toISOString(),
    preparing_at: new Date(Date.now() - 86400000 + 360000).toISOString(),
    ready_at: new Date(Date.now() - 86400000 + 900000).toISOString(),
    delivered_at: new Date(Date.now() - 86400000 + 1200000).toISOString(),
    cancelled_at: null,
    items: [
      {
        id: 'oi-5',
        menu_item_id: 'item-pizza',
        item_name_snapshot: 'Artisan Margherita Pizza',
        unit_price_snapshot: 350,
        quantity: 1,
        line_total: 350,
        note: '',
      },
      {
        id: 'oi-6',
        menu_item_id: 'item-coffee',
        item_name_snapshot: 'Jebena Buna Espresso',
        unit_price_snapshot: 75,
        quantity: 1,
        line_total: 75,
        note: '',
      },
    ],
  },
];

// ============================================================================
// 5. HELPER FUNCTIONS
// ============================================================================
const STORAGE_CART_KEY = 'meskerem_cart_v1';
const STORAGE_ROOM_KEY = 'meskerem_room_v1';
const STORAGE_TRACK_KEY = 'meskerem_last_tracking_v1';

function formatETB(amount: number): string {
  return `${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ETB`;
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.toLocaleDateString()} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function generateIdempotencyKey(): string {
  return `mh-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getStatusColor(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return THEME.warning;
    case 'Accepted':
      return THEME.info;
    case 'Preparing':
      return THEME.purple;
    case 'Ready':
      return THEME.success;
    case 'Delivered':
      return THEME.gold;
    case 'Cancelled':
      return THEME.danger;
  }
}

function getAllowedNextStatuses(status: OrderStatus): OrderStatus[] {
  switch (status) {
    case 'Pending':
      return ['Accepted', 'Cancelled'];
    case 'Accepted':
      return ['Preparing', 'Cancelled'];
    case 'Preparing':
      return ['Ready', 'Cancelled'];
    case 'Ready':
      return ['Delivered'];
    default:
      return [];
  }
}

function buildQrUrl(qrToken: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/?room_qr=${encodeURIComponent(qrToken)}`;
  }
  return Linking.createURL('room', { queryParams: { qr: qrToken } });
}

// ============================================================================
// 6. VECTOR EMBLEMS, QR MATRIX, 3D-STYLED REFRACTIVE BOTTLE & SPICES, OUTLINE SVG
// ============================================================================
function LotusEmblem({ size = 48 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Circle cx="32" cy="32" r="30" stroke={THEME.gold} strokeWidth="1.5" fill={THEME.surface} />
      <Path d="M32 14C28 22 28 30 32 39C36 30 36 22 32 14Z" fill={THEME.goldBright} />
      <Path d="M32 39C25 32 19 26 16 20C15 28 19 36 27 42L32 39Z" fill={THEME.gold} />
      <Path d="M32 39C39 32 45 26 48 20C49 28 45 36 37 42L32 39Z" fill={THEME.gold} />
      <Path
        d="M14 34C18 41 24 45 32 46C40 45 46 41 50 34C44 38 38 40 32 41C26 40 20 38 14 34Z"
        fill={THEME.goldDark}
      />
    </Svg>
  );
}

function ChefHatOutlineSvg({ size = 24, color = THEME.orange }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 14C4 14 3 12.2 3 10.5C3 8.6 4.5 7 6.5 7C7.2 5.2 9.4 4 12 4C14.6 4 16.8 5.2 17.5 7C19.5 7 21 8.6 21 10.5C21 12.2 20 14 18 14V18.5C18 19.3 17.3 20 16.5 20H7.5C6.7 20 6 19.3 6 18.5V14Z"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <Path d="M6 16.5H18" stroke={color} strokeWidth="1.5" />
    </Svg>
  );
}

function CategoryGlyphSvg({ name, active }: { name: string; active: boolean }) {
  const stroke = active ? '#FFFFFF' : '#FAF4E8';
  const lower = name.toLowerCase();
  if (lower.includes('all') || lower.includes('trad')) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 3C13.5 6.5 17 8.5 17 13C17 16.3 14.8 19 12 19C9.2 19 7 16.3 7 13C7 10.5 8.2 8.7 9.5 7.5C9.7 9.4 10.8 10.5 12 10.5C12 8 11.4 5.5 12 3Z"
          stroke={stroke}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (lower.includes('drink')) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path d="M6 8H16V15C16 17.2 14.2 19 12 19H10C7.8 19 6 17.2 6 15V8Z" stroke={stroke} strokeWidth="1.7" />
        <Path d="M16 10H18C19.1 10 20 10.9 20 12C20 13.1 19.1 14 18 14H16" stroke={stroke} strokeWidth="1.7" />
        <Path d="M9 4V6M13 4V6" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
      </Svg>
    );
  }
  if (lower.includes('dess')) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path d="M4 13H20L18.5 20H5.5L4 13Z" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" />
        <Path d="M6 13C6 10 8.5 8 12 8C15.5 8 18 10 18 13" stroke={stroke} strokeWidth="1.7" />
        <Circle cx="12" cy="5.5" r="1.5" stroke={stroke} strokeWidth="1.5" />
      </Svg>
    );
  }
  if (lower.includes('break')) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="7" stroke={stroke} strokeWidth="1.7" />
        <Circle cx="12" cy="12" r="3" stroke={stroke} strokeWidth="1.5" />
      </Svg>
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M7 4V20M7 4C9 6 9 10 7 12M15 4V20M18 4V11C18 12.7 16.7 14 15 14" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
    </Svg>
  );
}

function QrMatrixSvg({ value, size = 168 }: { value: string; size?: number }) {
  const grid = 21;
  const cells: boolean[][] = useMemo(() => {
    const m: boolean[][] = Array.from({ length: grid }, () => Array(grid).fill(false));
    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          m[r0 + r][c0 + c] = isBorder || isInner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, grid - 7);
    drawFinder(grid - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const inFinder =
          (r < 8 && c < 8) || (r < 8 && c >= grid - 8) || (r >= grid - 8 && c < 8);
        if (inFinder) continue;
        if (r === 6 || c === 6) {
          m[r][c] = (r + c) % 2 === 0;
          continue;
        }
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        m[r][c] = (hash & 1) === 1;
      }
    }
    return m;
  }, [value]);

  const cellSize = size / grid;
  return (
    <View style={styles.qrFrame}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} fill="#FAF4E8" />
        <G>
          {cells.map((row, r) =>
            row.map((filled, c) =>
              filled ? (
                <Rect
                  key={`${r}-${c}`}
                  x={c * cellSize}
                  y={r * cellSize}
                  width={cellSize}
                  height={cellSize}
                  fill="#0D0C0A"
                />
              ) : null
            )
          )}
        </G>
      </Svg>
    </View>
  );
}

function CurvedRibbonSvg({ color }: { color: string }) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 1200 680"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFillObject}
    >
      <Path
        d="M -60 540 C 220 440, 420 120, 740 160 C 980 190, 1080 60, 1280 20 L 1280 220 C 1060 280, 920 390, 680 350 C 420 305, 220 560, -60 660 Z"
        fill={color}
        opacity={0.42}
      />
    </Svg>
  );
}

// ============================================================================
// 7. MAIN SINGLE-FILE APPLICATION (3D SHOWCASE + ALL 27 SCREENS)
// ============================================================================
export default function MeskeremHotelApp() {
  const { width, height: viewportHeight } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 720 && width < 1024;

  // Portal & screen state — starts on the interactive 3D showcase
  const [portal, setPortal] = useState<PortalMode>('showcase');
  const [customerScreen, setCustomerScreen] = useState<CustomerScreen>('qr_scanner');
  const [kitchenScreen, setKitchenScreen] = useState<KitchenScreen>('login');
  const [managerScreen, setManagerScreen] = useState<ManagerScreen>('login');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [focusedLoginField, setFocusedLoginField] = useState<'email' | 'password' | null>(null);

  // Interactive 3D Plate Showcase state
  const [showcaseDishIdx, setShowcaseDishIdx] = useState(0);
  const [showcaseTab, setShowcaseTab] = useState<'overview' | 'ingredients'>('overview');
  const [showcasePaused, setShowcasePaused] = useState(false);
  const stageScrollRef = useRef<ScrollView | null>(null);
  const plateSpinAnim = useRef(new Animated.Value(0)).current;
  const plateScaleAnim = useRef(new Animated.Value(1)).current;
  const plateFloatAnim = useRef(new Animated.Value(0)).current;
  const plateTilt = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const selectShowcaseDish = useCallback(
    (nextIndex: number) => {
      const normalized = ((nextIndex % SHOWCASE_DISHES.length) + SHOWCASE_DISHES.length) % SHOWCASE_DISHES.length;
      setShowcaseDishIdx(normalized);
      plateSpinAnim.setValue(0);
      plateScaleAnim.setValue(0.84);
      Animated.parallel([
        Animated.timing(plateSpinAnim, {
          toValue: 1,
          duration: 680,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.spring(plateScaleAnim, {
          toValue: 1,
          friction: 6,
          tension: 70,
          useNativeDriver: false,
        }),
      ]).start();
    },
    [plateSpinAnim, plateScaleAnim]
  );

  const platePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          plateTilt.stopAnimation();
          Animated.spring(plateScaleAnim, { toValue: 1.04, friction: 6, useNativeDriver: false }).start();
        },
        onPanResponderMove: (_e, g) => {
          plateTilt.setValue({
            x: Math.max(-1, Math.min(1, g.dx / 130)),
            y: Math.max(-1, Math.min(1, g.dy / 130)),
          });
        },
        onPanResponderRelease: () => {
          Animated.parallel([
            Animated.spring(plateTilt, { toValue: { x: 0, y: 0 }, friction: 5, tension: 45, useNativeDriver: false }),
            Animated.spring(plateScaleAnim, { toValue: 1, friction: 5, useNativeDriver: false }),
          ]).start();
        },
      }),
    [plateTilt, plateScaleAnim]
  );

  // Data state
  const [rooms, setRooms] = useState<Room[]>(SEED_ROOMS);
  const [categories, setCategories] = useState<MenuCategory[]>(SEED_CATEGORIES);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(SEED_MENU_ITEMS);
  const [orders, setOrders] = useState<OrderRecord[]>(SEED_ORDERS);
  const [staffList, setStaffList] = useState<StaffProfile[]>(SEED_STAFF);
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif-1',
      recipient_profile_id: null,
      recipient_role: 'kitchen',
      order_id: 'ord-101',
      type: 'NEW_ORDER',
      title: 'New Order MH-000101 · Room 101',
      message: 'Doro Wot x1, Chechebsa & Honey Platter x1 — 475 ETB',
      read_at: null,
      created_at: new Date(Date.now() - 60000 * 4).toISOString(),
    },
  ]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([
    {
      id: 'audit-1',
      actor_id: 'staff-manager-1',
      actor_label: 'manager@meskeremhotel.com',
      action: 'system_initialized',
      entity_type: 'app_settings',
      entity_id: null,
      summary: 'Meskerem Hotel 3D room dining workspace initialized',
      created_at: new Date(Date.now() - 3600000).toISOString(),
    },
  ]);
  const [hotelInfo, setHotelInfo] = useState<HotelInfo>({
    name: 'Meskerem Hotel',
    tagline: 'Stay · Dine · Enjoy',
    subtitle: 'QR Code Menu & Room Dining',
    currency: 'ETB',
    phone: '+251 11 555 0190',
    address: 'Bole Medhanialem, Addis Ababa',
  });
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    new_order: true,
    order_status: true,
    low_stock_alerts: true,
  });

  // Auth state
  const [session, setSession] = useState<Session | null>(null);
  const [activeStaff, setActiveStaff] = useState<StaffProfile | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Customer ordering state — room must be selected by QR scan before menu_home
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [qrInput, setQrInput] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [activeFoodItem, setActiveFoodItem] = useState<MenuItem | null>(SEED_MENU_ITEMS[0]);
  const [foodQty, setFoodQty] = useState(1);
  const [foodNote, setFoodNote] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerNote, setCustomerNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(generateIdempotencyKey());
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [simulateNetworkError, setSimulateNetworkError] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(null);
  const [trackOrderNumberInput, setTrackOrderNumberInput] = useState('');
  const [trackTokenInput, setTrackTokenInput] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);

  // Kitchen / Manager working state
  const [selectedOrderId, setSelectedOrderId] = useState<string>(SEED_ORDERS[0].id);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [staffStatusMessage, setStaffStatusMessage] = useState<string | null>(null);
  const [staffStatusError, setStaffStatusError] = useState<string | null>(null);
  const [orderFilterStatus, setOrderFilterStatus] = useState<string>('ALL');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [changePassCurrent, setChangePassCurrent] = useState('');
  const [changePassNew, setChangePassNew] = useState('');

  // Manager CRUD state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormName, setItemFormName] = useState('');
  const [itemFormDesc, setItemFormDesc] = useState('');
  const [itemFormPrice, setItemFormPrice] = useState('');
  const [itemFormCategoryId, setItemFormCategoryId] = useState(SEED_CATEGORIES[0].id);
  const [itemFormImageUrl, setItemFormImageUrl] = useState('');
  const [itemFormAvailable, setItemFormAvailable] = useState(true);
  const [itemFormFeatured, setItemFormFeatured] = useState(false);
  const [itemFormError, setItemFormError] = useState<string | null>(null);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryOrder, setNewCategoryOrder] = useState('6');
  const [newRoomNumber, setNewRoomNumber] = useState('');
  const [newRoomFloor, setNewRoomFloor] = useState('2nd Floor · Royal Wing');
  const [newRoomStatus, setNewRoomStatus] = useState<RoomStatus>('Available');

  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('kitchen');

  const [reportDays, setReportDays] = useState<7 | 30>(7);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'reconnecting' | 'demo'>(
    IS_SUPABASE_CONFIGURED ? 'reconnecting' : 'demo'
  );

  // Helper to enter Customer portal: enforces QR room selection before menu_home
  const openCustomerPortal = useCallback(
    (requestedScreen?: CustomerScreen) => {
      if (!selectedRoom && (!requestedScreen || requestedScreen === 'menu_home' || requestedScreen === 'categories' || requestedScreen === 'splash')) {
        setCustomerScreen('qr_scanner');
      } else {
        setCustomerScreen(requestedScreen ?? (selectedRoom ? 'menu_home' : 'qr_scanner'));
      }
      setPortal('customer');
    },
    [selectedRoom]
  );

  // Subtle 3D float & auto-cycle for the first screen's real-food plates
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(plateFloatAnim, {
          toValue: 1,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(plateFloatAnim, {
          toValue: 0,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [plateFloatAnim]);

  useEffect(() => {
    if (portal !== 'showcase' || showcasePaused) return;
    const timer = setInterval(() => {
      selectShowcaseDish(showcaseDishIdx + 1);
    }, 4500);
    return () => clearInterval(timer);
  }, [portal, showcasePaused, showcaseDishIdx, selectShowcaseDish]);

  // --------------------------------------------------------------------------
  // Persistence & Deep-link QR initialization
  // --------------------------------------------------------------------------
  useEffect(() => {
    const hydrate = async () => {
      try {
        const savedCart = await safeGetItem(STORAGE_CART_KEY);
        if (savedCart) {
          const parsed = JSON.parse(savedCart) as CartLine[];
          if (Array.isArray(parsed)) setCart(parsed);
        }
        const savedTrack = await safeGetItem(STORAGE_TRACK_KEY);
        if (savedTrack) {
          const parsedTrack = JSON.parse(savedTrack) as OrderRecord;
          setTrackedOrder(parsedTrack);
        }
      } catch {
        // Ignore corrupted local cache
      }
    };
    void hydrate();
  }, []);

  useEffect(() => {
    void safeSetItem(STORAGE_CART_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (trackedOrder) {
      void safeSetItem(STORAGE_TRACK_KEY, JSON.stringify(trackedOrder));
    }
  }, [trackedOrder]);

  // Parse room QR from URL on load
  const handleValidateRoomQr = useCallback(
    async (token: string) => {
      setQrError(null);
      const trimmed = token.trim();
      if (!trimmed) {
        setQrError('QR code is invalid. Please select your room manually or contact reception.');
        return;
      }

      if (supabase) {
        const { data, error } = await supabase.rpc('validate_room_qr', { p_qr_token: trimmed });
        if (error || !data || !data.valid) {
          setQrError(
            (data && typeof data.reason === 'string' && data.reason) ||
              'QR code is invalid. Please select your room manually or contact reception.'
          );
          return;
        }
        const matchedRoom: Room = {
          id: String(data.room_id),
          room_number: String(data.room_number),
          floor_label: String(data.floor_label ?? ''),
          status: data.status as RoomStatus,
          qr_token: trimmed,
        };
        setSelectedRoom(matchedRoom);
        void safeSetItem(STORAGE_ROOM_KEY, JSON.stringify(matchedRoom));
        setPortal('customer');
        setCustomerScreen('menu_home');
        return;
      }

      const found = rooms.find((r) => r.qr_token.toLowerCase() === trimmed.toLowerCase());
      if (!found) {
        setQrError('QR code is invalid. Please select your room manually or contact reception.');
        return;
      }
      if (found.status === 'Maintenance') {
        setQrError(
          `Room ${found.room_number} is currently under Maintenance. Ordering is temporarily disabled.`
        );
        return;
      }
      setSelectedRoom(found);
      setPortal('customer');
      setCustomerScreen('menu_home');
    },
    [rooms]
  );

  useEffect(() => {
    const checkInitialUrl = async () => {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const qr = params.get('room_qr');
        if (qr) {
          await handleValidateRoomQr(qr);
        }
      } else {
        const initial = await Linking.getInitialURL();
        if (initial) {
          const parsed = Linking.parse(initial);
          const qr = parsed.queryParams?.qr;
          if (typeof qr === 'string' && qr.length > 0) {
            await handleValidateRoomQr(qr);
          }
        }
      }
    };
    void checkInitialUrl();
  }, [handleValidateRoomQr]);

  // --------------------------------------------------------------------------
  // Supabase Data Fetching & Realtime Subscription with Reconnect Fallback
  // --------------------------------------------------------------------------
  const fetchLivePublicData = useCallback(async () => {
    if (!supabase) return;
    const [roomsRes, catRes, itemRes] = await Promise.all([
      supabase.from('rooms').select('id, room_number, floor_label, status, qr_token').order('room_number'),
      supabase.from('menu_categories').select('id, name, sort_order, active').order('sort_order'),
      supabase
        .from('menu_items')
        .select('id, category_id, name, description, price, image_url, available, featured, prep_minutes')
        .order('name'),
    ]);

    if (roomsRes.data) setRooms(roomsRes.data as Room[]);
    if (catRes.data) setCategories(catRes.data as MenuCategory[]);
    if (itemRes.data) setMenuItems(itemRes.data as MenuItem[]);
  }, []);

  const fetchStaffOperationalData = useCallback(async () => {
    if (!supabase || !activeStaff) return;
    const [ordersRes, notifRes] = await Promise.all([
      supabase
        .from('orders')
        .select(
          'id, order_number, room_id, customer_note, status, subtotal, total, tracking_token, idempotency_key, cancellation_reason, created_at, accepted_at, preparing_at, ready_at, delivered_at, cancelled_at, rooms(room_number), order_items(id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_total, note)'
        )
        .order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
    ]);

    if (ordersRes.data) {
      const mapped: OrderRecord[] = ordersRes.data.map((row: Record<string, unknown>) => {
        const roomObj = row.rooms as { room_number?: string } | null;
        const itemsArr = (row.order_items as OrderItemSnapshot[] | null) ?? [];
        return {
          id: String(row.id),
          order_number: String(row.order_number),
          room_id: String(row.room_id),
          room_number: roomObj?.room_number ?? '—',
          customer_note: String(row.customer_note ?? ''),
          status: row.status as OrderStatus,
          subtotal: Number(row.subtotal),
          total: Number(row.total),
          tracking_token: String(row.tracking_token),
          idempotency_key: String(row.idempotency_key),
          cancellation_reason: row.cancellation_reason ? String(row.cancellation_reason) : null,
          created_at: String(row.created_at),
          accepted_at: row.accepted_at ? String(row.accepted_at) : null,
          preparing_at: row.preparing_at ? String(row.preparing_at) : null,
          ready_at: row.ready_at ? String(row.ready_at) : null,
          delivered_at: row.delivered_at ? String(row.delivered_at) : null,
          cancelled_at: row.cancelled_at ? String(row.cancelled_at) : null,
          items: itemsArr,
        };
      });
      setOrders(mapped);
    }

    if (notifRes.data) {
      setNotifications(notifRes.data as NotificationItem[]);
    }

    if (activeStaff.role === 'manager') {
      const [staffRes, auditRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(40),
      ]);
      if (staffRes.data) setStaffList(staffRes.data as StaffProfile[]);
      if (auditRes.data) {
        setAuditLogs(
          auditRes.data.map((a: Record<string, unknown>) => ({
            id: String(a.id),
            actor_id: a.actor_id ? String(a.actor_id) : null,
            actor_label: a.actor_id ? String(a.actor_id).slice(0, 8) : 'Guest / System',
            action: String(a.action),
            entity_type: String(a.entity_type),
            entity_id: a.entity_id ? String(a.entity_id) : null,
            summary: JSON.stringify(a.metadata_json ?? {}),
            created_at: String(a.created_at),
          }))
        );
      }
    }
  }, [activeStaff]);

  useEffect(() => {
    void fetchLivePublicData();
  }, [fetchLivePublicData]);

  const refreshTrackedOrder = useCallback(async (orderNumber: string, token: string): Promise<OrderRecord | null> => {
    setTrackError(null);
    if (supabase) {
      const { data, error } = await supabase.rpc('get_public_order_tracking', {
        p_order_number: orderNumber,
        p_tracking_token: token,
      });
      if (error || !data) {
        setTrackError(error?.message ?? 'Order not found or invalid tracking token.');
        return null;
      }
      const mapped: OrderRecord = {
        id: String(data.order_id),
        order_number: String(data.order_number),
        room_id: '',
        room_number: String(data.room_number),
        customer_note: String(data.customer_note ?? ''),
        status: data.status as OrderStatus,
        subtotal: Number(data.subtotal),
        total: Number(data.total),
        tracking_token: token,
        idempotency_key: '',
        cancellation_reason: data.cancellation_reason ? String(data.cancellation_reason) : null,
        created_at: String(data.created_at),
        accepted_at: data.accepted_at ? String(data.accepted_at) : null,
        preparing_at: data.preparing_at ? String(data.preparing_at) : null,
        ready_at: data.ready_at ? String(data.ready_at) : null,
        delivered_at: data.delivered_at ? String(data.delivered_at) : null,
        cancelled_at: data.cancelled_at ? String(data.cancelled_at) : null,
        items: (data.items as OrderItemSnapshot[]) ?? [],
      };
      setTrackedOrder(mapped);
      return mapped;
    }

    const found = orders.find(
      (o) =>
        o.order_number.toUpperCase() === orderNumber.trim().toUpperCase() &&
        o.tracking_token === token.trim()
    );
    if (!found) {
      setTrackError('Order not found or invalid tracking token.');
      return null;
    }
    setTrackedOrder(found);
    return found;
  }, [orders]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel('meskerem-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void fetchStaffOperationalData();
        if (trackedOrder) {
          void refreshTrackedOrder(trackedOrder.order_number, trackedOrder.tracking_token);
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        void fetchStaffOperationalData();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeStatus('reconnecting');
          void fetchStaffOperationalData();
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchStaffOperationalData, trackedOrder, refreshTrackedOrder]);

  useEffect(() => {
    if (!supabase) return;
    const loadSession = async () => {
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
      if (data.session?.user) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.session.user.id)
          .single();
        if (prof && prof.active) {
          setActiveStaff(prof as StaffProfile);
        }
      }
    };
    void loadSession();
  }, []);

  useEffect(() => {
    if (activeStaff) {
      void fetchStaffOperationalData();
    }
  }, [activeStaff, fetchStaffOperationalData]);

  // --------------------------------------------------------------------------
  // Customer Actions
  // --------------------------------------------------------------------------
  const addToCart = (item: MenuItem, qty: number, note: string) => {
    if (!item.available) return;
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.menu_item_id === item.id && l.note === note);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + qty };
        return copy;
      }
      return [
        ...prev,
        {
          menu_item_id: item.id,
          name: item.name,
          unit_price: item.price,
          quantity: qty,
          note,
          image_url: item.image_url,
          local_image_key: item.local_image_key,
        },
      ];
    });
  };

  const updateCartQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((line, i) => (i === index ? { ...line, quantity: line.quantity + delta } : line))
        .filter((line) => line.quantity > 0)
    );
  };

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.unit_price * line.quantity, 0),
    [cart]
  );

  const cartCount = useMemo(() => cart.reduce((sum, l) => sum + l.quantity, 0), [cart]);

  const placeOrder = async () => {
    if (submittingOrder) return;
    setCheckoutError(null);

    if (!selectedRoom) {
      setCheckoutError('Please scan or select a room before placing your order.');
      return;
    }
    if (selectedRoom.status === 'Maintenance') {
      setCheckoutError(`Room ${selectedRoom.room_number} is under Maintenance. Ordering is blocked.`);
      return;
    }
    if (cart.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }

    setSubmittingOrder(true);
    try {
      if (simulateNetworkError) {
        throw new Error('Network connection lost while reaching kitchen server. Your cart has been preserved.');
      }

      if (supabase) {
        const { data, error } = await supabase.rpc('create_room_order', {
          p_room_id: selectedRoom.id,
          p_qr_token: selectedRoom.qr_token,
          p_customer_note: customerNote,
          p_idempotency_key: idempotencyKey,
          p_items: cart.map((c) => ({
            menu_item_id: c.menu_item_id,
            quantity: c.quantity,
            note: c.note,
          })),
        });

        if (error) {
          throw new Error(error.message);
        }

        const createdTrack = await refreshTrackedOrder(String(data.order_number), String(data.tracking_token));
        if (createdTrack) {
          setTrackedOrder(createdTrack);
        }
        setCart([]);
        setCustomerNote('');
        setIdempotencyKey(generateIdempotencyKey());
        setCustomerScreen('success');
        return;
      }

      const existing = orders.find((o) => o.idempotency_key === idempotencyKey);
      if (existing) {
        setTrackedOrder(existing);
        setCart([]);
        setIdempotencyKey(generateIdempotencyKey());
        setCustomerScreen('success');
        return;
      }

      const validatedSnapshots: OrderItemSnapshot[] = [];
      let serverSubtotal = 0;

      for (const line of cart) {
        const liveItem = menuItems.find((m) => m.id === line.menu_item_id);
        const liveCat = categories.find((c) => c.id === liveItem?.category_id);
        if (!liveItem || !liveItem.available || !liveCat?.active) {
          throw new Error(`Item "${line.name}" became unavailable. Please remove it from your cart.`);
        }
        const lineTotal = liveItem.price * line.quantity;
        serverSubtotal += lineTotal;
        validatedSnapshots.push({
          id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          menu_item_id: liveItem.id,
          item_name_snapshot: liveItem.name,
          unit_price_snapshot: liveItem.price,
          quantity: line.quantity,
          line_total: lineTotal,
          note: line.note,
        });
      }

      const nextNum = orders.length + 101;
      const orderNum = `MH-${String(nextNum).padStart(6, '0')}`;
      const trackToken = `tk-${Math.random().toString(36).slice(2, 14)}`;
      const newOrder: OrderRecord = {
        id: `ord-${Date.now()}`,
        order_number: orderNum,
        room_id: selectedRoom.id,
        room_number: selectedRoom.room_number,
        customer_note: customerNote.trim(),
        status: 'Pending',
        subtotal: serverSubtotal,
        total: serverSubtotal,
        tracking_token: trackToken,
        idempotency_key: idempotencyKey,
        cancellation_reason: null,
        created_at: new Date().toISOString(),
        accepted_at: null,
        preparing_at: null,
        ready_at: null,
        delivered_at: null,
        cancelled_at: null,
        items: validatedSnapshots,
      };

      setOrders((prev) => [newOrder, ...prev]);
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          recipient_profile_id: null,
          recipient_role: null,
          order_id: newOrder.id,
          type: 'NEW_ORDER',
          title: `New Order ${orderNum} · Room ${selectedRoom.room_number}`,
          message: `${validatedSnapshots.map((i) => `${i.item_name_snapshot} x${i.quantity}`).join(', ')} — ${formatETB(serverSubtotal)}`,
          read_at: null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      setAuditLogs((prev) => [
        {
          id: `audit-${Date.now()}`,
          actor_id: null,
          actor_label: `Room ${selectedRoom.room_number} Guest`,
          action: 'order_created',
          entity_type: 'orders',
          entity_id: newOrder.id,
          summary: `${orderNum} created (${formatETB(serverSubtotal)})`,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);

      setTrackedOrder(newOrder);
      setCart([]);
      setCustomerNote('');
      setIdempotencyKey(generateIdempotencyKey());
      setCustomerScreen('success');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to place order. Please retry.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  useEffect(() => {
    if (!supabase && trackedOrder) {
      const updated = orders.find((o) => o.id === trackedOrder.id);
      if (updated && updated !== trackedOrder) {
        setTrackedOrder(updated);
      }
    }
  }, [orders, trackedOrder]);

  // --------------------------------------------------------------------------
  // Staff Auth & RBAC
  // --------------------------------------------------------------------------
  const handleStaffLogin = async (requiredRole: StaffRole) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const email = loginEmail.trim().toLowerCase();
      if (!email || !loginPassword) {
        throw new Error('Please enter both email and password.');
      }

      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: loginPassword,
        });
        if (error || !data.user) {
          throw new Error(error?.message ?? 'Invalid credentials.');
        }
        const { data: prof, error: profErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profErr || !prof) {
          await supabase.auth.signOut();
          throw new Error('Staff profile not found. Contact Hotel Manager.');
        }
        if (!prof.active) {
          await supabase.auth.signOut();
          throw new Error('This staff account is deactivated.');
        }
        if (prof.role !== requiredRole) {
          await supabase.auth.signOut();
          throw new Error(`Access denied: ${requiredRole} role required for this portal.`);
        }

        setSession(data.session);
        setActiveStaff(prof as StaffProfile);
        setLoginPassword('');
        if (requiredRole === 'kitchen') setKitchenScreen('dashboard');
        else setManagerScreen('dashboard');
        return;
      }

      const matched = staffList.find((s) => s.email.toLowerCase() === email);
      if (!matched) {
        throw new Error(
          `Demo account not found. Try ${
            requiredRole === 'kitchen' ? 'kitchen@meskeremhotel.com' : 'manager@meskeremhotel.com'
          }`
        );
      }
      if (!matched.active) {
        throw new Error('This staff account has been deactivated by the Manager.');
      }
      if (matched.role !== requiredRole) {
        throw new Error(`Access denied: account role is "${matched.role}", but "${requiredRole}" is required.`);
      }
      setActiveStaff(matched);
      setLoginPassword('');
      if (requiredRole === 'kitchen') setKitchenScreen('dashboard');
      else setManagerScreen('dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleStaffLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setActiveStaff(null);
    setKitchenScreen('login');
    setManagerScreen('login');
    setStaffStatusMessage(null);
    setStaffStatusError(null);
  };

  // --------------------------------------------------------------------------
  // Staff Order Transitions
  // --------------------------------------------------------------------------
  const handleTransitionOrder = async (order: OrderRecord, nextStatus: OrderStatus, reason?: string) => {
    setStaffStatusError(null);
    setStaffStatusMessage(null);

    if (!activeStaff || !activeStaff.active) {
      setStaffStatusError('Unauthorized: active staff login required.');
      return;
    }
    const allowed = getAllowedNextStatuses(order.status);
    if (!allowed.includes(nextStatus)) {
      setStaffStatusError(`Transition ${order.status} → ${nextStatus} is not allowed.`);
      return;
    }
    if (nextStatus === 'Cancelled' && (!reason || reason.trim().length < 3)) {
      setStaffStatusError('Please provide a clear cancellation reason.');
      return;
    }

    if (supabase) {
      const { error } = await supabase.rpc('transition_order_status', {
        p_order_id: order.id,
        p_next_status: nextStatus,
        p_reason: reason ?? null,
      });
      if (error) {
        setStaffStatusError(error.message);
        return;
      }
      await fetchStaffOperationalData();
      setStaffStatusMessage(`Order ${order.order_number} marked ${nextStatus}.`);
      setShowCancelModal(false);
      setCancelReasonInput('');
      return;
    }

    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id !== order.id
          ? o
          : {
              ...o,
              status: nextStatus,
              cancellation_reason: nextStatus === 'Cancelled' ? (reason ?? '').trim() : o.cancellation_reason,
              accepted_at: nextStatus === 'Accepted' ? now : o.accepted_at,
              preparing_at: nextStatus === 'Preparing' ? now : o.preparing_at,
              ready_at: nextStatus === 'Ready' ? now : o.ready_at,
              delivered_at: nextStatus === 'Delivered' ? now : o.delivered_at,
              cancelled_at: nextStatus === 'Cancelled' ? now : o.cancelled_at,
            }
      )
    );
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        recipient_profile_id: null,
        recipient_role: 'manager',
        order_id: order.id,
        type: 'ORDER_STATUS',
        title: `Order ${order.order_number} → ${nextStatus}`,
        message: `Room ${order.room_number} updated by ${activeStaff.full_name}`,
        read_at: null,
        created_at: now,
      },
      ...prev,
    ]);
    setAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}`,
        actor_id: activeStaff.id,
        actor_label: activeStaff.email,
        action: 'order_status_changed',
        entity_type: 'orders',
        entity_id: order.id,
        summary: `${order.order_number} → ${nextStatus}`,
        created_at: now,
      },
      ...prev,
    ]);
    setStaffStatusMessage(`Order ${order.order_number} updated to ${nextStatus}.`);
    setShowCancelModal(false);
    setCancelReasonInput('');
  };

  // --------------------------------------------------------------------------
  // Manager CRUD Handlers (Strict RBAC Check)
  // --------------------------------------------------------------------------
  const requireManager = (): boolean => {
    if (!activeStaff || !activeStaff.active || activeStaff.role !== 'manager') {
      setStaffStatusError('Forbidden: only active Hotel Manager accounts may perform this action.');
      return false;
    }
    return true;
  };

  const handleSaveMenuItem = async () => {
    setItemFormError(null);
    if (!requireManager()) return;
    const priceNum = Number(itemFormPrice);
    if (!itemFormName.trim()) {
      setItemFormError('Item name is required.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setItemFormError('Price must be a valid non-negative ETB amount.');
      return;
    }

    if (supabase) {
      if (editingItemId) {
        const { error } = await supabase
          .from('menu_items')
          .update({
            name: itemFormName.trim(),
            description: itemFormDesc.trim(),
            price: priceNum,
            category_id: itemFormCategoryId,
            image_url: itemFormImageUrl.trim() || null,
            available: itemFormAvailable,
            featured: itemFormFeatured,
          })
          .eq('id', editingItemId);
        if (error) {
          setItemFormError(error.message);
          return;
        }
      } else {
        const { error } = await supabase.from('menu_items').insert({
          name: itemFormName.trim(),
          description: itemFormDesc.trim(),
          price: priceNum,
          category_id: itemFormCategoryId,
          image_url: itemFormImageUrl.trim() || null,
          available: itemFormAvailable,
          featured: itemFormFeatured,
        });
        if (error) {
          setItemFormError(error.message);
          return;
        }
      }
      await fetchLivePublicData();
      setManagerScreen('menu');
      return;
    }

    if (editingItemId) {
      setMenuItems((prev) =>
        prev.map((m) =>
          m.id === editingItemId
            ? {
                ...m,
                name: itemFormName.trim(),
                description: itemFormDesc.trim(),
                price: priceNum,
                category_id: itemFormCategoryId,
                image_url: itemFormImageUrl.trim() || null,
                available: itemFormAvailable,
                featured: itemFormFeatured,
              }
            : m
        )
      );
    } else {
      const created: MenuItem = {
        id: `item-${Date.now()}`,
        category_id: itemFormCategoryId,
        name: itemFormName.trim(),
        description: itemFormDesc.trim(),
        price: priceNum,
        image_url: itemFormImageUrl.trim() || null,
        local_image_key: 'doro_wot',
        available: itemFormAvailable,
        featured: itemFormFeatured,
        prep_minutes: 15,
      };
      setMenuItems((prev) => [created, ...prev]);
    }
    setAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}`,
        actor_id: activeStaff?.id ?? null,
        actor_label: activeStaff?.email ?? 'manager',
        action: editingItemId ? 'menu_item_updated' : 'menu_item_created',
        entity_type: 'menu_items',
        entity_id: editingItemId,
        summary: `${itemFormName.trim()} (${formatETB(priceNum)})`,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    setManagerScreen('menu');
  };

  const handleToggleItemAvailable = async (item: MenuItem) => {
    if (!requireManager()) return;
    if (supabase) {
      const { error } = await supabase
        .from('menu_items')
        .update({ available: !item.available })
        .eq('id', item.id);
      if (error) {
        setStaffStatusError(error.message);
        return;
      }
      await fetchLivePublicData();
      return;
    }
    setMenuItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, available: !m.available } : m))
    );
  };

  const handleCreateCategory = async () => {
    if (!requireManager() || !newCategoryName.trim()) return;
    const sortNum = Number(newCategoryOrder) || categories.length + 1;
    if (supabase) {
      const { error } = await supabase
        .from('menu_categories')
        .insert({ name: newCategoryName.trim(), sort_order: sortNum, active: true });
      if (error) {
        setStaffStatusError(error.message);
        return;
      }
      await fetchLivePublicData();
    } else {
      setCategories((prev) => [
        ...prev,
        { id: `cat-${Date.now()}`, name: newCategoryName.trim(), sort_order: sortNum, active: true },
      ]);
    }
    setNewCategoryName('');
  };

  const handleAddRoom = async () => {
    if (!requireManager() || !newRoomNumber.trim()) return;
    const token = `MH-QR-${newRoomNumber.trim()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    if (supabase) {
      const { error } = await supabase.from('rooms').insert({
        room_number: newRoomNumber.trim(),
        floor_label: newRoomFloor.trim(),
        status: newRoomStatus,
        qr_token: token,
      });
      if (error) {
        setStaffStatusError(error.message);
        return;
      }
      await fetchLivePublicData();
    } else {
      if (rooms.some((r) => r.room_number === newRoomNumber.trim())) {
        setStaffStatusError('Room number must be unique.');
        return;
      }
      setRooms((prev) => [
        ...prev,
        {
          id: `rm-${Date.now()}`,
          room_number: newRoomNumber.trim(),
          floor_label: newRoomFloor.trim(),
          status: newRoomStatus,
          qr_token: token,
        },
      ]);
    }
    setNewRoomNumber('');
  };

  const handleCycleRoomStatus = async (room: Room, status: RoomStatus) => {
    if (!requireManager()) return;
    if (supabase) {
      const { error } = await supabase.from('rooms').update({ status }).eq('id', room.id);
      if (error) {
        setStaffStatusError(error.message);
        return;
      }
      await fetchLivePublicData();
      return;
    }
    setRooms((prev) => prev.map((r) => (r.id === room.id ? { ...r, status } : r)));
  };

  const handleCreateStaff = async () => {
    if (!requireManager()) return;
    setStaffStatusError(null);
    setStaffStatusMessage(null);
    if (!newStaffName.trim() || !newStaffEmail.includes('@') || newStaffPassword.length < 8) {
      setStaffStatusError('Provide name, valid email, and password (min 8 chars).');
      return;
    }

    if (supabase && session) {
      const { data, error } = await supabase.functions.invoke('create-staff', {
        body: {
          full_name: newStaffName.trim(),
          email: newStaffEmail.trim().toLowerCase(),
          password: newStaffPassword,
          role: newStaffRole,
          active: true,
        },
      });
      if (error) {
        setStaffStatusError(error.message);
        return;
      }
      if (data?.error) {
        setStaffStatusError(String(data.error));
        return;
      }
      await fetchStaffOperationalData();
      setStaffStatusMessage('Staff user provisioned securely via server-side Edge Function.');
    } else {
      const created: StaffProfile = {
        id: `staff-${Date.now()}`,
        email: newStaffEmail.trim().toLowerCase(),
        full_name: newStaffName.trim(),
        role: newStaffRole,
        active: true,
        created_at: new Date().toISOString(),
      };
      setStaffList((prev) => [created, ...prev]);
      setStaffStatusMessage(`Demo staff account ${created.email} added.`);
    }
    setNewStaffName('');
    setNewStaffEmail('');
    setNewStaffPassword('');
  };

  // --------------------------------------------------------------------------
  // Computed Dashboard & Analytics Data
  // --------------------------------------------------------------------------
  const analytics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'Cancelled');
    const totalSales = validOrders.reduce((s, o) => s + o.total, 0);
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOrders = orders.filter((o) => o.created_at.slice(0, 10) === todayStr);
    const pendingCount = orders.filter((o) => o.status === 'Pending').length;
    const preparingCount = orders.filter((o) => o.status === 'Preparing').length;
    const readyCount = orders.filter((o) => o.status === 'Ready').length;
    const completedCount = orders.filter((o) => o.status === 'Delivered').length;

    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const ord of validOrders) {
      for (const item of ord.items) {
        const cur = itemMap.get(item.item_name_snapshot) ?? {
          name: item.item_name_snapshot,
          qty: 0,
          revenue: 0,
        };
        cur.qty += item.quantity;
        cur.revenue += item.line_total;
        itemMap.set(item.item_name_snapshot, cur);
      }
    }
    const topItems = Array.from(itemMap.values()).sort((a, b) => b.qty - a.qty).slice(0, 5);

    const dailyBuckets: { label: string; count: number; sales: number }[] = [];
    for (let i = reportDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const dayOrders = orders.filter((o) => o.created_at.slice(0, 10) === key);
      const daySales = dayOrders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + o.total, 0);
      dailyBuckets.push({
        label: key.slice(5),
        count: dayOrders.length,
        sales: daySales,
      });
    }

    return {
      totalSales,
      todayCount: todayOrders.length,
      pendingCount,
      preparingCount,
      readyCount,
      completedCount,
      topItems,
      dailyBuckets,
    };
  }, [orders, reportDays]);

  const visibleCustomerCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order),
    [categories]
  );

  const visibleCustomerItems = useMemo(() => {
    const activeCatIds = new Set(visibleCustomerCategories.map((c) => c.id));
    return menuItems.filter((item) => {
      if (!activeCatIds.has(item.category_id)) return false;
      if (selectedCategoryId !== 'ALL' && item.category_id !== selectedCategoryId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [menuItems, visibleCustomerCategories, selectedCategoryId, searchQuery]);

  const chefSpecialItem = useMemo(
    () => menuItems.find((m) => m.featured && m.available) ?? menuItems[0] ?? null,
    [menuItems]
  );

  const bundleItems = useMemo(() => {
    const doro = menuItems.find((m) => m.id === 'item-doro') ?? menuItems[0];
    const tibs = menuItems.find((m) => m.id === 'item-tibs') ?? menuItems[1] ?? menuItems[0];
    return { doro, tibs };
  }, [menuItems]);

  const resolveImageSource = (item: Pick<MenuItem, 'image_url' | 'local_image_key'>): ImageSourcePropType => {
    if (item.image_url && item.image_url.startsWith('http')) {
      return { uri: item.image_url };
    }
    if (item.local_image_key && LOCAL_IMAGES[item.local_image_key]) {
      return LOCAL_IMAGES[item.local_image_key];
    }
    return LOCAL_IMAGES.hero;
  };

  const resolveOrderItemImage = (menuItemId: string | null): ImageSourcePropType => {
    const item = menuItemId ? menuItems.find((m) => m.id === menuItemId) : undefined;
    return item ? resolveImageSource(item) : LOCAL_IMAGES.hero;
  };

  // ==========================================================================
  // 8. PORTAL SWITCHER TOP STRIP (CLEAN ACCESS FOR 3D / GUEST / KITCHEN / MANAGER)
  // ==========================================================================
  const renderPortalHeader = () => (
    <View style={styles.topPortalBar}>
      <View style={styles.rowCenter}>
        <LotusEmblem size={28} />
        <View style={{ marginLeft: 10 }}>
          <Text style={styles.brandWordmark}>{hotelInfo.name.toUpperCase()}</Text>
          <Text style={styles.brandSub}>
            {IS_SUPABASE_CONFIGURED ? `Live Supabase · ${realtimeStatus}` : 'Demo Mode (Set EXPO_PUBLIC_SUPABASE_*)'}
          </Text>
        </View>
      </View>

      <View style={styles.portalTabs}>
        {(['showcase', 'customer', 'kitchen', 'manager'] as PortalMode[]).map((mode) => (
          <Pressable
            key={mode}
            accessibilityRole="button"
            onPress={() => {
              if (mode === 'customer') {
                openCustomerPortal();
              } else {
                setPortal(mode);
              }
            }}
            style={[styles.portalTabBtn, portal === mode && styles.portalTabBtnActive]}
          >
            <Text style={[styles.portalTabText, portal === mode && styles.portalTabTextActive]}>
              {mode === 'showcase'
                ? '3D View'
                : mode === 'customer'
                ? 'Guest App'
                : mode === 'kitchen'
                ? 'Kitchen'
                : 'Manager'}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  // ==========================================================================
  // 9. INTERACTIVE 3D REAL-FOOD PLATE SHOWCASE (FIRST SCREEN — MATCHING VIDEO)
  // ==========================================================================
  const renderShowcasePortal = () => {
    const activeDish = SHOWCASE_DISHES[showcaseDishIdx] ?? SHOWCASE_DISHES[0];
    const plateSize = isDesktop ? 330 : Math.min(250, Math.round(width * 0.62));
    const sectionH = Math.max(580, viewportHeight - 58);

    const tiltRotY = plateTilt.x.interpolate({ inputRange: [-1, 1], outputRange: ['-22deg', '22deg'] });
    const tiltRotX = plateTilt.y.interpolate({ inputRange: [-1, 1], outputRange: ['20deg', '-20deg'] });
    const spinRotate = plateSpinAnim.interpolate({ inputRange: [0, 1], outputRange: ['-38deg', '0deg'] });
    const floatY = plateFloatAnim.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] });

    const openDishInCustomerFlow = (dish: ShowcaseDish) => {
      const found = menuItems.find((m) => m.id === dish.menuItemId) ?? menuItems[0] ?? null;
      if (found) {
        setActiveFoodItem(found);
        setFoodQty(1);
        setFoodNote('');
      }
      if (selectedRoom) {
        setCustomerScreen(found ? 'food_details' : 'menu_home');
        setPortal('customer');
      } else {
        openCustomerPortal('qr_scanner');
      }
    };

    return (
      <View style={styles.showcaseRoot}>
        <ScrollView ref={stageScrollRef} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
          {/* SECTION 1: HERO 3D PLATE CAROUSEL */}
          <View style={[styles.showcaseHeroSection, { minHeight: sectionH }]}>
            <CurvedRibbonSvg color={activeDish.ribbonColor} />

            {/* Top Studio Nav */}
            <View style={styles.showcaseTopNav}>
              <View style={styles.rowCenter}>
                <LotusEmblem size={24} />
                <Text style={styles.showcaseLogo}>MESKEREM</Text>
              </View>
              <View style={styles.rowCenter}>
                <Pressable
                  accessibilityLabel="Search menu"
                  onPress={() => openCustomerPortal('qr_scanner')}
                  style={styles.showcaseIconBtn}
                >
                  <Text style={styles.showcaseIconGlyph}>🔍</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="Open room menu"
                  onPress={() => openCustomerPortal('qr_scanner')}
                  style={styles.showcaseIconBtn}
                >
                  <Text style={styles.showcaseIconGlyph}>☰</Text>
                </Pressable>
              </View>
            </View>

            {/* 3-Column Stage: Real 3D Plate + Stacked Title + Overview/Ingredients Card */}
            <View style={[styles.showcaseStageRow, !isDesktop && { flexDirection: 'column', gap: 22 }]}>
              {/* Left: Real-Food 3D Circular Plate */}
              <View style={styles.showcasePlateCol}>
                <Animated.View
                  {...platePanResponder.panHandlers}
                  style={[
                    styles.plate3DShadowWrap,
                    {
                      width: plateSize,
                      height: plateSize,
                      borderRadius: plateSize / 2,
                      transform: [
                        { perspective: 1000 },
                        { translateY: floatY },
                        { rotateX: tiltRotX },
                        { rotateY: tiltRotY },
                        { rotate: spinRotate },
                        { scale: plateScaleAnim },
                      ],
                    },
                  ]}
                >
                  <View style={[styles.plateCeramicRim, { width: plateSize, height: plateSize, borderRadius: plateSize / 2 }]}>
                    <Image
                      source={LOCAL_IMAGES[activeDish.imageKey]}
                      style={{ width: plateSize - 12, height: plateSize - 12, borderRadius: (plateSize - 12) / 2 }}
                      resizeMode="cover"
                    />
                  </View>
                </Animated.View>
              </View>

              {/* Center: Dish Eyebrow, Bold Stacked Title & Inline Actions */}
              <View style={[styles.showcaseTitleCol, !isDesktop && { alignItems: 'center' }]}>
                <Text style={styles.showcaseEyebrow}>{activeDish.eyebrow}</Text>
                <Text style={[styles.showcaseDisplayTitle, !isDesktop && { fontSize: 38, lineHeight: 40, textAlign: 'center' }]}>
                  {activeDish.titleLine1}
                </Text>
                <Text style={[styles.showcaseDisplayTitle, !isDesktop && { fontSize: 38, lineHeight: 40, textAlign: 'center' }]}>
                  {activeDish.titleLine2}
                </Text>

                <View style={[styles.showcaseInlineActions, !isDesktop && { justifyContent: 'center' }]}>
                  <Pressable onPress={() => setShowcaseTab('ingredients')} style={styles.showcaseActionLink}>
                    <Text style={styles.showcaseActionText}>👁 View ingredients</Text>
                  </Pressable>
                  <Pressable onPress={() => openDishInCustomerFlow(activeDish)} style={styles.showcaseActionLink}>
                    <Text style={styles.showcaseActionText}>🍽 Explore dish ↗</Text>
                  </Pressable>
                </View>
              </View>

              {/* Right: Overview / Ingredients Spec Card */}
              <View style={styles.showcaseSpecCard}>
                <View style={styles.showcaseSpecTabs}>
                  <Pressable
                    onPress={() => setShowcaseTab('overview')}
                    style={[styles.showcaseSpecTabBtn, showcaseTab === 'overview' && styles.showcaseSpecTabActive]}
                  >
                    <Text style={[styles.showcaseSpecTabText, showcaseTab === 'overview' && styles.showcaseSpecTabTextActive]}>
                      Overview
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setShowcaseTab('ingredients')}
                    style={[styles.showcaseSpecTabBtn, showcaseTab === 'ingredients' && styles.showcaseSpecTabActive]}
                  >
                    <Text style={[styles.showcaseSpecTabText, showcaseTab === 'ingredients' && styles.showcaseSpecTabTextActive]}>
                      Ingredients
                    </Text>
                  </Pressable>
                </View>

                <Text style={styles.showcaseCardKicker}>MADE WITH CHARACTER</Text>
                <View style={[styles.showcaseNumBadge, { backgroundColor: activeDish.accentColor }]}>
                  <Text style={[styles.showcaseNumBadgeText, { color: activeDish.badgeTextColor }]}>
                    {activeDish.index}
                  </Text>
                </View>

                {showcaseTab === 'overview' ? (
                  <>
                    <Text style={styles.showcaseCardHeading}>{activeDish.tagline}</Text>
                    <Text style={styles.showcaseCardBody}>{activeDish.description}</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.showcaseCardHeading}>Fresh kitchen prep · {activeDish.prepMinutes} min</Text>
                    <View style={{ marginTop: 6, gap: 4 }}>
                      {activeDish.ingredients.map((ing) => (
                        <Text key={ing} style={styles.showcaseCardBody}>
                          · {ing}
                        </Text>
                      ))}
                    </View>
                  </>
                )}

                <View style={styles.showcaseCardDivider} />
                <View style={styles.rowBetween}>
                  <Text style={styles.showcasePriceTag}>{formatETB(activeDish.price)}</Text>
                  <Pressable onPress={() => openDishInCustomerFlow(activeDish)}>
                    <Text style={styles.showcaseOrderMini}>Order Now →</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Bottom 4-Plate Selector Carousel */}
            <View style={styles.showcaseThumbBar}>
              <Pressable
                accessibilityLabel="Previous dish"
                onPress={() => selectShowcaseDish(showcaseDishIdx - 1)}
                style={styles.showcaseArrowBtn}
              >
                <Text style={styles.showcaseArrowGlyph}>←</Text>
              </Pressable>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.showcaseThumbScroll}
              >
                {SHOWCASE_DISHES.map((dish, idx) => {
                  const active = idx === showcaseDishIdx;
                  return (
                    <Pressable
                      key={dish.index}
                      onPress={() => selectShowcaseDish(idx)}
                      style={[
                        styles.showcaseThumbCard,
                        active && { borderColor: dish.accentColor, backgroundColor: '#FFFFFF' },
                      ]}
                    >
                      <View style={[styles.showcaseThumbRing, active && { borderColor: dish.accentColor }]}>
                        <Image source={LOCAL_IMAGES[dish.imageKey]} style={styles.showcaseThumbImg} resizeMode="cover" />
                      </View>
                      <Text style={styles.showcaseThumbTitle} numberOfLines={1}>
                        {dish.shortName}
                      </Text>
                      <Text style={styles.showcaseThumbSub} numberOfLines={1}>
                        {dish.thumbSub}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                accessibilityLabel="Next dish"
                onPress={() => selectShowcaseDish(showcaseDishIdx + 1)}
                style={styles.showcaseArrowBtn}
              >
                <Text style={styles.showcaseArrowGlyph}>→</Text>
              </Pressable>
            </View>

            {/* Hero Bottom Controls */}
            <View style={styles.showcaseBottomBar}>
              <Pressable
                onPress={() => stageScrollRef.current?.scrollTo({ y: sectionH, animated: true })}
                style={styles.rowCenter}
              >
                <Text style={styles.showcaseBottomLabel}>🍽 Our Menu</Text>
                <Text style={styles.showcaseBottomCounter}>
                  {'   '}
                  {activeDish.index} —— 0{SHOWCASE_DISHES.length}
                </Text>
              </Pressable>

              <Pressable
                accessibilityLabel={showcasePaused ? 'Play showcase rotation' : 'Pause showcase rotation'}
                onPress={() => setShowcasePaused((p) => !p)}
                style={styles.showcasePauseBtn}
              >
                <Text style={styles.showcasePauseGlyph}>{showcasePaused ? '▶' : '⏸'}</Text>
              </Pressable>

              <Pressable onPress={() => stageScrollRef.current?.scrollTo({ y: sectionH, animated: true })}>
                <Text style={styles.showcaseBottomLabel}>Scroll to explore ↓</Text>
              </Pressable>
            </View>
          </View>

          {/* SECTION 2: FIND YOUR NEW FAVOURITE (4 REAL CIRCULAR PLATES) */}
          <View style={styles.showcaseFavSection}>
            <View style={styles.showcaseSectionMetaRow}>
              <Text style={styles.showcaseSectionKicker}>FROM OUR KITCHEN · WITH LOVE</Text>
              <Text style={styles.showcaseSectionKicker}>01 — 04</Text>
            </View>

            <View style={[styles.showcaseFavHeader, !isDesktop && { flexDirection: 'column', alignItems: 'flex-start', gap: 10 }]}>
              <View>
                <Text style={styles.showcaseFavTitle}>Find your</Text>
                <Text style={styles.showcaseFavTitleItalic}>new favourite.</Text>
              </View>
              <Text style={styles.showcaseFavCaption}>
                Our signature favourites. A little taste of Meskerem. Four plates worth slowing down for.
              </Text>
            </View>

            <View style={[styles.showcaseFourGrid, !isDesktop && { flexWrap: 'wrap' }]}>
              {SHOWCASE_DISHES.map((dish, idx) => (
                <Pressable
                  key={dish.index}
                  onPress={() => {
                    selectShowcaseDish(idx);
                    stageScrollRef.current?.scrollTo({ y: 0, animated: true });
                  }}
                  style={[styles.showcaseFourCard, !isDesktop && { width: '47%' }]}
                >
                  <View style={styles.showcaseFourPlateShadow}>
                    <Image
                      source={LOCAL_IMAGES[dish.imageKey]}
                      style={styles.showcaseFourPlateImg}
                      resizeMode="cover"
                    />
                  </View>
                  <Text style={styles.showcaseFourIndex}>{dish.eyebrow}</Text>
                  <Text style={styles.showcaseFourName}>{dish.shortName}</Text>
                  <Pressable onPress={() => openDishInCustomerFlow(dish)}>
                    <Text style={styles.showcaseFourAction}>Discover the dish →</Text>
                  </Pressable>
                </Pressable>
              ))}
            </View>
          </View>

          {/* SECTION 3: A GOOD DAY STARTS WITH A GREAT PLATE */}
          <View style={styles.showcasePhilosophySection}>
            <Text style={styles.showcaseSectionKicker}>THE MESKEREM PHILOSOPHY</Text>
            <Text style={styles.showcasePhilHeadline}>A good day starts</Text>
            <Text style={styles.showcasePhilHeadlineItalic}>with a great plate.</Text>
            <Text style={styles.showcasePhilBody}>
              Food brings us back to the things that matter. Warm injera. A shared table. A little taste of home.
            </Text>

            <Pressable
              style={styles.showcaseDarkPillBtn}
              onPress={() => openCustomerPortal('qr_scanner')}
            >
              <Text style={styles.showcaseDarkPillText}>Meet your next favourite ↗</Text>
            </Pressable>

            <View style={styles.showcaseFooterBar}>
              <Text style={styles.showcaseFooterBrand}>MESKEREM HOTEL</Text>
              <Text style={styles.showcaseFooterMuted}>Real food. Made fresh.</Text>
              <Pressable onPress={() => stageScrollRef.current?.scrollTo({ y: 0, animated: true })}>
                <Text style={styles.showcaseFooterBrand}>Back to the kitchen ↑</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  };

  // ==========================================================================
  // 10. CUSTOMER APP — QR ROOM GATE + REDESIGNED MENU HOME (2x6 VERTICAL GRID)
  // ==========================================================================
  const renderCustomerPortal = () => {
    const effectiveScreen: CustomerScreen =
      !selectedRoom && (customerScreen === 'menu_home' || customerScreen === 'categories')
        ? 'qr_scanner'
        : customerScreen;

    const trackerStepIndex = (() => {
      if (!trackedOrder) return 1;
      switch (trackedOrder.status) {
        case 'Pending':
        case 'Accepted':
          return 0;
        case 'Preparing':
          return 1;
        case 'Ready':
          return 2;
        case 'Delivered':
          return 3;
        default:
          return 0;
      }
    })();

    const renderPhoneBottomNav = () => (
      <View style={styles.culinaryBottomBar}>
        <Pressable
          style={styles.culinaryNavItem}
          onPress={() => setCustomerScreen(selectedRoom ? 'menu_home' : 'qr_scanner')}
        >
          <Text style={[styles.culinaryNavLabel, effectiveScreen === 'menu_home' && { color: THEME.orange }]}>
            Home
          </Text>
        </Pressable>
        <Pressable
          style={styles.culinaryNavItem}
          onPress={() => setCustomerScreen(selectedRoom ? 'categories' : 'qr_scanner')}
        >
          <Text style={[styles.culinaryNavLabel, effectiveScreen === 'categories' && { color: THEME.orange }]}>
            Menu
          </Text>
        </Pressable>

        <View style={styles.centerFabWrap}>
          <Pressable
            style={styles.centerOrderFab}
            onPress={() => setCustomerScreen('cart')}
          >
            <Text style={styles.centerOrderFabIcon}>🛍</Text>
            {cartCount > 0 && (
              <View style={styles.centerOrderBadge}>
                <Text style={styles.centerOrderBadgeText}>{cartCount}</Text>
              </View>
            )}
          </Pressable>
          <Text style={styles.centerOrderLabel}>Order</Text>
        </View>

        <Pressable style={styles.culinaryNavItem} onPress={() => setCustomerScreen('tracking')}>
          <Text style={[styles.culinaryNavLabel, effectiveScreen === 'tracking' && { color: THEME.orange }]}>
            Track
          </Text>
        </Pressable>
        <Pressable style={styles.culinaryNavItem} onPress={() => setCustomerScreen('guest_info')}>
          <Text style={[styles.culinaryNavLabel, effectiveScreen === 'guest_info' && { color: THEME.orange }]}>
            Profile
          </Text>
        </Pressable>
      </View>
    );

    return (
      <View style={styles.phoneViewportOuter}>
        <View style={[styles.phoneFrame, isDesktop && styles.phoneFrameDesktop]}>
          {/* Menu Home Top Bar */}
          {effectiveScreen === 'menu_home' && (
            <View style={styles.menuTopBar}>
              <View style={styles.rowCenter}>
                <Pressable
                  style={styles.menuTopIconBtn}
                  onPress={() => setCustomerScreen('categories')}
                >
                  <Text style={styles.menuHamburger}>☰</Text>
                </Pressable>
                <Pressable onPress={() => setCustomerScreen('qr_scanner')}>
                  <Text style={styles.deliverToCaption}>Deliver to</Text>
                  <Text style={styles.deliverToRoom}>
                    Room {selectedRoom?.room_number ?? 'Scan QR'} ⌄
                  </Text>
                </Pressable>
              </View>

              <ChefHatOutlineSvg size={24} color={THEME.orange} />

              <View style={styles.rowCenter}>
                <Pressable
                  style={styles.menuTopIconBtn}
                  onPress={() => setCustomerScreen('tracking')}
                >
                  <Text style={styles.menuTopEmoji}>🔔</Text>
                  <View style={styles.topCountPill}>
                    <Text style={styles.topCountText}>{trackedOrder ? 1 : 3}</Text>
                  </View>
                </Pressable>
                <Pressable
                  style={styles.menuTopIconBtn}
                  onPress={() => setCustomerScreen('cart')}
                >
                  <Text style={styles.menuTopEmoji}>🛒</Text>
                  {cartCount > 0 && (
                    <View style={styles.topCountPill}>
                      <Text style={styles.topCountText}>{cartCount}</Text>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>
          )}

          <ScrollView contentContainerStyle={styles.phoneScrollContent}>
            {/* Screen 1: Welcome / Splash */}
            {effectiveScreen === 'splash' && (
              <View style={styles.splashContainer}>
                <Image source={LOCAL_IMAGES.hero} style={styles.splashHeroImg} resizeMode="cover" />
                <View style={styles.splashBody}>
                  <LotusEmblem size={68} />
                  <Text style={styles.goldTitle}>MESKEREM HOTEL</Text>
                  <Text style={styles.subtitleText}>{hotelInfo.tagline}</Text>
                  <Text style={styles.mutedCenterText}>
                    Order authentic Ethiopian and international room dining without creating an account.
                  </Text>
                  <Pressable
                    style={styles.primaryGoldBtn}
                    onPress={() => setCustomerScreen('qr_scanner')}
                  >
                    <Text style={styles.primaryGoldBtnText}>Scan Room QR to Start →</Text>
                  </Pressable>
                  <Pressable
                    style={styles.outlineGoldBtn}
                    onPress={() => setCustomerScreen('manual_room')}
                  >
                    <Text style={styles.outlineGoldBtnText}>Select Room Manually</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Screen 2: QR Scanner (Required before Menu Home) */}
            {effectiveScreen === 'qr_scanner' && (
              <View style={styles.screenPad}>
                <Pressable
                  onPress={() => (selectedRoom ? setCustomerScreen('menu_home') : setPortal('showcase'))}
                >
                  <Text style={styles.backLink}>
                    {selectedRoom ? '‹ Back to Menu' : '‹ Back to 3D Showcase'}
                  </Text>
                </Pressable>
                <Text style={styles.screenHeading}>Scan Room QR Code</Text>
                <Text style={styles.mutedText}>
                  Select your room by scanning your suite QR code before accessing the room dining menu.
                </Text>

                <View style={styles.qrScanFrame}>
                  <QrMatrixSvg value={qrInput || 'MH-QR-101-A9F2'} size={150} />
                  <Text style={styles.mutedSmall}>Point phone camera at the in-room tent card</Text>
                </View>

                <TextInput
                  style={styles.input}
                  placeholder="Paste QR token (e.g. MH-QR-101-A9F2)"
                  placeholderTextColor={THEME.muted}
                  value={qrInput}
                  onChangeText={setQrInput}
                />

                {qrError && (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{qrError}</Text>
                  </View>
                )}

                <Pressable
                  style={styles.primaryGoldBtn}
                  onPress={() => void handleValidateRoomQr(qrInput)}
                >
                  <Text style={styles.primaryGoldBtnText}>Verify Room QR</Text>
                </Pressable>

                <View style={styles.quickTestRow}>
                  <Pressable
                    style={styles.smallChipBtn}
                    onPress={() => {
                      setQrInput('MH-QR-101-A9F2');
                      void handleValidateRoomQr('MH-QR-101-A9F2');
                    }}
                  >
                    <Text style={styles.smallChipText}>Scan Room 101 QR</Text>
                  </Pressable>
                  <Pressable
                    style={styles.smallChipBtn}
                    onPress={() => {
                      setQrInput('MH-QR-102-B7C4');
                      void handleValidateRoomQr('MH-QR-102-B7C4');
                    }}
                  >
                    <Text style={styles.smallChipText}>Scan Room 102 QR</Text>
                  </Pressable>
                  <Pressable
                    style={styles.smallChipBtn}
                    onPress={() => {
                      setQrInput('MH-QR-201-M5K9');
                      void handleValidateRoomQr('MH-QR-201-M5K9');
                    }}
                  >
                    <Text style={styles.smallChipText}>Test Maintenance (201)</Text>
                  </Pressable>
                  <Pressable
                    style={styles.smallChipBtn}
                    onPress={() => void handleValidateRoomQr('INVALID-QR-999')}
                  >
                    <Text style={styles.smallChipText}>Test Invalid QR</Text>
                  </Pressable>
                </View>

                <Pressable
                  style={styles.outlineGoldBtn}
                  onPress={() => setCustomerScreen('manual_room')}
                >
                  <Text style={styles.outlineGoldBtnText}>Choose Room Manually</Text>
                </Pressable>
              </View>
            )}

            {/* Screen 3: Manual Room */}
            {effectiveScreen === 'manual_room' && (
              <View style={styles.screenPad}>
                <Pressable onPress={() => setCustomerScreen('qr_scanner')}>
                  <Text style={styles.backLink}>‹ Back to QR</Text>
                </Pressable>
                <Text style={styles.screenHeading}>Select Your Room</Text>
                <Text style={styles.mutedText}>
                  Only active rooms can place orders. Rooms under Maintenance are blocked.
                </Text>

                {rooms.map((room) => {
                  const blocked = room.status === 'Maintenance';
                  return (
                    <Pressable
                      key={room.id}
                      disabled={blocked}
                      onPress={() => {
                        setSelectedRoom(room);
                        setCustomerScreen('menu_home');
                      }}
                      style={[
                        styles.roomCard,
                        selectedRoom?.id === room.id && styles.cardSelected,
                        blocked && styles.cardDisabled,
                      ]}
                    >
                      <View>
                        <Text style={styles.cardTitle}>Room {room.room_number}</Text>
                        <Text style={styles.mutedSmall}>{room.floor_label}</Text>
                      </View>
                      <Text
                        style={{
                          color: blocked ? THEME.danger : THEME.goldBright,
                          fontWeight: '600',
                          fontSize: 13,
                        }}
                      >
                        {blocked ? 'Maintenance (Blocked)' : `${room.status} · Select ›`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Screen 4: Menu Home (2x6 Vertical Signature Dishes Grid + Suite Bundles Below) */}
            {effectiveScreen === 'menu_home' && (
              <View>
                {/* Hero Banner */}
                <View style={styles.menuHeroBanner}>
                  <Image source={LOCAL_IMAGES.tibs} style={styles.menuHeroPhoto} resizeMode="cover" />
                  <View style={styles.menuHeroScrim} />
                  <View style={styles.menuHeroTextWrap}>
                    <Text style={styles.menuHeroWhiteTitle}>Meskerem{'\n'}Flavor,</Text>
                    <Text style={styles.menuHeroOrangeTitle}>Delivered{'\n'}  Fresh</Text>
                    <View style={styles.menuHeroLimeBar} />
                    <Text style={styles.menuHeroSub}>
                      Hot, spiced &amp; made fresh for Room {selectedRoom?.room_number ?? 'Suite'}.
                    </Text>
                  </View>
                </View>

                <View style={styles.menuInnerPad}>
                  {/* Search Pill + Circular Orange Filter Button */}
                  <View style={styles.searchPillRow}>
                    <Text style={styles.searchGlyph}>🔍</Text>
                    <TextInput
                      style={styles.searchPillInput}
                      placeholder="Search for meals, combos, drinks..."
                      placeholderTextColor="#8F877D"
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                    <Pressable
                      style={styles.searchFilterBtn}
                      onPress={() => setCustomerScreen('categories')}
                    >
                      <Text style={styles.searchFilterGlyph}>⚙</Text>
                    </Pressable>
                  </View>

                  {/* Horizontal Square Icon Category Strip */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginTop: 14 }}
                  >
                    <Pressable
                      style={[styles.catSquareTile, selectedCategoryId === 'ALL' && styles.catSquareTileActive]}
                      onPress={() => setSelectedCategoryId('ALL')}
                    >
                      <CategoryGlyphSvg name="All" active={selectedCategoryId === 'ALL'} />
                      <Text style={styles.catSquareLabel} numberOfLines={1}>
                        All
                      </Text>
                    </Pressable>
                    {visibleCustomerCategories.map((cat) => {
                      const active = selectedCategoryId === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          style={[styles.catSquareTile, active && styles.catSquareTileActive]}
                          onPress={() => setSelectedCategoryId(cat.id)}
                        >
                          <CategoryGlyphSvg name={cat.name} active={active} />
                          <Text style={styles.catSquareLabel} numberOfLines={1}>
                            {cat.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {/* Signature Dishes Header */}
                  <View style={[styles.rowBetween, { marginTop: 16 }]}>
                    <View style={styles.rowCenter}>
                      <Text style={styles.culinarySectionTitle}>Signature Dishes</Text>
                      <Text style={styles.culinarySparkle}> ✦</Text>
                    </View>
                    <Pressable onPress={() => setCustomerScreen('categories')}>
                      <Text style={styles.viewAllLink}>View all ›</Text>
                    </Pressable>
                  </View>

                  {/* Vertical 2-Column Grid (2 x 6) of Signature Dishes */}
                  {visibleCustomerItems.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <Text style={styles.mutedText}>No matching dishes found.</Text>
                    </View>
                  ) : (
                    <View style={styles.sigDishGrid}>
                      {visibleCustomerItems.slice(0, 12).map((item) => (
                        <Pressable
                          key={item.id}
                          style={styles.sigDishGridCard}
                          onPress={() => {
                            setActiveFoodItem(item);
                            setFoodQty(1);
                            setFoodNote('');
                            setCustomerScreen('food_details');
                          }}
                        >
                          <View style={styles.sigDishImgWrap}>
                            <Image
                              source={resolveImageSource(item)}
                              style={styles.sigDishImg}
                              resizeMode="cover"
                            />
                            {item.featured && (
                              <View style={styles.bestsellerPill}>
                                <Text style={styles.bestsellerText}>BESTSELLER</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.sigDishName} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <View style={styles.sigDishFooter}>
                            <Text style={styles.sigDishPrice}>{formatETB(item.price)}</Text>
                            <Pressable
                              disabled={!item.available}
                              style={[
                                styles.orangePlusBtn,
                                !item.available && { backgroundColor: '#2B2520' },
                              ]}
                              onPress={() => addToCart(item, 1, '')}
                            >
                              <Text style={styles.orangePlusText}>+</Text>
                            </Pressable>
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {/* Suite Bundles Header (Directly under the 2x6 Signature Grid) */}
                  <View style={[styles.rowBetween, { marginTop: 18 }]}>
                    <View style={styles.rowCenter}>
                      <Text style={styles.culinarySectionTitle}>Suite Bundles</Text>
                      <Text style={styles.bundleSubItalic}>  Perfect for sharing!</Text>
                    </View>
                    <Pressable onPress={() => setCustomerScreen('categories')}>
                      <Text style={styles.viewAllLink}>View all ›</Text>
                    </Pressable>
                  </View>

                  {/* 2-Column Suite Bundles Cards */}
                  <View style={styles.twoColRow}>
                    <View style={styles.bundleCard}>
                      <View style={styles.bundleTagLime}>
                        <Text style={styles.bundleTagLimeText}>SUITE FEAST</Text>
                      </View>
                      <Text style={styles.bundleLines}>Doro Wot{'\n'}+ Chechebsa{'\n'}+ 2 Drinks</Text>
                      <View style={styles.bundleBottomRow}>
                        <Text style={styles.sigDishPrice}>475 ETB</Text>
                        <Image source={LOCAL_IMAGES.doro_wot} style={styles.bundleThumb} resizeMode="cover" />
                      </View>
                      <Pressable
                        style={styles.whiteArrowBtn}
                        onPress={() => {
                          if (bundleItems.doro) addToCart(bundleItems.doro, 1, 'Suite Feast');
                        }}
                      >
                        <Text style={styles.whiteArrowText}>→</Text>
                      </Pressable>
                    </View>

                    <View style={styles.bundleCard}>
                      <View style={styles.bundleTagDark}>
                        <Text style={styles.bundleTagDarkText}>ROYAL COMBO</Text>
                      </View>
                      <Text style={styles.bundleLines}>Beef Tibs{'\n'}+ Pizza{'\n'}+ Espresso</Text>
                      <View style={styles.bundleBottomRow}>
                        <Text style={styles.sigDishPrice}>695 ETB</Text>
                        <Image source={LOCAL_IMAGES.tibs} style={styles.bundleThumb} resizeMode="cover" />
                      </View>
                      <Pressable
                        style={styles.whiteArrowBtn}
                        onPress={() => {
                          if (bundleItems.tibs) addToCart(bundleItems.tibs, 1, 'Royal Combo');
                        }}
                      >
                        <Text style={styles.whiteArrowText}>→</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* 2-Column Chef Specials + Meskerem Feast Fest Promo */}
                  <View style={styles.twoColRow}>
                    <View style={styles.bundleCard}>
                      <Text style={styles.culinaryCardHeading}>Chef Specials</Text>
                      <Text style={styles.culinaryCardSub}>Made with ♥ by our chefs</Text>
                      {chefSpecialItem && (
                        <>
                          <Text style={styles.chefItemTitle} numberOfLines={1}>
                            {chefSpecialItem.name}
                          </Text>
                          <Text style={styles.chefItemDesc} numberOfLines={2}>
                            {chefSpecialItem.description}
                          </Text>
                          <View style={styles.bundleBottomRow}>
                            <Text style={styles.sigDishPrice}>{formatETB(chefSpecialItem.price)}</Text>
                            <Image
                              source={resolveImageSource(chefSpecialItem)}
                              style={styles.chefThumbCircle}
                              resizeMode="cover"
                            />
                          </View>
                          <Pressable
                            style={styles.orangePlusFloat}
                            onPress={() => addToCart(chefSpecialItem, 1, 'Chef Special')}
                          >
                            <Text style={styles.orangePlusText}>+</Text>
                          </Pressable>
                        </>
                      )}
                    </View>

                    <View style={styles.orangePromoCard}>
                      <Text style={styles.promoHeadline}>MESKEREM{'\n'}FEAST FEST</Text>
                      <Text style={styles.promoSubText}>Complimentary Jebena Espresso on combos</Text>
                      <View style={styles.bundleBottomRow}>
                        <Pressable
                          style={styles.limeOrderPill}
                          onPress={() => {
                            if (chefSpecialItem) {
                              setActiveFoodItem(chefSpecialItem);
                              setCustomerScreen('food_details');
                            }
                          }}
                        >
                          <Text style={styles.limeOrderPillText}>Order Now</Text>
                        </Pressable>
                        <Image source={LOCAL_IMAGES.pizza} style={styles.bundleThumb} resizeMode="cover" />
                      </View>
                    </View>
                  </View>

                  {/* 2-Column Live Order Tracker + Suite Rewards */}
                  <View style={styles.twoColRow}>
                    <View style={styles.bundleCard}>
                      <Text style={styles.culinaryCardHeading}>Live Order Tracker</Text>
                      <Text style={styles.culinaryCardSub}>
                        {trackedOrder ? `${trackedOrder.order_number} · ${trackedOrder.status}` : 'Kitchen ready!'}
                      </Text>
                      <View style={styles.miniTrackerRow}>
                        <View style={styles.miniStep}>
                          <Text style={{ color: trackerStepIndex >= 0 ? THEME.lime : '#666', fontSize: 12 }}>
                            ✓
                          </Text>
                          <Text style={styles.miniStepLbl}>Received</Text>
                        </View>
                        <View style={styles.miniDash} />
                        <View style={styles.miniStep}>
                          <Text style={{ color: trackerStepIndex >= 1 ? THEME.orange : '#666', fontSize: 12 }}>
                            🍳
                          </Text>
                          <Text style={[styles.miniStepLbl, { color: THEME.orangeBright }]}>Prep</Text>
                        </View>
                        <View style={styles.miniDash} />
                        <View style={styles.miniStep}>
                          <Text style={{ color: trackerStepIndex >= 2 ? THEME.lime : '#666', fontSize: 12 }}>
                            🍽
                          </Text>
                          <Text style={styles.miniStepLbl}>Ready</Text>
                        </View>
                      </View>
                      <View style={[styles.rowBetween, { marginTop: 10 }]}>
                        <Text style={styles.etaLabel}>15–22 min</Text>
                        <Pressable
                          style={styles.trackMiniBtn}
                          onPress={() => setCustomerScreen('tracking')}
                        >
                          <Text style={styles.trackMiniBtnText}>Track Order</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.bundleCard}>
                      <Text style={styles.culinaryCardHeading}>Suite Dining</Text>
                      <Text style={styles.culinaryCardSub}>
                        Room {selectedRoom?.room_number ?? '—'} Verified
                      </Text>
                      <View style={[styles.rowBetween, { marginTop: 10 }]}>
                        <View>
                          <Text style={styles.miniStepLbl}>Session</Text>
                          <Text style={styles.sigDishPrice}>VIP · {cartCount}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.miniStepLbl}>Checkout</Text>
                          <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Pay at Room</Text>
                        </View>
                      </View>
                      <View style={[styles.rowBetween, { marginTop: 12, gap: 6 }]}>
                        <View style={styles.progressTrack}>
                          <View style={styles.progressFill} />
                        </View>
                        <Pressable
                          style={styles.suiteMiniBtn}
                          onPress={() => setCustomerScreen('guest_info')}
                        >
                          <Text style={styles.suiteMiniBtnText}>View Suite</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* Screen 5: Categories */}
            {effectiveScreen === 'categories' && (
              <View style={styles.screenPad}>
                <Text style={styles.screenHeading}>Menu Categories</Text>
                <Text style={styles.mutedText}>Select a category to filter room dining items.</Text>
                {visibleCustomerCategories.map((cat) => {
                  const count = menuItems.filter((m) => m.category_id === cat.id && m.available).length;
                  return (
                    <Pressable
                      key={cat.id}
                      style={styles.roomCard}
                      onPress={() => {
                        setSelectedCategoryId(cat.id);
                        setCustomerScreen('menu_home');
                      }}
                    >
                      <View>
                        <Text style={styles.cardTitle}>{cat.name}</Text>
                        <Text style={styles.mutedSmall}>{count} available dishes</Text>
                      </View>
                      <Text style={styles.textGold}>Browse ›</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Screen 6: Food Details */}
            {effectiveScreen === 'food_details' && activeFoodItem && (
              <View style={styles.screenPad}>
                <Pressable onPress={() => setCustomerScreen('menu_home')}>
                  <Text style={styles.backLink}>‹ Back to Menu</Text>
                </Pressable>
                <Image
                  source={resolveImageSource(activeFoodItem)}
                  style={styles.detailHeroImage}
                  resizeMode="cover"
                />
                <Text style={styles.goldHeading}>{activeFoodItem.name}</Text>
                <Text style={styles.foodPriceLarge}>{formatETB(activeFoodItem.price)}</Text>
                <Text style={styles.mutedText}>{activeFoodItem.description}</Text>
                <Text style={styles.mutedSmall}>
                  Estimated kitchen prep: ~{activeFoodItem.prep_minutes} mins
                </Text>

                <TextInput
                  style={[styles.input, { marginTop: 14 }]}
                  placeholder="Item note (e.g. mild spice, extra injera)"
                  placeholderTextColor={THEME.muted}
                  value={foodNote}
                  onChangeText={setFoodNote}
                />

                <View style={[styles.rowBetween, { marginVertical: 14 }]}>
                  <Text style={styles.cardTitle}>Quantity</Text>
                  <View style={styles.qtyControl}>
                    <Pressable
                      style={styles.qtyBtn}
                      onPress={() => setFoodQty((q) => Math.max(1, q - 1))}
                    >
                      <Text style={styles.qtyBtnText}>−</Text>
                    </Pressable>
                    <Text style={styles.qtyVal}>{foodQty}</Text>
                    <Pressable style={styles.qtyBtn} onPress={() => setFoodQty((q) => q + 1)}>
                      <Text style={styles.qtyBtnText}>+</Text>
                    </Pressable>
                  </View>
                </View>

                <Pressable
                  disabled={!activeFoodItem.available}
                  style={[
                    styles.primaryGoldBtn,
                    !activeFoodItem.available && { opacity: 0.45 },
                  ]}
                  onPress={() => {
                    addToCart(activeFoodItem, foodQty, foodNote);
                    setCustomerScreen('cart');
                  }}
                >
                  <Text style={styles.primaryGoldBtnText}>
                    {activeFoodItem.available
                      ? `Add to Cart · ${formatETB(activeFoodItem.price * foodQty)}`
                      : 'Currently Unavailable'}
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Screen 7: Shopping Cart */}
            {effectiveScreen === 'cart' && (
              <View style={styles.screenPad}>
                <Text style={styles.screenHeading}>Your Cart</Text>
                <Text style={styles.mutedSmall}>
                  Delivering to Room {selectedRoom?.room_number ?? 'Not selected'}
                </Text>

                {cart.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.cardTitle}>Your cart is empty</Text>
                    <Text style={styles.mutedSmall}>Add Ethiopian classics or beverages from the menu.</Text>
                    <Pressable
                      style={[styles.primaryGoldBtn, { marginTop: 14 }]}
                      onPress={() => setCustomerScreen(selectedRoom ? 'menu_home' : 'qr_scanner')}
                    >
                      <Text style={styles.primaryGoldBtnText}>
                        {selectedRoom ? 'Explore Menu' : 'Scan Room QR First'}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    {cart.map((line, index) => (
                      <View key={`${line.menu_item_id}-${index}`} style={styles.cartRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cardTitle}>{line.name}</Text>
                          <Text style={styles.mutedSmall}>
                            {formatETB(line.unit_price)} each {line.note ? `· ${line.note}` : ''}
                          </Text>
                        </View>
                        <View style={styles.qtyControl}>
                          <Pressable style={styles.qtyBtn} onPress={() => updateCartQty(index, -1)}>
                            <Text style={styles.qtyBtnText}>−</Text>
                          </Pressable>
                          <Text style={styles.qtyVal}>{line.quantity}</Text>
                          <Pressable style={styles.qtyBtn} onPress={() => updateCartQty(index, 1)}>
                            <Text style={styles.qtyBtnText}>+</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}

                    <TextInput
                      style={[styles.input, { marginTop: 12 }]}
                      placeholder="Special instructions (e.g. knock softly, extra napkins)"
                      placeholderTextColor={THEME.muted}
                      value={customerNote}
                      onChangeText={setCustomerNote}
                    />

                    <View style={styles.summaryBox}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.mutedText}>Subtotal</Text>
                        <Text style={styles.cardTitle}>{formatETB(cartSubtotal)}</Text>
                      </View>
                      <View style={styles.rowBetween}>
                        <Text style={styles.cardTitle}>Total (Pay at Room)</Text>
                        <Text style={styles.foodPriceLarge}>{formatETB(cartSubtotal)}</Text>
                      </View>
                    </View>

                    <Pressable
                      style={styles.primaryGoldBtn}
                      onPress={() => {
                        setCheckoutError(null);
                        setCustomerScreen('checkout');
                      }}
                    >
                      <Text style={styles.primaryGoldBtnText}>Proceed to Checkout</Text>
                    </Pressable>
                  </>
                )}
              </View>
            )}

            {/* Screen 8: Checkout */}
            {effectiveScreen === 'checkout' && (
              <View style={styles.screenPad}>
                <Pressable onPress={() => setCustomerScreen('cart')}>
                  <Text style={styles.backLink}>‹ Back to Cart</Text>
                </Pressable>
                <Text style={styles.screenHeading}>Checkout</Text>
                <View style={styles.summaryBox}>
                  <Text style={styles.cardTitle}>Room {selectedRoom?.room_number ?? '—'}</Text>
                  <Text style={styles.mutedSmall}>
                    Payment method: Pay at Room / Cash on Delivery (V1)
                  </Text>
                  <View style={styles.divider} />
                  {cart.map((line, i) => (
                    <View key={i} style={[styles.rowBetween, { marginVertical: 4 }]}>
                      <Text style={styles.mutedText}>
                        {line.name} × {line.quantity}
                      </Text>
                      <Text style={styles.ivoryText}>{formatETB(line.unit_price * line.quantity)}</Text>
                    </View>
                  ))}
                  <View style={styles.divider} />
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>Total</Text>
                    <Text style={styles.foodPriceLarge}>{formatETB(cartSubtotal)}</Text>
                  </View>
                </View>

                <View style={[styles.rowBetween, { marginVertical: 10 }]}>
                  <Text style={styles.mutedSmall}>Simulate network failure (test retry &amp; cart preservation)</Text>
                  <Switch
                    value={simulateNetworkError}
                    onValueChange={setSimulateNetworkError}
                    trackColor={{ true: THEME.gold, false: THEME.surfaceMuted }}
                  />
                </View>

                {checkoutError && (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{checkoutError}</Text>
                  </View>
                )}

                <Pressable
                  disabled={submittingOrder}
                  style={[styles.primaryGoldBtn, submittingOrder && { opacity: 0.6 }]}
                  onPress={() => void placeOrder()}
                >
                  {submittingOrder ? (
                    <ActivityIndicator color="#080808" />
                  ) : (
                    <Text style={styles.primaryGoldBtnText}>Place Order · {formatETB(cartSubtotal)}</Text>
                  )}
                </Pressable>
              </View>
            )}

            {/* Screen 9: Order Success */}
            {effectiveScreen === 'success' && trackedOrder && (
              <View style={[styles.screenPad, { alignItems: 'center', paddingTop: 28 }]}>
                <View style={styles.successCircle}>
                  <Text style={styles.successCheck}>✓</Text>
                </View>
                <Text style={styles.goldHeading}>Order Placed!</Text>
                <Text style={styles.orderNumberHero}>{trackedOrder.order_number}</Text>
                <Text style={styles.mutedText}>
                  Room {trackedOrder.room_number} · Total {formatETB(trackedOrder.total)}
                </Text>
                <Text style={styles.mutedSmall}>
                  Private tracking token: {trackedOrder.tracking_token}
                </Text>

                <Pressable
                  style={[styles.primaryGoldBtn, { width: '100%', marginTop: 24 }]}
                  onPress={() => setCustomerScreen('tracking')}
                >
                  <Text style={styles.primaryGoldBtnText}>Track Order Live</Text>
                </Pressable>
                <Pressable
                  style={[styles.outlineGoldBtn, { width: '100%' }]}
                  onPress={() => setCustomerScreen('menu_home')}
                >
                  <Text style={styles.outlineGoldBtnText}>Order More</Text>
                </Pressable>
              </View>
            )}

            {/* Screen 10: Order Tracking */}
            {effectiveScreen === 'tracking' && (
              <View style={styles.screenPad}>
                <Text style={styles.screenHeading}>Track Order</Text>
                {trackedOrder ? (
                  <View style={styles.summaryBox}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.goldHeading}>{trackedOrder.order_number}</Text>
                      <Text style={{ color: getStatusColor(trackedOrder.status), fontWeight: '700' }}>
                        {trackedOrder.status}
                      </Text>
                    </View>
                    <Text style={styles.mutedSmall}>
                      Room {trackedOrder.room_number} · Placed {formatTime(trackedOrder.created_at)}
                    </Text>

                    {trackedOrder.status === 'Cancelled' ? (
                      <View style={[styles.errorBox, { marginTop: 14 }]}>
                        <Text style={styles.errorText}>
                          Order Cancelled: {trackedOrder.cancellation_reason ?? 'Cancelled by kitchen'}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ marginTop: 16 }}>
                        {(['Pending', 'Accepted', 'Preparing', 'Ready', 'Delivered'] as OrderStatus[]).map(
                          (step, idx) => {
                            const steps: OrderStatus[] = [
                              'Pending',
                              'Accepted',
                              'Preparing',
                              'Ready',
                              'Delivered',
                            ];
                            const reached = steps.indexOf(trackedOrder.status) >= idx;
                            return (
                              <View key={step} style={styles.timelineRow}>
                                <View
                                  style={[
                                    styles.timelineDot,
                                    reached && { backgroundColor: THEME.goldBright, borderColor: THEME.goldBright },
                                  ]}
                                />
                                <Text style={reached ? styles.ivoryText : styles.mutedText}>{step}</Text>
                              </View>
                            );
                          }
                        )}
                      </View>
                    )}

                    <View style={styles.divider} />
                    {trackedOrder.items.map((it) => (
                      <View key={it.id} style={[styles.rowBetween, { marginVertical: 2 }]}>
                        <Text style={styles.mutedSmall}>
                          {it.item_name_snapshot} × {it.quantity}
                        </Text>
                        <Text style={styles.mutedSmall}>{formatETB(it.line_total)}</Text>
                      </View>
                    ))}

                    <Pressable
                      style={[styles.outlineGoldBtn, { marginTop: 14 }]}
                      onPress={() =>
                        void refreshTrackedOrder(trackedOrder.order_number, trackedOrder.tracking_token)
                      }
                    >
                      <Text style={styles.outlineGoldBtnText}>Refresh Status</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={styles.mutedText}>
                    Enter your order number and private tracking token to inspect live progress.
                  </Text>
                )}

                <Text style={[styles.sectionLabel, { marginTop: 18 }]}>Lookup Another Order</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Order Number (e.g. MH-000101)"
                  placeholderTextColor={THEME.muted}
                  value={trackOrderNumberInput}
                  onChangeText={setTrackOrderNumberInput}
                />
                <TextInput
                  style={[styles.input, { marginTop: 8 }]}
                  placeholder="Private Tracking Token"
                  placeholderTextColor={THEME.muted}
                  value={trackTokenInput}
                  onChangeText={setTrackTokenInput}
                />
                {trackError && (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{trackError}</Text>
                  </View>
                )}
                <Pressable
                  style={styles.primaryGoldBtn}
                  onPress={() => void refreshTrackedOrder(trackOrderNumberInput, trackTokenInput)}
                >
                  <Text style={styles.primaryGoldBtnText}>Find Order</Text>
                </Pressable>
              </View>
            )}

            {/* Screen 11: Guest No-Login Profile / Room Info */}
            {effectiveScreen === 'guest_info' && (
              <View style={styles.screenPad}>
                <Text style={styles.screenHeading}>Guest Dining Profile</Text>
                <View style={styles.summaryBox}>
                  <Text style={styles.cardTitle}>No-Account Room Session</Text>
                  <Text style={styles.mutedSmall}>
                    Active Room: {selectedRoom ? `Room ${selectedRoom.room_number}` : 'Not set'}
                  </Text>
                  <Text style={styles.mutedSmall}>Hotel: {hotelInfo.name}</Text>
                  <Text style={styles.mutedSmall}>Reception: {hotelInfo.phone}</Text>
                </View>
                <Pressable
                  style={styles.primaryGoldBtn}
                  onPress={() => setCustomerScreen('tracking')}
                >
                  <Text style={styles.primaryGoldBtnText}>Track Current Order</Text>
                </Pressable>
                <Pressable
                  style={styles.outlineGoldBtn}
                  onPress={() => setCustomerScreen('qr_scanner')}
                >
                  <Text style={styles.outlineGoldBtnText}>Scan New Room QR</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>

          {effectiveScreen !== 'splash' && renderPhoneBottomNav()}
        </View>
      </View>
    );
  };

  // ==========================================================================
  // 11. KITCHEN STAFF PORTAL — 5 DESKTOP-FIRST SCREENS
  // ==========================================================================
  const renderKitchenPortal = () => {
    if (!activeStaff || activeStaff.role !== 'kitchen' || kitchenScreen === 'login') {
      return (
        <View style={[ks.loginShell, !isDesktop && { flexDirection: 'column' }]}>
          <View style={[ks.loginHero, !isDesktop && { minHeight: 240, flex: 0 }]}>
            <Image source={{ uri: KITCHEN_LOGIN_IMAGE }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
            <View style={ks.loginHeroShade} />
            <View style={ks.loginHeroCaption}>
              <LotusEmblem size={isDesktop ? 52 : 40} />
              <Text style={[ks.loginHeroTitle, !isDesktop && { fontSize: 26 }]}>Meskerem Culinary Command</Text>
            </View>
          </View>
          <View style={ks.loginPane}>
            <View style={ks.loginCard}>
              <View style={{ alignItems: 'center' }}>
                <LotusEmblem size={50} />
                <Text style={ks.loginBrand}>MESKEREM HOTEL</Text>
                <Text style={ks.loginTitle}>Kitchen Portal</Text>
                <Text style={ks.loginSub}>Authorized Kitchen Staff sign-in only</Text>
              </View>

              <Text style={ks.loginLabel}>Staff Email</Text>
              <TextInput
                style={[ks.loginInput, focusedLoginField === 'email' && ks.loginInputFocus]}
                placeholder="kitchen@meskeremhotel.com"
                placeholderTextColor="#8A7F70"
                autoCapitalize="none"
                value={loginEmail}
                onChangeText={setLoginEmail}
                onFocus={() => setFocusedLoginField('email')}
                onBlur={() => setFocusedLoginField(null)}
              />
              <Text style={ks.loginLabel}>Password</Text>
              <TextInput
                style={[ks.loginInput, focusedLoginField === 'password' && ks.loginInputFocus]}
                placeholder="••••••••"
                placeholderTextColor="#8A7F70"
                secureTextEntry
                value={loginPassword}
                onChangeText={setLoginPassword}
                onFocus={() => setFocusedLoginField('password')}
                onBlur={() => setFocusedLoginField(null)}
              />
              {authError && (
                <View style={[styles.errorBox, { width: '100%' }]}>
                  <Text style={styles.errorText}>{authError}</Text>
                </View>
              )}
              <Pressable
                style={(s: any) => [ks.loginBtn, s.hovered && { opacity: 0.94, transform: [{ translateY: -1 }] }, s.pressed && { transform: [{ scale: 0.98 }] }]}
                disabled={authLoading}
                onPress={() => void handleStaffLogin('kitchen')}
              >
                <Text style={ks.loginBtnText}>{authLoading ? 'Signing in...' : 'Sign In to Kitchen'}</Text>
              </Pressable>
              {!IS_SUPABASE_CONFIGURED && (
                <Pressable
                  style={(s: any) => [ks.loginDemoBtn, s.hovered && { borderColor: THEME.goldBright }]}
                  onPress={() => {
                    setLoginEmail('kitchen@meskeremhotel.com');
                    setLoginPassword('demo1234');
                  }}
                >
                  <Text style={ks.loginDemoText}>Fill Demo Kitchen Credentials</Text>
                </Pressable>
              )}
              <Text style={ks.loginFoot}>
                Staff accounts are provisioned by the Hotel Manager. Kitchen staff cannot modify menu prices or hotel settings.
              </Text>
            </View>
          </View>
        </View>
      );
    }

    const activeOrder = orders.find((o) => o.id === selectedOrderId) ?? orders[0] ?? null;
    const incomingOrders = orders.filter((o) =>
      ['Pending', 'Accepted', 'Preparing', 'Ready'].includes(o.status)
    );
    const historyOrders = orders.filter((o) => {
      const matchesStatus =
        orderFilterStatus === 'ALL' ? true : o.status === orderFilterStatus;
      const q = orderSearchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        o.order_number.toLowerCase().includes(q) ||
        o.room_number.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });

    const navItems: { key: KitchenScreen; label: string }[] = [
      { key: 'dashboard', label: 'Kitchen Queue' },
      { key: 'order_details', label: 'Order Details' },
      { key: 'order_history', label: 'Order History' },
      { key: 'profile', label: 'My Profile' },
    ];

    return (
      <View style={[ks.desktopShell, !isDesktop && { flexDirection: 'column' }]}>
        <View style={isDesktop ? ks.sidebar : ks.tabletNavBar}>
          <Text style={ks.sidebarHeader}>KITCHEN ADMIN</Text>
          {navItems.map((nav) => (
            <Pressable
              key={nav.key}
              style={(s: any) => [[ks.sidebarItem, kitchenScreen === nav.key && ks.sidebarItemActive], s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
              onPress={() => setKitchenScreen(nav.key)}
            >
              <Text
                style={kitchenScreen === nav.key ? ks.sidebarTextActive : ks.sidebarText}
              >
                {nav.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView style={ks.desktopMain} contentContainerStyle={{ padding: 20 }}>
          {staffStatusMessage && (
            <View style={ks.successBox}>
              <Text style={ks.ivoryText}>{staffStatusMessage}</Text>
            </View>
          )}
          {staffStatusError && (
            <View style={ks.errorBox}>
              <Text style={ks.errorText}>{staffStatusError}</Text>
            </View>
          )}

          {kitchenScreen === 'dashboard' && (
            <View>
              <Text style={ks.goldHeading}>Kitchen Dashboard</Text>
              <View style={ks.kpiRow}>
                <View style={ks.kpiCard}>
                  <Text style={ks.mutedSmall}>New / Pending</Text>
                  <Text style={[ks.kpiVal, { color: THEME.warning }]}>{analytics.pendingCount}</Text>
                </View>
                <View style={ks.kpiCard}>
                  <Text style={ks.mutedSmall}>Preparing</Text>
                  <Text style={[ks.kpiVal, { color: THEME.purple }]}>{analytics.preparingCount}</Text>
                </View>
                <View style={ks.kpiCard}>
                  <Text style={ks.mutedSmall}>Ready for Pickup</Text>
                  <Text style={[ks.kpiVal, { color: THEME.success }]}>{analytics.readyCount}</Text>
                </View>
              </View>

              <Text style={ks.sectionLabel}>Incoming Orders</Text>
              {incomingOrders.length === 0 ? (
                <View style={ks.emptyBox}>
                  <Text style={ks.mutedText}>No active kitchen orders right now.</Text>
                </View>
              ) : (
                incomingOrders.map((ord) => (
                  <Pressable
                    key={ord.id}
                    style={(s: any) => [ks.orderRowCard, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                    onPress={() => {
                      setSelectedOrderId(ord.id);
                      setKitchenScreen('order_details');
                    }}
                  >
                    <View style={ks.thumbStack}>
                      {ord.items.slice(0, 3).map((it, idx) => (
                        <Image
                          key={it.id}
                          source={resolveOrderItemImage(it.menu_item_id)}
                          style={[ks.orderThumb, idx > 0 && { marginLeft: -18 }, { zIndex: 3 - idx }]}
                        />
                      ))}
                      {ord.items.length > 3 && (
                        <View style={[ks.orderThumb, ks.thumbMore, { marginLeft: -18 }]}>
                          <Text style={ks.thumbMoreText}>+{ord.items.length - 3}</Text>
                        </View>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={ks.cardTitle}>
                        {ord.order_number} · Room {ord.room_number}
                      </Text>
                      <Text style={ks.mutedSmall}>
                        {ord.items.map((i) => `${i.item_name_snapshot} ×${i.quantity}`).join(', ')}
                      </Text>
                      {ord.customer_note ? (
                        <Text style={[ks.mutedSmall, { color: THEME.goldBright }]}>
                          Note: {ord.customer_note}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={ks.ivoryText}>{formatETB(ord.total)}</Text>
                      <Text style={{ color: getStatusColor(ord.status), fontWeight: '700', marginTop: 4 }}>
                        {ord.status} · {formatTime(ord.created_at)}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </View>
          )}

          {kitchenScreen === 'order_details' && activeOrder && (
            <View>
              <Pressable onPress={() => setKitchenScreen('dashboard')}>
                <Text style={ks.backLink}>‹ Back to Queue</Text>
              </Pressable>
              <Text style={ks.goldHeading}>
                Order {activeOrder.order_number} · Room {activeOrder.room_number}
              </Text>
              <Text style={{ color: getStatusColor(activeOrder.status), fontWeight: '700', marginBottom: 14 }}>
                Status: {activeOrder.status} · Placed {formatDateTime(activeOrder.created_at)}
              </Text>

              <View style={ks.summaryBox}>
                <Text style={ks.sectionLabel}>Immutable Item Snapshots</Text>
                {activeOrder.items.map((it) => (
                  <View key={it.id} style={[ks.rowBetween, { paddingVertical: 6 }]}>
                    <Image source={resolveOrderItemImage(it.menu_item_id)} style={ks.detailThumb} />
                    <View style={{ flex: 1 }}>
                      <Text style={ks.ivoryText}>
                        {it.item_name_snapshot} × {it.quantity}
                      </Text>
                      {it.note ? <Text style={ks.mutedSmall}>Note: {it.note}</Text> : null}
                    </View>
                    <Text style={ks.ivoryText}>{formatETB(it.line_total)}</Text>
                  </View>
                ))}
                <View style={ks.divider} />
                <Text style={ks.mutedSmall}>
                  Guest Note: {activeOrder.customer_note || 'No special notes'}
                </Text>
                <Text style={[ks.foodPriceLarge, { marginTop: 8 }]}>
                  Total: {formatETB(activeOrder.total)}
                </Text>
              </View>

              <View style={ks.actionBtnRow}>
                {getAllowedNextStatuses(activeOrder.status)
                  .filter((s) => s !== 'Cancelled')
                  .map((next) => (
                    <Pressable
                      key={next}
                      style={(s: any) => [[ks.primaryGoldBtn, { flex: 1 }], s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                      onPress={() => void handleTransitionOrder(activeOrder, next)}
                    >
                      <Text style={ks.primaryGoldBtnText}>Mark {next}</Text>
                    </Pressable>
                  ))}
                {getAllowedNextStatuses(activeOrder.status).includes('Cancelled') && (
                  <Pressable
                    style={(s: any) => [ks.dangerBtn, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                    onPress={() => setShowCancelModal(true)}
                  >
                    <Text style={ks.ivoryText}>Cancel Order</Text>
                  </Pressable>
                )}
              </View>

              {showCancelModal && (
                <View style={[ks.summaryBox, { marginTop: 14 }]}>
                  <Text style={ks.cardTitle}>Cancellation Reason Required</Text>
                  <TextInput
                    style={[ks.input, { marginTop: 8 }]}
                    placeholder="e.g. Ingredient out of stock"
                    placeholderTextColor={THEME.muted}
                    value={cancelReasonInput}
                    onChangeText={setCancelReasonInput}
                  />
                  <View style={[ks.rowBetween, { marginTop: 10 }]}>
                    <Pressable style={(s: any) => [ks.outlineGoldBtn, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]} onPress={() => setShowCancelModal(false)}>
                      <Text style={ks.outlineGoldBtnText}>Close</Text>
                    </Pressable>
                    <Pressable
                      style={(s: any) => [ks.dangerBtn, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                      onPress={() =>
                        void handleTransitionOrder(activeOrder, 'Cancelled', cancelReasonInput)
                      }
                    >
                      <Text style={ks.ivoryText}>Confirm Cancel</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}

          {kitchenScreen === 'order_history' && (
            <View>
              <Text style={ks.goldHeading}>Order History</Text>
              <TextInput
                style={ks.input}
                placeholder="Search order number or room..."
                placeholderTextColor={THEME.muted}
                value={orderSearchQuery}
                onChangeText={setOrderSearchQuery}
              />
              <ScrollView horizontal style={{ marginVertical: 10 }}>
                {['ALL', 'Pending', 'Accepted', 'Preparing', 'Ready', 'Delivered', 'Cancelled'].map(
                  (st) => (
                    <Pressable
                      key={st}
                      style={(s: any) => [[ks.catTab, orderFilterStatus === st && ks.catTabActive], s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                      onPress={() => setOrderFilterStatus(st)}
                    >
                      <Text style={orderFilterStatus === st ? ks.catTabTextActive : ks.catTabText}>
                        {st}
                      </Text>
                    </Pressable>
                  )
                )}
              </ScrollView>
              {historyOrders.map((ord) => (
                <Pressable
                  key={ord.id}
                  style={(s: any) => [ks.orderRowCard, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                  onPress={() => {
                    setSelectedOrderId(ord.id);
                    setKitchenScreen('order_details');
                  }}
                >
                  <Image source={resolveOrderItemImage(ord.items[0]?.menu_item_id ?? null)} style={ks.orderThumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={ks.cardTitle}>
                      {ord.order_number} · Room {ord.room_number}
                    </Text>
                    <Text style={{ color: getStatusColor(ord.status), fontWeight: '700' }}>
                      {ord.status} · {formatETB(ord.total)}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          {kitchenScreen === 'profile' && (
            <View>
              <Text style={ks.goldHeading}>My Profile</Text>
              <View style={ks.summaryBox}>
                <Text style={ks.cardTitle}>{activeStaff.full_name}</Text>
                <Text style={ks.mutedText}>{activeStaff.email}</Text>
                <Text style={ks.textGold}>Role: {activeStaff.role.toUpperCase()}</Text>
              </View>
              <Text style={[ks.sectionLabel, { marginTop: 14 }]}>Change Password</Text>
              <TextInput
                style={ks.input}
                placeholder="Current password"
                placeholderTextColor={THEME.muted}
                secureTextEntry
                value={changePassCurrent}
                onChangeText={setChangePassCurrent}
              />
              <TextInput
                style={[ks.input, { marginTop: 8 }]}
                placeholder="New password (min 8 chars)"
                placeholderTextColor={THEME.muted}
                secureTextEntry
                value={changePassNew}
                onChangeText={setChangePassNew}
              />
              <Pressable
                style={(s: any) => [ks.outlineGoldBtn, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]}
                onPress={async () => {
                  if (changePassNew.length < 8) {
                    setStaffStatusError('Password must be at least 8 characters.');
                    return;
                  }
                  if (supabase) {
                    const { error } = await supabase.auth.updateUser({ password: changePassNew });
                    if (error) {
                      setStaffStatusError(error.message);
                      return;
                    }
                  }
                  setStaffStatusMessage('Password updated successfully.');
                  setChangePassCurrent('');
                  setChangePassNew('');
                }}
              >
                <Text style={ks.outlineGoldBtnText}>Update Password</Text>
              </Pressable>

              <Pressable style={(s: any) => [ks.dangerBtn, s.hovered && ks.hoverFx, s.pressed && ks.pressFx]} onPress={() => void handleStaffLogout()}>
                <Text style={ks.ivoryText}>Logout</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </View>
    );
  };

  // ==========================================================================
  // 12. HOTEL MANAGER / ADMIN PORTAL — 12 DESKTOP-FIRST SCREENS
  // ==========================================================================
  const renderManagerPortal = () => {
    if (!activeStaff || activeStaff.role !== 'manager' || managerScreen === 'login') {
      return (
        <View style={[ms.loginShell, !isDesktop && { flexDirection: 'column' }]}>
          <View style={[ms.loginHero, !isDesktop && { minHeight: 240, flex: 0 }]}>
            <Image source={{ uri: MANAGER_LOGIN_IMAGE }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
            <View style={ms.loginHeroShade} />
            <View style={ms.loginHeroCaption}>
              <Text style={[ms.loginHeroTitle, !isDesktop && { fontSize: 28 }]}>Run the whole house.</Text>
              <Text style={ms.loginHeroSub}>Menu, rooms, staff and sales in one place.</Text>
            </View>
          </View>
          <View style={ms.loginPane}>
            <View style={ms.loginCard}>
              <View style={ms.loginBrandRow}>
                <View style={ms.loginCrown}>
                  <Text style={{ fontSize: 18 }}>♛</Text>
                </View>
                <View>
                  <Text style={ms.loginBrand}>MESKEREM</Text>
                  <Text style={ms.loginBrandSub}>MANAGER PORTAL</Text>
                </View>
              </View>
              <Text style={ms.loginTitle}>Manager Login</Text>
              <Text style={ms.loginSub}>Sign in with your staff email and password.</Text>

              <Text style={ms.loginLabel}>Email address</Text>
              <TextInput
                style={[ms.loginInput, focusedLoginField === 'email' && ms.loginInputFocus]}
                placeholderTextColor="#6B7280"
                autoCapitalize="none"
                value={loginEmail}
                onChangeText={setLoginEmail}
                onFocus={() => setFocusedLoginField('email')}
                onBlur={() => setFocusedLoginField(null)}
              />
              <Text style={ms.loginLabel}>Password</Text>
              <View style={{ justifyContent: 'center' }}>
                <TextInput
                  style={[ms.loginInput, { paddingRight: 44 }, focusedLoginField === 'password' && ms.loginInputFocus]}
                  placeholderTextColor="#6B7280"
                  secureTextEntry={!showLoginPassword}
                  value={loginPassword}
                  onChangeText={setLoginPassword}
                  onFocus={() => setFocusedLoginField('password')}
                  onBlur={() => setFocusedLoginField(null)}
                />
                <Pressable
                  style={ms.eyeBtn}
                  onPress={() => setShowLoginPassword((v) => !v)}
                  accessibilityLabel={showLoginPassword ? 'Hide password' : 'Show password'}
                >
                  <Text style={{ color: '#9CA3AF', fontSize: 15 }}>{showLoginPassword ? '🙈' : '👁'}</Text>
                </Pressable>
              </View>
              {authError && (
                <View style={[styles.errorBox, { width: '100%' }]}>
                  <Text style={styles.errorText}>{authError}</Text>
                </View>
              )}
              <Pressable
                style={(s: any) => [ms.loginBtn, s.hovered && { backgroundColor: '#FF8A3D' }, s.pressed && { transform: [{ scale: 0.98 }] }]}
                disabled={authLoading}
                onPress={() => void handleStaffLogin('manager')}
              >
                <Text style={ms.loginBtnText}>{authLoading ? 'Signing in...' : '⇥  Login'}</Text>
              </Pressable>
              {!IS_SUPABASE_CONFIGURED && (
                <Pressable
                  style={(s: any) => [ms.loginDemoBtn, s.hovered && { backgroundColor: 'rgba(255,122,26,0.08)' }]}
                  onPress={() => {
                    setLoginEmail('manager@meskeremhotel.com');
                    setLoginPassword('demo1234');
                  }}
                >
                  <Text style={ms.loginDemoText}>Quick demo sign-in (manager@meskeremhotel.com / demo1234)</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      );
    }

    const managerNav: { key: ManagerScreen; label: string }[] = [
      { key: 'dashboard', label: 'Dashboard' },
      { key: 'orders', label: 'Orders' },
      { key: 'menu', label: 'Menu Items' },
      { key: 'categories', label: 'Categories' },
      { key: 'rooms', label: 'Rooms' },
      { key: 'qr_codes', label: 'QR Codes' },
      { key: 'staff', label: 'Staff' },
      { key: 'reports', label: 'Reports' },
      { key: 'notifications', label: 'Notifications' },
      { key: 'settings', label: 'Settings & Audit' },
    ];

    const unreadCount = notifications.filter((n) => !n.read_at).length;

    return (
      <View style={[ms.desktopShell, !isDesktop && { flexDirection: 'column' }]}>
        <View style={isDesktop ? ms.sidebar : ms.tabletNavBar}>
          <Text style={ms.sidebarHeader}>HOTEL MANAGER</Text>
          {managerNav.map((nav) => (
            <Pressable
              key={nav.key}
              style={(s: any) => [[ms.sidebarItem, managerScreen === nav.key && ms.sidebarItemActive], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
              onPress={() => setManagerScreen(nav.key)}
            >
              <Text
                style={managerScreen === nav.key ? ms.sidebarTextActive : ms.sidebarText}
              >
                {nav.label}
                {nav.key === 'notifications' && unreadCount > 0 ? ` (${unreadCount})` : ''}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView style={ms.desktopMain} contentContainerStyle={{ padding: 20 }}>
          {staffStatusMessage && (
            <View style={ms.successBox}>
              <Text style={ms.ivoryText}>{staffStatusMessage}</Text>
            </View>
          )}
          {staffStatusError && (
            <View style={ms.errorBox}>
              <Text style={ms.errorText}>{staffStatusError}</Text>
            </View>
          )}

          {managerScreen === 'dashboard' && (
            <View>
              <Text style={ms.goldHeading}>Hotel Manager Dashboard</Text>
              <View style={[ms.kpiRow, !isDesktop && { flexWrap: 'wrap' }]}>
                <View style={ms.kpiCard}>
                  <Text style={ms.mutedSmall}>Today&apos;s Orders</Text>
                  <Text style={ms.kpiVal}>{analytics.todayCount}</Text>
                </View>
                <View style={ms.kpiCard}>
                  <Text style={ms.mutedSmall}>Total Sales</Text>
                  <Text style={[ms.kpiVal, { color: THEME.goldBright }]}>
                    {formatETB(analytics.totalSales)}
                  </Text>
                </View>
                <View style={ms.kpiCard}>
                  <Text style={ms.mutedSmall}>Pending Orders</Text>
                  <Text style={[ms.kpiVal, { color: THEME.warning }]}>{analytics.pendingCount}</Text>
                </View>
                <View style={ms.kpiCard}>
                  <Text style={ms.mutedSmall}>Completed</Text>
                  <Text style={[ms.kpiVal, { color: THEME.success }]}>{analytics.completedCount}</Text>
                </View>
              </View>

              <View style={ms.summaryBox}>
                <Text style={ms.sectionLabel}>Quick Actions</Text>
                <View style={ms.actionBtnRow}>
                  <Pressable
                    style={(s: any) => [ms.primaryGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                    onPress={() => {
                      setEditingItemId(null);
                      setItemFormName('');
                      setItemFormDesc('');
                      setItemFormPrice('');
                      setItemFormAvailable(true);
                      setManagerScreen('menu_edit');
                    }}
                  >
                    <Text style={ms.primaryGoldBtnText}>+ Add Menu Item</Text>
                  </Pressable>
                  <Pressable style={(s: any) => [ms.outlineGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => setManagerScreen('rooms')}>
                    <Text style={ms.outlineGoldBtnText}>Manage Rooms</Text>
                  </Pressable>
                  <Pressable style={(s: any) => [ms.outlineGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => setManagerScreen('orders')}>
                    <Text style={ms.outlineGoldBtnText}>View Orders</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          {managerScreen === 'menu' && (
            <View>
              <View style={ms.rowBetween}>
                <Text style={ms.goldHeading}>Menu Management</Text>
                <Pressable
                  style={(s: any) => [ms.primaryGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                  onPress={() => {
                    setEditingItemId(null);
                    setItemFormName('');
                    setItemFormDesc('');
                    setItemFormPrice('');
                    setItemFormImageUrl('');
                    setItemFormAvailable(true);
                    setManagerScreen('menu_edit');
                  }}
                >
                  <Text style={ms.primaryGoldBtnText}>+ Add Food Item</Text>
                </Pressable>
              </View>
              <Text style={ms.mutedSmall}>
                Price edits apply only to new orders; historical orders keep immutable snapshot prices.
              </Text>
              {menuItems.map((item) => {
                const catName = categories.find((c) => c.id === item.category_id)?.name ?? '—';
                return (
                  <View key={item.id} style={ms.orderRowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={ms.cardTitle}>{item.name}</Text>
                      <Text style={ms.mutedSmall}>
                        {catName} · {formatETB(item.price)}
                      </Text>
                    </View>
                    <View style={ms.rowCenter}>
                      <Switch
                        value={item.available}
                        onValueChange={() => void handleToggleItemAvailable(item)}
                        trackColor={{ true: THEME.gold, false: THEME.surfaceMuted }}
                      />
                      <Pressable
                        style={(s: any) => [[ms.smallChipBtn, { marginLeft: 10 }], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                        onPress={() => {
                          setEditingItemId(item.id);
                          setItemFormName(item.name);
                          setItemFormDesc(item.description);
                          setItemFormPrice(String(item.price));
                          setItemFormCategoryId(item.category_id);
                          setItemFormImageUrl(item.image_url ?? '');
                          setItemFormAvailable(item.available);
                          setItemFormFeatured(item.featured);
                          setManagerScreen('menu_edit');
                        }}
                      >
                        <Text style={ms.smallChipText}>Edit</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {managerScreen === 'menu_edit' && (
            <View>
              <Pressable onPress={() => setManagerScreen('menu')}>
                <Text style={ms.backLink}>‹ Back to Menu</Text>
              </Pressable>
              <Text style={ms.goldHeading}>
                {editingItemId ? 'Edit Food Item' : 'Add Food Item'}
              </Text>
              <TextInput
                style={ms.input}
                placeholder="Dish name"
                placeholderTextColor={THEME.muted}
                value={itemFormName}
                onChangeText={setItemFormName}
              />
              <TextInput
                style={[ms.input, { marginTop: 10 }]}
                placeholder="Description"
                placeholderTextColor={THEME.muted}
                value={itemFormDesc}
                onChangeText={setItemFormDesc}
              />
              <TextInput
                style={[ms.input, { marginTop: 10 }]}
                placeholder="Price (ETB)"
                placeholderTextColor={THEME.muted}
                keyboardType="numeric"
                value={itemFormPrice}
                onChangeText={setItemFormPrice}
              />
              <TextInput
                style={[ms.input, { marginTop: 10 }]}
                placeholder="Image URL (or Supabase Storage public URL)"
                placeholderTextColor={THEME.muted}
                value={itemFormImageUrl}
                onChangeText={setItemFormImageUrl}
              />
              <Text style={[ms.sectionLabel, { marginTop: 12 }]}>Category</Text>
              <ScrollView horizontal style={{ marginBottom: 12 }}>
                {categories.map((cat) => (
                  <Pressable
                    key={cat.id}
                    style={(s: any) => [[ms.catTab, itemFormCategoryId === cat.id && ms.catTabActive], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                    onPress={() => setItemFormCategoryId(cat.id)}
                  >
                    <Text
                      style={
                        itemFormCategoryId === cat.id ? ms.catTabTextActive : ms.catTabText
                      }
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={ms.rowBetween}>
                <Text style={ms.ivoryText}>Available for Guest Ordering</Text>
                <Switch
                  value={itemFormAvailable}
                  onValueChange={setItemFormAvailable}
                  trackColor={{ true: THEME.gold, false: THEME.surfaceMuted }}
                />
              </View>
              {itemFormError && (
                <View style={ms.errorBox}>
                  <Text style={ms.errorText}>{itemFormError}</Text>
                </View>
              )}
              <View style={ms.actionBtnRow}>
                <Pressable style={(s: any) => [ms.primaryGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => void handleSaveMenuItem()}>
                  <Text style={ms.primaryGoldBtnText}>Save Dish</Text>
                </Pressable>
                <Pressable style={(s: any) => [ms.outlineGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => setManagerScreen('menu')}>
                  <Text style={ms.outlineGoldBtnText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}

          {managerScreen === 'categories' && (
            <View>
              <Text style={ms.goldHeading}>Category Management</Text>
              <View style={ms.summaryBox}>
                <TextInput
                  style={ms.input}
                  placeholder="New category name"
                  placeholderTextColor={THEME.muted}
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                />
                <TextInput
                  style={[ms.input, { marginTop: 8 }]}
                  placeholder="Sort order"
                  placeholderTextColor={THEME.muted}
                  keyboardType="numeric"
                  value={newCategoryOrder}
                  onChangeText={setNewCategoryOrder}
                />
                <Pressable style={(s: any) => [ms.primaryGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => void handleCreateCategory()}>
                  <Text style={ms.primaryGoldBtnText}>Add Category</Text>
                </Pressable>
              </View>
              {categories.map((cat) => (
                <View key={cat.id} style={ms.orderRowCard}>
                  <View>
                    <Text style={ms.cardTitle}>{cat.name}</Text>
                    <Text style={ms.mutedSmall}>Sort order: {cat.sort_order}</Text>
                  </View>
                  <Switch
                    value={cat.active}
                    onValueChange={() =>
                      setCategories((prev) =>
                        prev.map((c) => (c.id === cat.id ? { ...c, active: !c.active } : c))
                      )
                    }
                    trackColor={{ true: THEME.gold, false: THEME.surfaceMuted }}
                  />
                </View>
              ))}
            </View>
          )}

          {managerScreen === 'rooms' && (
            <View>
              <Text style={ms.goldHeading}>Room Management</Text>
              <View style={ms.summaryBox}>
                <TextInput
                  style={ms.input}
                  placeholder="Unique Room Number (e.g. 301)"
                  placeholderTextColor={THEME.muted}
                  value={newRoomNumber}
                  onChangeText={setNewRoomNumber}
                />
                <TextInput
                  style={[ms.input, { marginTop: 8 }]}
                  placeholder="Wing / Floor label"
                  placeholderTextColor={THEME.muted}
                  value={newRoomFloor}
                  onChangeText={setNewRoomFloor}
                />
                <Pressable style={(s: any) => [ms.primaryGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => void handleAddRoom()}>
                  <Text style={ms.primaryGoldBtnText}>+ Add Room</Text>
                </Pressable>
              </View>
              {rooms.map((rm) => (
                <View key={rm.id} style={ms.orderRowCard}>
                  <View>
                    <Text style={ms.cardTitle}>Room {rm.room_number}</Text>
                    <Text style={ms.mutedSmall}>{rm.floor_label}</Text>
                  </View>
                  <View style={ms.rowCenter}>
                    {(['Available', 'Occupied', 'Maintenance'] as RoomStatus[]).map((st) => (
                      <Pressable
                        key={st}
                        style={[
                          ms.smallChipBtn,
                          { marginLeft: 6 },
                          rm.status === st && { borderColor: THEME.goldBright, backgroundColor: THEME.surfaceMuted },
                        ]}
                        onPress={() => void handleCycleRoomStatus(rm, st)}
                      >
                        <Text style={ms.smallChipText}>{st}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}

          {managerScreen === 'qr_codes' && (
            <View>
              <Text style={ms.goldHeading}>QR Code Management</Text>
              <Text style={ms.mutedText}>
                Each room resolves uniquely to its active guest menu URL.
              </Text>
              <View style={ms.qrGrid}>
                {rooms.map((rm) => {
                  const url = buildQrUrl(rm.qr_token);
                  return (
                    <View key={rm.id} style={ms.qrPrintCard}>
                      <Text style={ms.goldHeading}>ROOM {rm.room_number}</Text>
                      <QrMatrixSvg value={url} size={140} />
                      <Text style={ms.mutedSmall}>{rm.qr_token}</Text>
                      <Pressable
                        style={(s: any) => [[ms.primaryGoldBtn, { width: '100%' }], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                        onPress={() => {
                          setQrInput(rm.qr_token);
                          void handleValidateRoomQr(rm.qr_token);
                        }}
                      >
                        <Text style={ms.primaryGoldBtnText}>Open Guest Menu</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {managerScreen === 'orders' && (
            <View>
              <Text style={ms.goldHeading}>Order Management</Text>
              <TextInput
                style={ms.input}
                placeholder="Search order # or room..."
                placeholderTextColor={THEME.muted}
                value={orderSearchQuery}
                onChangeText={setOrderSearchQuery}
              />
              {orders.map((ord) => (
                <View key={ord.id} style={ms.orderRowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={ms.cardTitle}>
                      {ord.order_number} · Room {ord.room_number}
                    </Text>
                    <Text style={ms.mutedSmall}>
                      {ord.items.map((i) => `${i.item_name_snapshot} (${formatETB(i.unit_price_snapshot)}) ×${i.quantity}`).join(', ')}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={ms.ivoryText}>{formatETB(ord.total)}</Text>
                    <Text style={{ color: getStatusColor(ord.status), fontWeight: '700' }}>
                      {ord.status}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {managerScreen === 'staff' && (
            <View>
              <Text style={ms.goldHeading}>Staff Management</Text>
              <View style={ms.summaryBox}>
                <Text style={ms.sectionLabel}>Provision New Staff (Server-Side Edge Function)</Text>
                <TextInput
                  style={ms.input}
                  placeholder="Full Name"
                  placeholderTextColor={THEME.muted}
                  value={newStaffName}
                  onChangeText={setNewStaffName}
                />
                <TextInput
                  style={[ms.input, { marginTop: 8 }]}
                  placeholder="Staff Email"
                  placeholderTextColor={THEME.muted}
                  autoCapitalize="none"
                  value={newStaffEmail}
                  onChangeText={setNewStaffEmail}
                />
                <TextInput
                  style={[ms.input, { marginTop: 8 }]}
                  placeholder="Temporary Password (min 8 chars)"
                  placeholderTextColor={THEME.muted}
                  secureTextEntry
                  value={newStaffPassword}
                  onChangeText={setNewStaffPassword}
                />
                <View style={[ms.rowCenter, { marginVertical: 10 }]}>
                  {(['kitchen', 'manager'] as StaffRole[]).map((r) => (
                    <Pressable
                      key={r}
                      style={(s: any) => [[ms.catTab, newStaffRole === r && ms.catTabActive], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                      onPress={() => setNewStaffRole(r)}
                    >
                      <Text style={newStaffRole === r ? ms.catTabTextActive : ms.catTabText}>
                        {r}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable style={(s: any) => [ms.primaryGoldBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => void handleCreateStaff()}>
                  <Text style={ms.primaryGoldBtnText}>Create Staff Account</Text>
                </Pressable>
              </View>

              {staffList.map((st) => (
                <View key={st.id} style={ms.orderRowCard}>
                  <View>
                    <Text style={ms.cardTitle}>{st.full_name}</Text>
                    <Text style={ms.mutedSmall}>
                      {st.email} · {st.role.toUpperCase()}
                    </Text>
                  </View>
                  <Switch
                    value={st.active}
                    onValueChange={() =>
                      setStaffList((prev) =>
                        prev.map((p) => (p.id === st.id ? { ...p, active: !p.active } : p))
                      )
                    }
                    trackColor={{ true: THEME.gold, false: THEME.surfaceMuted }}
                  />
                </View>
              ))}
            </View>
          )}

          {managerScreen === 'reports' && (
            <View>
              <View style={ms.rowBetween}>
                <Text style={ms.goldHeading}>Reports &amp; Analytics</Text>
                <View style={ms.rowCenter}>
                  {([7, 30] as const).map((days) => (
                    <Pressable
                      key={days}
                      style={(s: any) => [[ms.catTab, reportDays === days && ms.catTabActive], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                      onPress={() => setReportDays(days)}
                    >
                      <Text style={reportDays === days ? ms.catTabTextActive : ms.catTabText}>
                        {days} Days
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={ms.summaryBox}>
                <Text style={ms.sectionLabel}>Orders per Day (Live Database Aggregates)</Text>
                <View style={ms.barChartRow}>
                  {analytics.dailyBuckets.slice(-7).map((b) => {
                    const max = Math.max(1, ...analytics.dailyBuckets.map((d) => d.count));
                    const heightPct = Math.max(8, Math.round((b.count / max) * 100));
                    return (
                      <View key={b.label} style={ms.barCol}>
                        <Text style={ms.mutedSmall}>{b.count}</Text>
                        <View style={[ms.barFill, { height: heightPct }]} />
                        <Text style={ms.mutedSmall}>{b.label}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              <View style={[ms.summaryBox, { marginTop: 14 }]}>
                <Text style={ms.sectionLabel}>Top-Selling Items</Text>
                {analytics.topItems.map((ti) => (
                  <View key={ti.name} style={[ms.rowBetween, { marginVertical: 4 }]}>
                    <Text style={ms.ivoryText}>
                      {ti.name} — {ti.qty} orders
                    </Text>
                    <Text style={ms.textGold}>{formatETB(ti.revenue)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {managerScreen === 'notifications' && (
            <View>
              <View style={ms.rowBetween}>
                <Text style={ms.goldHeading}>Notifications</Text>
                <Pressable
                  style={(s: any) => [ms.smallChipBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                  onPress={() =>
                    setNotifications((prev) =>
                      prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
                    )
                  }
                >
                  <Text style={ms.smallChipText}>Mark All Read</Text>
                </Pressable>
              </View>
              {notifications.map((n) => (
                <Pressable
                  key={n.id}
                  style={(s: any) => [[ms.orderRowCard, !n.read_at && { borderColor: THEME.goldBright }], s.hovered && ms.hoverFx, s.pressed && ms.pressFx]}
                  onPress={() =>
                    setNotifications((prev) =>
                      prev.map((item) =>
                        item.id === n.id ? { ...item, read_at: new Date().toISOString() } : item
                      )
                    )
                  }
                >
                  <View style={{ flex: 1 }}>
                    <Text style={ms.cardTitle}>{n.title}</Text>
                    <Text style={ms.mutedSmall}>{n.message}</Text>
                  </View>
                  <Text style={ms.mutedSmall}>{n.read_at ? 'Read' : 'Unread'}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {managerScreen === 'settings' && (
            <View>
              <Text style={ms.goldHeading}>Hotel Settings &amp; Audit Log</Text>
              <View style={ms.summaryBox}>
                <Text style={ms.sectionLabel}>Hotel Identity</Text>
                <TextInput
                  style={ms.input}
                  value={hotelInfo.name}
                  onChangeText={(v: string) => setHotelInfo((h) => ({ ...h, name: v }))}
                />
                <TextInput
                  style={[ms.input, { marginTop: 8 }]}
                  value={hotelInfo.tagline}
                  onChangeText={(v: string) => setHotelInfo((h) => ({ ...h, tagline: v }))}
                />
                <View style={[ms.rowBetween, { marginTop: 12 }]}>
                  <Text style={ms.ivoryText}>New order alerts</Text>
                  <Switch
                    value={notifPrefs.new_order}
                    onValueChange={(v: boolean) => setNotifPrefs((p) => ({ ...p, new_order: v }))}
                    trackColor={{ true: THEME.gold, false: THEME.surfaceMuted }}
                  />
                </View>
              </View>

              <Text style={[ms.sectionLabel, { marginTop: 14 }]}>Audit Log</Text>
              {auditLogs.map((log) => (
                <View key={log.id} style={ms.orderRowCard}>
                  <View>
                    <Text style={ms.cardTitle}>{log.action}</Text>
                    <Text style={ms.mutedSmall}>
                      {log.actor_label} · {log.summary}
                    </Text>
                  </View>
                  <Text style={ms.mutedSmall}>{formatTime(log.created_at)}</Text>
                </View>
              ))}

              <Pressable style={(s: any) => [ms.dangerBtn, s.hovered && ms.hoverFx, s.pressed && ms.pressFx]} onPress={() => void handleStaffLogout()}>
                <Text style={ms.ivoryText}>Logout</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </View>
    );
  };

  // ==========================================================================
  // 13. ROOT RENDER
  // ==========================================================================
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      {renderPortalHeader()}
      <View style={{ flex: 1 }}>
        {portal === 'showcase' && renderShowcasePortal()}
        {portal === 'customer' && renderCustomerPortal()}
        {portal === 'kitchen' && renderKitchenPortal()}
        {portal === 'manager' && renderManagerPortal()}
      </View>
    </SafeAreaView>
  );
}

// ============================================================================
// 14. STYLESHEET — 3D SHOWCASE + CULINARY MENU HOME + PORTAL STYLES
// ============================================================================
const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    minHeight: Platform.OS === 'web' ? ('100vh' as unknown as number) : undefined,
    backgroundColor: THEME.bg,
  },
  topPortalBar: {
    backgroundColor: THEME.bgDeep,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    zIndex: 30,
  },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandWordmark: { color: THEME.gold, fontSize: 15, fontWeight: '900', letterSpacing: 1.4 },
  brandSub: { color: THEME.muted, fontSize: 10 },
  portalTabs: { flexDirection: 'row', gap: 6 },
  portalTabBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surface,
  },
  portalTabBtnActive: {
    backgroundColor: THEME.gold,
    borderColor: THEME.goldBright,
  },
  portalTabText: { color: THEME.ivory, fontSize: 11, fontWeight: '700' },
  portalTabTextActive: { color: THEME.stage, fontSize: 11, fontWeight: '900' },

  // Showcase 3D Real-Food Plate styles (matching video layout)
  showcaseRoot: { flex: 1, backgroundColor: '#EAE8E3' },
  showcaseHeroSection: {
    backgroundColor: '#EAE8E3',
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 22,
    justifyContent: 'space-between',
    position: 'relative',
    overflow: 'hidden',
  },
  showcaseTopNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  showcaseLogo: {
    color: '#181715',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 2,
    marginLeft: 8,
  },
  showcaseIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  showcaseIconGlyph: { color: '#181715', fontSize: 16, fontWeight: '700' },
  showcaseStageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 24,
    marginVertical: 14,
    zIndex: 8,
  },
  showcasePlateCol: { alignItems: 'center', justifyContent: 'center' },
  plate3DShadowWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 18 },
    elevation: 16,
  },
  plateCeramicRim: {
    backgroundColor: '#1E1D1B',
    borderWidth: 6,
    borderColor: '#2B2926',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  showcaseTitleCol: { flex: 1, justifyContent: 'center' },
  showcaseEyebrow: {
    color: '#6E6A63',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
    marginBottom: 8,
  },
  showcaseDisplayTitle: {
    color: '#181715',
    fontSize: 52,
    fontWeight: '900',
    lineHeight: 54,
    letterSpacing: -1,
  },
  showcaseInlineActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 18,
  },
  showcaseActionLink: { paddingVertical: 6 },
  showcaseActionText: { color: '#2E2C28', fontSize: 12, fontWeight: '600' },
  showcaseSpecCard: {
    width: 260,
    maxWidth: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(24, 23, 21, 0.08)',
  },
  showcaseSpecTabs: {
    flexDirection: 'row',
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(24, 23, 21, 0.1)',
    paddingBottom: 8,
    marginBottom: 14,
  },
  showcaseSpecTabBtn: { paddingBottom: 4 },
  showcaseSpecTabActive: { borderBottomWidth: 2, borderBottomColor: '#181715' },
  showcaseSpecTabText: { color: '#7D7870', fontSize: 12, fontWeight: '600' },
  showcaseSpecTabTextActive: { color: '#181715', fontWeight: '800' },
  showcaseCardKicker: {
    color: '#7D7870',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 10,
  },
  showcaseNumBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  showcaseNumBadgeText: { fontSize: 20, fontWeight: '900' },
  showcaseCardHeading: { color: '#181715', fontSize: 18, fontWeight: '800', marginBottom: 6 },
  showcaseCardBody: { color: '#5A564F', fontSize: 12.5, lineHeight: 18 },
  showcaseCardDivider: {
    height: 1,
    backgroundColor: 'rgba(24, 23, 21, 0.12)',
    marginVertical: 12,
  },
  showcasePriceTag: { color: '#181715', fontSize: 14, fontWeight: '800' },
  showcaseOrderMini: { color: '#181715', fontSize: 12, fontWeight: '700' },
  showcaseThumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    zIndex: 10,
    marginTop: 6,
  },
  showcaseArrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(24,23,21,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  showcaseArrowGlyph: { color: '#181715', fontSize: 15, fontWeight: '700' },
  showcaseThumbScroll: { gap: 10, paddingHorizontal: 4 },
  showcaseThumbCard: {
    width: 112,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderWidth: 1.5,
    borderColor: 'rgba(24,23,21,0.08)',
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  showcaseThumbRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
    marginBottom: 6,
  },
  showcaseThumbImg: { width: '100%', height: '100%' },
  showcaseThumbTitle: { color: '#181715', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  showcaseThumbSub: { color: '#6E6A63', fontSize: 9.5, textAlign: 'center', marginTop: 2 },
  showcaseBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    zIndex: 10,
  },
  showcaseBottomLabel: { color: '#5A564F', fontSize: 11, fontWeight: '600' },
  showcaseBottomCounter: { color: '#181715', fontSize: 11, fontWeight: '800' },
  showcasePauseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(24,23,21,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  showcasePauseGlyph: { color: '#181715', fontSize: 12, fontWeight: '800' },

  showcaseFavSection: {
    backgroundColor: '#E6E4DE',
    paddingHorizontal: 28,
    paddingVertical: 56,
    borderTopWidth: 1,
    borderTopColor: 'rgba(24,23,21,0.08)',
  },
  showcaseSectionMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  showcaseSectionKicker: {
    color: '#7D7870',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
  },
  showcaseFavHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 34,
  },
  showcaseFavTitle: { color: '#181715', fontSize: 42, fontWeight: '700', lineHeight: 46 },
  showcaseFavTitleItalic: {
    color: '#181715',
    fontSize: 44,
    fontWeight: '400',
    fontStyle: 'italic',
    fontFamily: SERIF_FONT,
    lineHeight: 48,
  },
  showcaseFavCaption: { color: '#6E6A63', fontSize: 12.5, lineHeight: 18, maxWidth: 260 },
  showcaseFourGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  showcaseFourCard: { flex: 1, minWidth: 150 },
  showcaseFourPlateShadow: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 210,
    borderRadius: 999,
    borderWidth: 4,
    borderColor: '#1E1D1B',
    overflow: 'hidden',
    alignSelf: 'center',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
  },
  showcaseFourPlateImg: { width: '100%', height: '100%' },
  showcaseFourIndex: { color: '#7D7870', fontSize: 9.5, fontWeight: '700', letterSpacing: 1.2 },
  showcaseFourName: { color: '#181715', fontSize: 16, fontWeight: '700', marginTop: 4 },
  showcaseFourAction: { color: '#4A463F', fontSize: 11.5, fontWeight: '600', marginTop: 10 },

  showcasePhilosophySection: {
    backgroundColor: '#DEDCD5',
    paddingHorizontal: 28,
    paddingTop: 72,
    paddingBottom: 28,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(24,23,21,0.08)',
  },
  showcasePhilHeadline: {
    color: '#181715',
    fontSize: 40,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 44,
  },
  showcasePhilHeadlineItalic: {
    color: '#181715',
    fontSize: 42,
    fontStyle: 'italic',
    fontFamily: SERIF_FONT,
    textAlign: 'center',
    lineHeight: 46,
  },
  showcasePhilBody: {
    color: '#5A564F',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 380,
    marginTop: 16,
  },
  showcaseDarkPillBtn: {
    backgroundColor: '#181715',
    borderRadius: 999,
    paddingHorizontal: 26,
    paddingVertical: 14,
    marginTop: 26,
  },
  showcaseDarkPillText: { color: '#FAF4E8', fontSize: 12.5, fontWeight: '700' },
  showcaseFooterBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(24,23,21,0.1)',
    paddingTop: 16,
    marginTop: 64,
  },
  showcaseFooterBrand: { color: '#181715', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  showcaseFooterMuted: { color: '#6E6A63', fontSize: 11 },

  // Phone viewport & Culinary Menu Home styles
  phoneViewportOuter: { flex: 1, alignItems: 'center', backgroundColor: THEME.bg },
  phoneFrame: { flex: 1, width: '100%', maxWidth: 460, backgroundColor: THEME.bgDeep },
  phoneFrameDesktop: {
    marginVertical: 14,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    overflow: 'hidden',
  },
  phoneScrollContent: { paddingBottom: 28 },

  menuTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#0D0B09',
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderSubtle,
  },
  menuTopIconBtn: { padding: 6, position: 'relative' },
  menuHamburger: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  deliverToCaption: { color: '#9D968D', fontSize: 10 },
  deliverToRoom: { color: THEME.orange, fontSize: 12, fontWeight: '800' },
  menuTopEmoji: { fontSize: 16 },
  topCountPill: {
    position: 'absolute',
    right: 0,
    top: 0,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: THEME.orange,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  topCountText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },

  menuHeroBanner: { height: 196, position: 'relative', overflow: 'hidden', backgroundColor: '#120F0D' },
  menuHeroPhoto: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  menuHeroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 9, 8, 0.72)',
  },
  menuHeroTextWrap: {
    position: 'absolute',
    left: 16,
    top: 18,
    bottom: 14,
    justifyContent: 'center',
    zIndex: 2,
  },
  menuHeroWhiteTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    fontStyle: 'italic',
    lineHeight: 29,
  },
  menuHeroOrangeTitle: {
    color: THEME.orange,
    fontSize: 28,
    fontWeight: '900',
    fontStyle: 'italic',
    lineHeight: 29,
  },
  menuHeroLimeBar: {
    width: 64,
    height: 3,
    borderRadius: 2,
    backgroundColor: THEME.lime,
    marginTop: 4,
  },
  menuHeroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 8, maxWidth: 195 },

  menuInnerPad: { paddingHorizontal: 14 },
  searchPillRow: {
    marginTop: -18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.borderSubtle,
    paddingLeft: 14,
    paddingRight: 5,
    paddingVertical: 4,
    zIndex: 4,
  },
  searchGlyph: { fontSize: 14, marginRight: 8 },
  searchPillInput: { flex: 1, color: '#FFFFFF', fontSize: 12, paddingVertical: 6 },
  searchFilterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchFilterGlyph: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  catSquareTile: {
    width: 62,
    height: 68,
    borderRadius: 14,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    gap: 5,
    paddingHorizontal: 4,
  },
  catSquareTileActive: {
    backgroundColor: THEME.orange,
    borderColor: THEME.orange,
  },
  catSquareLabel: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },

  culinarySectionTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', fontStyle: 'italic' },
  culinarySparkle: { color: THEME.lime, fontSize: 14 },
  viewAllLink: { color: THEME.orange, fontSize: 11, fontWeight: '700' },
  bundleSubItalic: { color: THEME.orangeBright, fontSize: 11, fontStyle: 'italic' },

  sigDishGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginTop: 10,
  },
  sigDishGridCard: {
    width: '48.5%',
    backgroundColor: THEME.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.borderSubtle,
    overflow: 'hidden',
  },
  sigDishImgWrap: { height: 108, position: 'relative', backgroundColor: '#221D18' },
  sigDishImg: { width: '100%', height: '100%' },
  bestsellerPill: {
    position: 'absolute',
    left: 7,
    top: 7,
    backgroundColor: THEME.lime,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  bestsellerText: { color: '#0A0908', fontSize: 8, fontWeight: '900' },
  sigDishName: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingTop: 8,
    minHeight: 36,
  },
  sigDishFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingBottom: 9,
    paddingTop: 4,
  },
  sigDishPrice: { color: THEME.orangeBright, fontSize: 12, fontWeight: '800' },
  orangePlusBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: THEME.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orangePlusFloat: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: THEME.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orangePlusText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', lineHeight: 18 },

  twoColRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  bundleCard: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.borderSubtle,
    padding: 10,
    position: 'relative',
    justifyContent: 'space-between',
  },
  bundleTagLime: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(183,227,44,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(183,227,44,0.4)',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  bundleTagLimeText: { color: THEME.lime, fontSize: 8, fontWeight: '900' },
  bundleTagDark: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  bundleTagDarkText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  bundleLines: { color: '#FFFFFF', fontSize: 11, fontWeight: '600', marginTop: 6, lineHeight: 15 },
  bundleBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  bundleThumb: { width: 46, height: 46, borderRadius: 10 },
  whiteArrowBtn: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteArrowText: { color: '#0A0908', fontSize: 13, fontWeight: '900' },

  culinaryCardHeading: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', fontStyle: 'italic' },
  culinaryCardSub: { color: '#9D968D', fontSize: 9, fontStyle: 'italic', marginTop: 1 },
  chefItemTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', marginTop: 6 },
  chefItemDesc: { color: '#9D968D', fontSize: 9, lineHeight: 12, marginTop: 2 },
  chefThumbCircle: { width: 46, height: 46, borderRadius: 23 },

  orangePromoCard: {
    flex: 1,
    backgroundColor: THEME.orange,
    borderRadius: 16,
    padding: 10,
    justifyContent: 'space-between',
  },
  promoHeadline: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', lineHeight: 17 },
  promoSubText: { color: 'rgba(255,255,255,0.9)', fontSize: 9, marginTop: 4 },
  limeOrderPill: {
    backgroundColor: THEME.lime,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  limeOrderPillText: { color: '#0A0908', fontSize: 10, fontWeight: '900' },

  miniTrackerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  miniStep: { alignItems: 'center' },
  miniStepLbl: { color: '#9D968D', fontSize: 8, marginTop: 2 },
  miniDash: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.2)', marginHorizontal: 3 },
  etaLabel: { color: THEME.orangeBright, fontSize: 9, fontWeight: '700' },
  trackMiniBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  trackMiniBtnText: { color: '#FFFFFF', fontSize: 9, fontWeight: '700' },
  progressTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  progressFill: { width: '68%', height: '100%', backgroundColor: THEME.lime },
  suiteMiniBtn: {
    borderWidth: 1,
    borderColor: 'rgba(183,227,44,0.55)',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  suiteMiniBtnText: { color: THEME.lime, fontSize: 9, fontWeight: '700' },

  culinaryBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#12100E',
    borderTopWidth: 1,
    borderTopColor: THEME.borderSubtle,
    paddingTop: 6,
    paddingBottom: 10,
  },
  culinaryNavItem: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  culinaryNavLabel: { color: '#9D968D', fontSize: 10, fontWeight: '700' },
  centerFabWrap: { alignItems: 'center', marginTop: -22 },
  centerOrderFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.orange,
    borderWidth: 4,
    borderColor: THEME.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerOrderFabIcon: { fontSize: 18 },
  centerOrderBadge: {
    position: 'absolute',
    right: -2,
    top: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: THEME.lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  centerOrderBadgeText: { color: '#0A0908', fontSize: 9, fontWeight: '900' },
  centerOrderLabel: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', marginTop: 2 },

  // Shared Portal / Auth / Admin styles
  splashContainer: { alignItems: 'center' },
  splashHeroImg: { width: '100%', height: 220 },
  splashBody: { padding: 24, alignItems: 'center', width: '100%' },
  goldTitle: {
    color: THEME.goldBright,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 2,
    marginTop: 14,
  },
  subtitleText: { color: THEME.ivory, fontSize: 15, marginTop: 4, letterSpacing: 1 },
  mutedCenterText: { color: THEME.muted, textAlign: 'center', marginTop: 12, marginBottom: 18, lineHeight: 20 },

  screenPad: { padding: 18 },
  backLink: { color: THEME.goldBright, fontSize: 14, fontWeight: '600', marginBottom: 10 },
  screenHeading: { color: THEME.ivory, fontSize: 22, fontWeight: '700', marginBottom: 6 },
  goldHeading: { color: THEME.goldBright, fontSize: 22, fontWeight: '700', marginBottom: 6 },
  sectionLabel: { color: THEME.gold, fontSize: 13, fontWeight: '700', marginVertical: 8 },
  mutedText: { color: THEME.muted, fontSize: 14, lineHeight: 20 },
  mutedSmall: { color: THEME.muted, fontSize: 12 },
  ivoryText: { color: THEME.ivory, fontSize: 14, fontWeight: '500' },
  textGold: { color: THEME.goldBright, fontWeight: '700' },

  qrScanFrame: {
    marginVertical: 16,
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    backgroundColor: THEME.surface,
    alignItems: 'center',
    gap: 10,
  },
  qrFrame: { padding: 10, backgroundColor: '#FAF4E8', borderRadius: 12 },
  quickTestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  smallChipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceElevated,
  },
  smallChipText: { color: THEME.goldBright, fontSize: 12, fontWeight: '600' },

  input: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: THEME.ivory,
    fontSize: 14,
  },
  primaryGoldBtn: {
    backgroundColor: THEME.gold,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  primaryGoldBtnText: { color: '#080808', fontSize: 14, fontWeight: '700' },
  outlineGoldBtn: {
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  outlineGoldBtnText: { color: THEME.goldBright, fontSize: 14, fontWeight: '600' },
  dangerBtn: {
    backgroundColor: THEME.danger,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    marginTop: 12,
  },

  roomCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardSelected: { borderColor: THEME.goldBright, backgroundColor: THEME.surfaceElevated },
  cardDisabled: { opacity: 0.55 },
  cardTitle: { color: THEME.ivory, fontSize: 15, fontWeight: '700' },

  catTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surface,
    marginRight: 8,
  },
  catTabActive: { backgroundColor: THEME.gold, borderColor: THEME.goldBright },
  catTabText: { color: THEME.ivory, fontSize: 13, fontWeight: '600' },
  catTabTextActive: { color: '#080808', fontSize: 13, fontWeight: '700' },

  foodPriceLarge: { color: THEME.goldBright, fontSize: 19, fontWeight: '700' },
  detailHeroImage: { width: '100%', height: 210, borderRadius: 16, marginBottom: 14 },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.surfaceElevated,
  },
  qtyBtnText: { color: THEME.goldBright, fontSize: 17, fontWeight: '700' },
  qtyVal: { color: THEME.ivory, fontSize: 15, fontWeight: '700', minWidth: 20, textAlign: 'center' },

  cartRow: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryBox: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
  },
  divider: { height: 1, backgroundColor: THEME.border, marginVertical: 10 },
  emptyBox: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    marginTop: 12,
  },
  errorBox: {
    backgroundColor: 'rgba(217, 75, 75, 0.16)',
    borderWidth: 1,
    borderColor: THEME.danger,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  errorText: { color: '#FFB4B4', fontSize: 13 },
  successBox: {
    backgroundColor: 'rgba(46, 159, 104, 0.18)',
    borderWidth: 1,
    borderColor: THEME.success,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successCheck: { color: '#080808', fontSize: 32, fontWeight: '700' },
  orderNumberHero: { color: THEME.ivory, fontSize: 28, fontWeight: '700', marginVertical: 6 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6 },
  timelineDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: THEME.muted,
  },

  authShell: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  authCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: THEME.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    padding: 24,
    alignItems: 'center',
  },
  desktopShell: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 230,
    backgroundColor: THEME.surface,
    borderRightWidth: 1,
    borderRightColor: THEME.border,
    padding: 14,
  },
  tabletNavBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    padding: 10,
    gap: 6,
  },
  sidebarHeader: { color: THEME.goldBright, fontSize: 13, fontWeight: '700', marginBottom: 12, letterSpacing: 1 },
  sidebarItem: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, marginBottom: 4 },
  sidebarItemActive: { backgroundColor: THEME.surfaceElevated, borderWidth: 1, borderColor: THEME.borderStrong },
  sidebarText: { color: THEME.muted, fontSize: 13, fontWeight: '600' },
  sidebarTextActive: { color: THEME.goldBright, fontSize: 13, fontWeight: '700' },
  desktopMain: { flex: 1, backgroundColor: THEME.bgDeep },

  kpiRow: { flexDirection: 'row', gap: 12, marginVertical: 12 },
  kpiCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 14,
  },
  kpiVal: { color: THEME.ivory, fontSize: 24, fontWeight: '700', marginTop: 4 },
  orderRowCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  actionBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  qrGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 },
  qrPrintCard: {
    width: 220,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  barChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 150,
    paddingTop: 16,
  },
  barCol: { alignItems: 'center', gap: 6 },
  barFill: { width: 26, backgroundColor: THEME.gold, borderRadius: 6 },
});

// ============================================================================
// PORTAL THEMES — Kitchen (ember & gold) and Manager (midnight & orange)
// ============================================================================
const kitchenOverrides = StyleSheet.create({
  loginShell: { flex: 1, flexDirection: 'row', backgroundColor: '#0B0806' },
  loginHero: { flex: 1, minHeight: 520, overflow: 'hidden', justifyContent: 'flex-end' },
  loginHeroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,6,4,0.35)' },
  loginHeroCaption: { padding: 32, gap: 10 },
  loginHeroTitle: { color: '#FFF8EC', fontSize: 38, fontWeight: '600', fontFamily: SERIF_FONT },
  loginPane: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#0B0806' },
  loginCard: {
    width: '100%', maxWidth: 500, backgroundColor: '#15100C', borderRadius: 26, borderWidth: 1,
    borderColor: 'rgba(230,194,84,0.22)', paddingHorizontal: 34, paddingVertical: 36,
    shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 30, shadowOffset: { width: 0, height: 14 },
  },
  loginBrand: { color: '#E9B15A', fontSize: 13, letterSpacing: 3, fontWeight: '600', marginTop: 14 },
  loginTitle: { color: '#FFF6E6', fontSize: 38, fontWeight: '600', fontFamily: SERIF_FONT, marginTop: 4 },
  loginSub: { color: '#B9AE9C', fontSize: 13, marginTop: 6, marginBottom: 18 },
  loginLabel: { color: '#D8CCB8', fontSize: 13, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  loginInput: {
    backgroundColor: '#050403', borderWidth: 1, borderColor: 'rgba(230,194,84,0.18)', borderRadius: 14,
    paddingHorizontal: 18, paddingVertical: 15, color: '#F5EDE0', fontSize: 15,
  },
  loginInputFocus: { borderColor: '#E6C254', shadowColor: '#E6C254', shadowOpacity: 0.35, shadowRadius: 10 },
  loginBtn: {
    marginTop: 22, backgroundColor: '#E2B562', borderRadius: 14, paddingVertical: 16, alignItems: 'center',
    shadowColor: '#E6C254', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 },
  },
  loginBtnText: { color: '#1A1208', fontSize: 15, fontWeight: '700' },
  loginDemoBtn: { marginTop: 10, borderWidth: 1, borderColor: 'rgba(230,194,84,0.35)', borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  loginDemoText: { color: '#E9C37A', fontSize: 13, fontWeight: '600' },
  loginFoot: { color: '#A89C88', fontSize: 11.5, textAlign: 'center', marginTop: 18, lineHeight: 18 },

  desktopShell: { flex: 1, flexDirection: 'row', backgroundColor: '#0E0A07' },
  sidebar: { width: 240, backgroundColor: '#140E09', borderRightWidth: 1, borderRightColor: 'rgba(255,138,61,0.22)', padding: 16 },
  tabletNavBar: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#140E09', borderBottomWidth: 1, borderBottomColor: 'rgba(255,138,61,0.22)', padding: 10, gap: 6 },
  sidebarHeader: { color: '#FF8A3D', fontSize: 13, fontWeight: '800', marginBottom: 14, letterSpacing: 2 },
  sidebarItem: { paddingVertical: 11, paddingHorizontal: 14, borderRadius: 12, marginBottom: 4 },
  sidebarItemActive: { backgroundColor: 'rgba(255,138,61,0.14)', borderWidth: 1, borderColor: 'rgba(255,138,61,0.55)' },
  sidebarText: { color: '#B8A890', fontSize: 13, fontWeight: '600' },
  sidebarTextActive: { color: '#FFB067', fontSize: 13, fontWeight: '800' },
  desktopMain: { flex: 1, backgroundColor: '#0E0A07' },
  goldHeading: { color: '#FFD39A', fontSize: 24, fontWeight: '700', marginBottom: 8, fontFamily: SERIF_FONT },
  sectionLabel: { color: '#FF8A3D', fontSize: 13, fontWeight: '800', marginVertical: 10, letterSpacing: 1 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 12 },
  kpiCard: {
    flex: 1, minWidth: 150, backgroundColor: '#1B130C', borderWidth: 1, borderColor: 'rgba(255,138,61,0.28)',
    borderRadius: 18, padding: 16, shadowColor: '#FF6B1A', shadowOpacity: 0.12, shadowRadius: 14,
  },
  kpiVal: { color: '#FFF3E2', fontSize: 30, fontWeight: '800', marginTop: 4 },
  orderRowCard: {
    backgroundColor: '#18110B', borderWidth: 1, borderColor: 'rgba(230,194,84,0.2)', borderRadius: 16,
    padding: 14, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14,
  },
  summaryBox: { backgroundColor: '#18110B', borderWidth: 1, borderColor: 'rgba(230,194,84,0.22)', borderRadius: 18, padding: 16, marginTop: 12 },
  emptyBox: { backgroundColor: '#18110B', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,138,61,0.35)', borderRadius: 18, padding: 26, alignItems: 'center', marginTop: 12 },
  primaryGoldBtn: { backgroundColor: '#FF7A1A', borderRadius: 12, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center', marginTop: 10 },
  primaryGoldBtnText: { color: '#1A0E04', fontWeight: '800', fontSize: 14 },
  outlineGoldBtn: { borderWidth: 1, borderColor: 'rgba(255,138,61,0.6)', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', marginTop: 10 },
  outlineGoldBtnText: { color: '#FFB067', fontWeight: '700', fontSize: 14 },
  catTabActive: { backgroundColor: '#FF7A1A', borderColor: '#FF7A1A' },
  catTabTextActive: { color: '#1A0E04', fontWeight: '800' },
  hoverFx: { borderColor: '#FF8A3D', transform: [{ translateY: -2 }], shadowColor: '#FF6B1A', shadowOpacity: 0.3, shadowRadius: 16 },
  pressFx: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  thumbStack: { flexDirection: 'row', alignItems: 'center' },
  orderThumb: { width: 54, height: 54, borderRadius: 14, borderWidth: 2, borderColor: '#18110B', backgroundColor: '#2A1E14' },
  thumbMore: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FF7A1A' },
  thumbMoreText: { color: '#1A0E04', fontWeight: '800', fontSize: 13 },
  detailThumb: { width: 60, height: 60, borderRadius: 14, marginRight: 12, backgroundColor: '#2A1E14' },
});
const ks = { ...styles, ...kitchenOverrides };

const managerOverrides = StyleSheet.create({
  loginShell: { flex: 1, flexDirection: 'row', backgroundColor: '#0B0F17' },
  loginHero: { flex: 1, minHeight: 520, overflow: 'hidden', justifyContent: 'flex-end' },
  loginHeroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(5,8,14,0.4)' },
  loginHeroCaption: { padding: 36, gap: 8 },
  loginHeroTitle: { color: '#FFFFFF', fontSize: 40, fontWeight: '700', fontFamily: SERIF_FONT },
  loginHeroSub: { color: '#C7CDD8', fontSize: 15 },
  loginPane: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#0B0F17' },
  loginCard: {
    width: '100%', maxWidth: 390, backgroundColor: '#141A24', borderRadius: 22, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)', padding: 32,
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 30, shadowOffset: { width: 0, height: 14 },
  },
  loginBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 22 },
  loginCrown: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FF8A2B', alignItems: 'center', justifyContent: 'center' },
  loginBrand: { color: '#FF8A2B', fontSize: 17, fontWeight: '800', fontFamily: SERIF_FONT },
  loginBrandSub: { color: '#8E97A6', fontSize: 10, letterSpacing: 2.5, marginTop: 2 },
  loginTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', fontFamily: SERIF_FONT },
  loginSub: { color: '#9AA3B2', fontSize: 13, marginTop: 4, marginBottom: 10 },
  loginLabel: { color: '#E5E7EB', fontSize: 13, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  loginInput: {
    backgroundColor: '#0F141D', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 11, color: '#F3F4F6', fontSize: 14,
  },
  loginInputFocus: { borderColor: '#FF7A1A', shadowColor: '#FF7A1A', shadowOpacity: 0.3, shadowRadius: 8 },
  eyeBtn: { position: 'absolute', right: 10, padding: 6 },
  loginBtn: { marginTop: 22, backgroundColor: '#FF7A1A', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  loginBtnText: { color: '#1B0F05', fontSize: 14, fontWeight: '700' },
  loginDemoBtn: { marginTop: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,122,26,0.45)', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
  loginDemoText: { color: '#FF9A4A', fontSize: 12.5, textAlign: 'center' },

  desktopShell: { flex: 1, flexDirection: 'row', backgroundColor: '#0B0F17' },
  sidebar: { width: 240, backgroundColor: '#111723', borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.07)', padding: 16 },
  tabletNavBar: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#111723', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)', padding: 10, gap: 6 },
  sidebarHeader: { color: '#FF8A2B', fontSize: 13, fontWeight: '800', marginBottom: 14, letterSpacing: 2 },
  sidebarItem: { paddingVertical: 11, paddingHorizontal: 14, borderRadius: 10, marginBottom: 4 },
  sidebarItemActive: { backgroundColor: 'rgba(255,122,26,0.14)', borderLeftWidth: 3, borderLeftColor: '#FF7A1A' },
  sidebarText: { color: '#9AA3B2', fontSize: 13, fontWeight: '600' },
  sidebarTextActive: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  desktopMain: { flex: 1, backgroundColor: '#0B0F17' },
  goldHeading: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', marginBottom: 8, fontFamily: SERIF_FONT },
  sectionLabel: { color: '#FF8A2B', fontSize: 13, fontWeight: '800', marginVertical: 10, letterSpacing: 1 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 12 },
  kpiCard: {
    flex: 1, minWidth: 160, backgroundColor: '#141A24', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    borderTopWidth: 3, borderTopColor: '#FF7A1A', borderRadius: 16, padding: 16,
  },
  kpiVal: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 4 },
  orderRowCard: {
    backgroundColor: '#141A24', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 14,
    padding: 14, marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10,
  },
  summaryBox: { backgroundColor: '#141A24', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 16, marginTop: 12 },
  emptyBox: { backgroundColor: '#141A24', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,122,26,0.35)', borderRadius: 16, padding: 24, alignItems: 'center', marginTop: 12 },
  input: { backgroundColor: '#0F141D', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11, color: '#F3F4F6', fontSize: 14 },
  primaryGoldBtn: { backgroundColor: '#FF7A1A', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', marginTop: 10 },
  primaryGoldBtnText: { color: '#1B0F05', fontWeight: '800', fontSize: 14 },
  outlineGoldBtn: { borderWidth: 1, borderColor: 'rgba(255,122,26,0.55)', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 18, alignItems: 'center', marginTop: 10 },
  outlineGoldBtnText: { color: '#FF9A4A', fontWeight: '700', fontSize: 14 },
  catTabActive: { backgroundColor: '#FF7A1A', borderColor: '#FF7A1A' },
  catTabTextActive: { color: '#1B0F05', fontWeight: '800' },
  qrPrintCard: { width: 220, backgroundColor: '#141A24', borderWidth: 1, borderColor: 'rgba(255,122,26,0.4)', borderRadius: 16, padding: 16, alignItems: 'center', gap: 8 },
  barFill: { width: 26, backgroundColor: '#FF7A1A', borderRadius: 6 },
  hoverFx: { borderColor: '#FF7A1A', transform: [{ translateY: -2 }], shadowColor: '#FF7A1A', shadowOpacity: 0.25, shadowRadius: 14 },
  pressFx: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});
const ms = { ...styles, ...managerOverrides };
