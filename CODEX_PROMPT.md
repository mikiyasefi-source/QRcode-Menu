# MASTER CODEX PROMPT — MESKEREM HOTEL QR MENU & ROOM DINING

You are a senior full-stack engineer specializing in Expo React Native, Expo Web, TypeScript, Supabase PostgreSQL, Supabase Auth, Row Level Security, Realtime and responsive web dashboards.

## Objective

Build and finish a production-ready **web application** for Meskerem Hotel QR Code Menu & Room Food Ordering System. Use Expo React Native + Expo Web + Supabase. The application must run in a desktop/mobile web browser and must also remain compatible with Expo Go / Android emulator for local development, but the primary deliverable is a WEB APP, not a native-only Android app.

## Mandatory architecture and file constraint

- Use Expo + React Native + Expo Web + TypeScript.
- All app screens and role navigation must be implemented in ONE root `index.tsx` file. Do not split screens into separate TSX components/files. Small helper functions/types/constants may live in the same file.
- Keep database SQL in `supabase/schema.sql` and provide one complete, executable SQL setup script that creates all tables, enums, indexes, triggers, RLS policies, RPC functions, seed data and Realtime publication configuration.
- Do not place Supabase service-role credentials in the Expo client.
- Use `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` only in the client.
- Provide `.env.example`, `README.md`, `package.json`, `app.json`, `tsconfig.json`, and this Codex prompt.
