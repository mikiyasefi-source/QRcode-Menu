# Meskerem Hotel — QR Code Menu & Room Food Ordering System

Production-ready **Expo React Native + Expo Web + Supabase** application implementing all 27 screens from the Meskerem Hotel SRS v1.0 and black-and-gold luxury UI storyboard inside a single root `index.tsx`.

## Architecture Overview

- **Single-File UI Architecture (`index.tsx`)**:
  - **Customer Flow (10 phone-first screens)**: Splash/Welcome, QR Scanner/Deep-link parser, Manual Room Selector, Menu Home, Categories, Food Details, Shopping Cart, Checkout (Pay-at-Room / Cash), Order Success (`MH-000123`), Live Order Tracking (`Pending → Accepted → Preparing → Ready → Delivered | Cancelled`).
  - **Kitchen Staff Portal (5 desktop-first responsive screens)**: Staff Login, Kitchen Dashboard, Order Details (immutable snapshots & state-machine transitions), Order History, My Profile.
  - **Hotel Manager / Admin Portal (12 desktop-first responsive screens)**: Manager Login, Manager Dashboard, Menu Management, Add/Edit Food Item, Category Management, Room Management, QR Code Management, Order Management, Staff Management, Reports & Analytics, Notifications, Settings & Audit Log.
- **Backend (`supabase/schema.sql`)**:
  - 9 UUID-keyed tables (`profiles`, `rooms`, `menu_categories`, `menu_items`, `orders`, `order_items`, `notifications`, `audit_logs`, `app_settings`).
  - Strict Row Level Security (RLS), `SECURITY DEFINER` transactional RPCs (`create_room_order`, `transition_order_status`, `get_public_order_tracking`, `validate_room_qr`, `get_manager_analytics`), idempotency protection, immutable price snapshots, and Supabase Realtime publication.
- **Server-Side Staff Provisioning (`supabase/functions/create-staff/index.ts`)**:
  - Deno Edge Function holding `SUPABASE_SERVICE_ROLE_KEY` exclusively server-side and validating the caller's active `manager` JWT before provisioning Auth users.

---

## 1. Local Installation & Running

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your Supabase project's public values:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

> **Note:** When `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are omitted, the app enters an explicit **Demo Mode** banner so you can preview all 27 screens locally without a live Supabase project. Never ship Demo Mode as production—always set your Supabase env vars before deploying.

Run the app:

```bash
# Primary deliverable: Expo Web
npm run web

# TypeScript strict check
npm run typecheck

# Mobile development (Expo Go / Emulator)
npm run android
npm run ios
```

---

## 2. Supabase Database & Auth Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in the Supabase Dashboard.
3. Paste the entire contents of `supabase/schema.sql` and run it.
4. *(Optional)* Create a public Storage bucket named `menu-images` in **Storage** if you want managers to upload dish photography directly, or enter image URLs in Add/Edit Food Item.

### Bootstrap the First Hotel Manager Account

1. In Supabase Dashboard → **Authentication → Users → Add User**, create your manager user (e.g. `manager@meskeremhotel.com`) with a strong password and check **Auto Confirm User**.
2. Run this SQL in **SQL Editor** to promote that user to active `manager`:

```sql
UPDATE public.profiles
SET role = 'manager', active = true, full_name = 'Meskerem Hotel Manager'
WHERE email = 'manager@meskeremhotel.com';
```

3. Once logged in as Manager in the app, you can create Kitchen and Manager staff accounts via **Staff Management** (after deploying the Edge Function below).

---

## 3. Deploy the `create-staff` Edge Function

Never put `SUPABASE_SERVICE_ROLE_KEY` in `.env` or client code. Deploy it as a Supabase Edge Function secret:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
supabase functions deploy create-staff
```

---

## 4. Room QR Code & Deep-Link Format

Each room has a unique non-sensitive `qr_token` (e.g. `MH-QR-101-A9F2`).
On web, QR links open:

```text
https://your-domain.com/?room_qr=MH-QR-101-A9F2
```

On native mobile, the Expo scheme opens:

```text
meskeremhotel://room?qr=MH-QR-101-A9F2
```

Managers can view, copy, and print room tent cards from **Rooms & QR → QR Code Management**.

---

## 5. Deploy Expo Web to Production

Build the static web bundle:

```bash
npx expo export --platform web
```

This generates `dist/`. Deploy `dist/` to your preferred host:

- **Netlify**: Drag-and-drop `dist/` or `netlify deploy --prod --dir=dist` (set `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_ANON_KEY` in environment variables).
- **Vercel**: `vercel --prod` with build command `npx expo export --platform web` and output directory `dist`.
- **Cloudflare Pages**: Build command `npx expo export --platform web`, build output directory `dist`.
