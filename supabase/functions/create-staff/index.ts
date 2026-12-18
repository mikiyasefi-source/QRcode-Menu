// Supabase Edge Function: create-staff + Chapa Payment Gateway (initialize / callback / verify)
// Deploy with: supabase functions deploy create-staff --no-verify-jwt
// Guest payments and Chapa callbacks require gateway JWT verification OFF.
// Staff creation remains protected by the explicit manager JWT checks below.
// Redeploy this file; SQL alone cannot update an Edge Function or its CORS.
// Required Secrets (configured on server ONLY via `supabase secrets set`, NEVER in frontend code):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   CHAPA_SECRET_KEY
//   Optional: CHAPA_ENCRYPTION_KEY, CHAPA_WEBHOOK_SECRET, CHAPA_CALLBACK_URL, CHAPA_RETURN_URL, CHAPA_API_BASE_URL

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, chapa-signature, x-chapa-signature",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const CHAPA_DEFAULT_API_BASE = "https://api.chapa.co/v1";

type ChapaUnifiedState = "PENDING" | "SUCCESSFUL" | "FAILED" | "CANCELLED" | "EXPIRED";

interface CreateStaffPayload {
  email: string;
  password: string;
  full_name: string;
  role: "kitchen" | "manager";
  active?: boolean;
}

interface ChapaCartItemInput {
  menu_item_id: string;
  quantity: number;
  note?: string;
}

interface ChapaInitializePayload {
  action?: "chapa-initialize";
  room_id: string;
  qr_token?: string;
  guest_session_id?: string;
  idempotency_key?: string;
  customer_note?: string;
  guest_name?: string;
  guest_email?: string;
  guest_phone?: string;
  return_base_url?: string;
  items: ChapaCartItemInput[];
}

interface ChapaVerifyPayload {
  action?: "chapa-verify";
  tx_ref: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeChapaText(input: string, maxLen: number): string {
  return input
    .replace(/[^a-zA-Z0-9\s._-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function splitGuestName(fullName: string, roomNumber: string): { firstName: string; lastName: string } {
  const cleaned = sanitizeChapaText(fullName, 60);
  if (!cleaned) {
    return { firstName: "Room", lastName: sanitizeChapaText(roomNumber || "Guest", 30) || "Guest" };
  }
  const parts = cleaned.split(" ").filter(Boolean);
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: `Room ${sanitizeChapaText(roomNumber, 20) || "Guest"}` };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" ").slice(0, 40),
  };
}

function normalizeGuestEmail(rawEmail: unknown, roomNumber: string): string {
  const candidate = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (candidate && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
    return candidate;
  }
  const safeRoom = (roomNumber || "guest").replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "guest";
  return `room${safeRoom}.guest@meskeremhotel.com`;
}

function normalizeEthiopianPhone(rawPhone: unknown): string | undefined {
  if (typeof rawPhone !== "string") return undefined;
  const digits = rawPhone.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  if (/^0[79]\d{8}$/.test(digits)) return digits;
  if (/^251[79]\d{8}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^[79]\d{8}$/.test(digits)) return `0${digits}`;
  return undefined;
}

function buildSafeReturnUrl(
  baseInput: unknown,
  txRef: string,
  qrToken: string,
  envReturnUrl?: string
): string {
  const rawBase =
    (typeof baseInput === "string" && baseInput.trim()) ||
    (envReturnUrl && envReturnUrl.trim()) ||
    "";

  if (!rawBase) return "";

  try {
    const parsed = new URL(rawBase);
    const allowedSchemes = ["https:", "http:", "meskeremhotel:", "exp:", "exps:"];
    if (!allowedSchemes.includes(parsed.protocol.toLowerCase())) {
      return "";
    }
    parsed.searchParams.set("chapa_return", "1");
    parsed.searchParams.set("tx_ref", txRef);
    if (qrToken) {
      parsed.searchParams.set("room_qr", qrToken);
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

function isAllowedChapaCheckoutUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const u = new URL(rawUrl.trim());
    return (
      u.protocol === "https:" &&
      (u.hostname === "checkout.chapa.co" || u.hostname.endsWith(".chapa.co"))
    );
  } catch {
    return false;
  }
}

async function computeHmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || normA.length !== normB.length) return false;
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

function mapChapaVerifyStatus(rawStatus: unknown, outerMessage?: string): ChapaUnifiedState {
  const s = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
  if (s === "success" || s === "successful" || s === "completed" || s === "paid") {
    return "SUCCESSFUL";
  }
  if (s === "pending" || s === "created" || s === "processing" || s === "initiated") {
    return "PENDING";
  }
  if (s === "cancelled" || s === "canceled" || s.includes("cancel")) {
    return "CANCELLED";
  }
  if (s === "expired" || s.includes("expir")) {
    return "EXPIRED";
  }
  if (outerMessage && /not paid|pending|unpaid|not found|not completed|processing|try again|timed out|timeout/i.test(outerMessage)) {
    return "PENDING";
  }
  if (s === "failed" || s.includes("fail")) {
    if (outerMessage && /cancel/i.test(outerMessage)) return "CANCELLED";
    if (outerMessage && /expir/i.test(outerMessage)) return "EXPIRED";
    return "FAILED";
  }
  return "PENDING";
}

function generateServerTxRef(roomNumber: string): string {
  const cleanRoom = (roomNumber || "RM").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "RM";
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
  return `MH-${cleanRoom}-${Date.now()}-${rand}`;
}

function getChapaSecretKey(): string | null {
  const key = Deno.env.get("CHAPA_SECRET_KEY")?.trim();
  return key && key.length > 10 ? key : null;
}

function getChapaApiBase(): string {
  const configured = Deno.env.get("CHAPA_API_BASE_URL")?.trim();
  if (configured && configured.startsWith("https://")) {
    return configured.replace(/\/+$/, "");
  }
  return CHAPA_DEFAULT_API_BASE;
}

// ============================================================================
// CHAPA VERIFY HELPER (SHARED BY BOTH chapa-verify AND chapa-callback)
// ============================================================================
async function verifyChapaTransactionFromServer(
  adminClient: SupabaseClient,
  txRef: string,
  chapaSecretKey: string,
  rawCallbackPayload: Record<string, unknown> | null = null
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const cleanTxRef = txRef.trim();
  if (!cleanTxRef) {
    return { statusCode: 400, body: { error: "tx_ref is required for payment verification." } };
  }

  // 1. Load our internal payment reservation record (never trust client amounts)
  const { data: paymentRow, error: payLookupErr } = await adminClient
    .from("payments")
    .select("id, order_id, room_id, tx_ref, amount, currency, status, chapa_reference")
    .eq("tx_ref", cleanTxRef)
    .maybeSingle();

  if (payLookupErr) {
    console.error("[chapa-verify] payment lookup failed:", {
      code: payLookupErr.code,
      message: payLookupErr.message,
    });

    return {
      statusCode: 500,
      body: {
        error: "Database error while looking up payment.",
        code: payLookupErr.code,
        tx_ref: cleanTxRef,
      },
    };
  }

  if (!paymentRow) {
    console.error("[chapa-verify] payment record not found:", cleanTxRef);

    return {
      statusCode: 404,
      body: {
        error: "No payment record found.",
        tx_ref: cleanTxRef,
      },
    };
  }

  // Load linked order & room context so frontend can always restore the exact room & guest session after redirect
  const { data: linkedOrderMeta } = await adminClient
    .from("orders")
    .select("id, order_number, tracking_token, room_id, guest_session_id, payment_status, status, subtotal, total, customer_note, created_at, accepted_at, preparing_at, ready_at, delivered_at, cancelled_at, cancellation_reason, tx_ref, chapa_reference, paid_at, rooms(room_number, qr_token, session_epoch), order_items(id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_total, note)")
    .eq("id", paymentRow.order_id)
    .maybeSingle();

  const linkedRoom = (linkedOrderMeta as Record<string, unknown> | null)?.rooms as
    | { room_number?: string; qr_token?: string; session_epoch?: number }
    | null
    | undefined;

  const sessionMeta = {
    order_id: paymentRow.order_id,
    order_number: linkedOrderMeta?.order_number ?? undefined,
    tracking_token: linkedOrderMeta?.tracking_token ?? undefined,
    room_id: linkedOrderMeta?.room_id ?? paymentRow.room_id,
    room_number: linkedRoom?.room_number ?? undefined,
    qr_token: linkedRoom?.qr_token ?? undefined,
    session_epoch: linkedRoom?.session_epoch ?? undefined,
    guest_session_id: linkedOrderMeta?.guest_session_id ?? undefined,
  };

  const buildFallbackOrderObject = (statusOverride: string) =>
    linkedOrderMeta
      ? {
          id: linkedOrderMeta.id,
          order_number: linkedOrderMeta.order_number,
          room_id: linkedOrderMeta.room_id,
          room_number: linkedRoom?.room_number ?? "-",
          guest_session_id: linkedOrderMeta.guest_session_id ?? null,
          customer_note: linkedOrderMeta.customer_note ?? "",
          status: linkedOrderMeta.status ?? "Pending",
          subtotal: Number(linkedOrderMeta.subtotal ?? paymentRow.amount),
          total: Number(linkedOrderMeta.total ?? paymentRow.amount),
          tracking_token: linkedOrderMeta.tracking_token,
          payment_method: "chapa",
          payment_status: statusOverride,
          tx_ref: linkedOrderMeta.tx_ref ?? cleanTxRef,
          chapa_reference: linkedOrderMeta.chapa_reference ?? paymentRow.chapa_reference ?? cleanTxRef,
          paid_at: linkedOrderMeta.paid_at,
          created_at: linkedOrderMeta.created_at,
          accepted_at: linkedOrderMeta.accepted_at,
          preparing_at: linkedOrderMeta.preparing_at,
          ready_at: linkedOrderMeta.ready_at,
          delivered_at: linkedOrderMeta.delivered_at,
          cancelled_at: linkedOrderMeta.cancelled_at,
          cancellation_reason: linkedOrderMeta.cancellation_reason,
          items: Array.isArray(linkedOrderMeta.order_items) ? linkedOrderMeta.order_items : [],
        }
      : null;

  // Fast idempotent return if already confirmed PAID/SUCCESSFUL
  if (paymentRow.status === "SUCCESSFUL" || linkedOrderMeta?.payment_status === "PAID") {
    const { data: existingConfirm, error: confirmLookupErr } = await adminClient.rpc(
      "confirm_chapa_payment",
      {
        p_tx_ref: cleanTxRef,
        p_chapa_reference: paymentRow.chapa_reference ?? "",
        p_verified_amount: Number(paymentRow.amount),
        p_verified_currency: paymentRow.currency,
        p_raw_verify: null,
        p_raw_callback: rawCallbackPayload,
      }
    );
    if (!confirmLookupErr && existingConfirm) {
      return {
        statusCode: 200,
        body: {
          ok: true,
          tx_ref: cleanTxRef,
          payment_state: "SUCCESSFUL",
          already_confirmed: true,
          ...sessionMeta,
          order: existingConfirm.order ?? buildFallbackOrderObject("PAID"),
        },
      };
    }
    const fallbackOrder = buildFallbackOrderObject("PAID");
    if (fallbackOrder) {
      return {
        statusCode: 200,
        body: {
          ok: true,
          tx_ref: cleanTxRef,
          payment_state: "SUCCESSFUL",
          already_confirmed: true,
          ...sessionMeta,
          order: fallbackOrder,
        },
      };
    }
  }

  // 2. Always query Chapa's official verification endpoint directly from server
  const chapaApiBase = getChapaApiBase();
  let verifyResp: Response;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      verifyResp = await fetch(
        `${chapaApiBase}/transaction/verify/${encodeURIComponent(cleanTxRef)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${chapaSecretKey}`,
            "Content-Type": "application/json",
          },
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeoutId);
    }
  } catch {
    return {
      statusCode: 200,
      body: {
        ok: false,
        retryable: true,
        tx_ref: cleanTxRef,
        payment_state: "PENDING",
        ...sessionMeta,
        message: "Payment verification timed out while contacting Chapa. Retrying...",
      },
    };
  }

  const verifyJson = (await verifyResp.json().catch(() => ({}))) as Record<string, unknown>;
  const verifyData =
    verifyJson && typeof verifyJson.data === "object" && verifyJson.data !== null
      ? (verifyJson.data as Record<string, unknown>)
      : null;

  const outerMessage = typeof verifyJson?.message === "string" ? verifyJson.message : "";
  const outerStatus = typeof verifyJson?.status === "string" ? verifyJson.status.toLowerCase() : "";
  const innerStatus = verifyData ? verifyData.status : undefined;

  const isTransientHttpError =
    !verifyResp.ok &&
    (verifyResp.status === 404 ||
      verifyResp.status === 408 ||
      verifyResp.status === 425 ||
      verifyResp.status === 429 ||
      verifyResp.status >= 500 ||
      (!verifyData && /not found|not paid|pending|processing|wait/i.test(outerMessage)));

  let unifiedState: ChapaUnifiedState;
  if (isTransientHttpError) {
    unifiedState = "PENDING";
  } else if (verifyResp.ok && outerStatus === "success" && verifyData) {
    unifiedState = mapChapaVerifyStatus(innerStatus, outerMessage);
  } else {
    unifiedState = mapChapaVerifyStatus(innerStatus ?? outerStatus, outerMessage);
  }

  // 3. Validate reference, currency & amount strictly on server before confirming
  if (unifiedState === "SUCCESSFUL" && verifyData) {
    const returnedTxRef = String(verifyData.tx_ref ?? cleanTxRef).trim();
    const returnedCurrency = String(verifyData.currency ?? "").trim().toUpperCase();
    const returnedAmount = Number(verifyData.amount ?? 0);
    const expectedAmount = Number(paymentRow.amount);
    const chapaRef = String(verifyData.reference ?? verifyData.ref_id ?? "").trim();

    if (returnedTxRef.toUpperCase() !== cleanTxRef.toUpperCase()) {
      await adminClient.rpc("mark_chapa_payment_state", {
        p_tx_ref: cleanTxRef,
        p_state: "FAILED",
        p_raw_payload: { security_mismatch: "tx_ref", verifyJson },
      });
      return {
        statusCode: 400,
        body: {
          ok: false,
          tx_ref: cleanTxRef,
          payment_state: "FAILED",
          ...sessionMeta,
          error: "Transaction reference mismatch during server verification.",
        },
      };
    }

    if (returnedCurrency !== String(paymentRow.currency).toUpperCase()) {
      await adminClient.rpc("mark_chapa_payment_state", {
        p_tx_ref: cleanTxRef,
        p_state: "FAILED",
        p_raw_payload: { security_mismatch: "currency", verifyJson },
      });
      return {
        statusCode: 400,
        body: {
          ok: false,
          tx_ref: cleanTxRef,
          payment_state: "FAILED",
          ...sessionMeta,
          error: `Currency mismatch: expected ${paymentRow.currency}, got ${returnedCurrency}.`,
        },
      };
    }

    if (
      !Number.isFinite(returnedAmount) ||
      Math.round(returnedAmount * 100) !== Math.round(expectedAmount * 100)
    ) {
      await adminClient.rpc("mark_chapa_payment_state", {
        p_tx_ref: cleanTxRef,
        p_state: "FAILED",
        p_raw_payload: { security_mismatch: "amount", verifyJson },
      });

      return {
        statusCode: 400,
        body: {
          ok: false,
          tx_ref: cleanTxRef,
          payment_state: "FAILED",
          ...sessionMeta,
          error: `Amount verification failed: paid ${returnedAmount} ETB, required ${expectedAmount} ETB.`,
        },
      };
    }

    const { data: confirmed, error: confirmErr } = await adminClient.rpc("confirm_chapa_payment", {
      p_tx_ref: cleanTxRef,
      p_chapa_reference: chapaRef,
      p_verified_amount: returnedAmount,
      p_verified_currency: returnedCurrency,
      p_raw_verify: verifyJson,
      p_raw_callback: rawCallbackPayload,
    });

    if (confirmErr || !confirmed) {
      return {
        statusCode: 500,
        body: {
          error: confirmErr?.message ?? "Failed to confirm order after payment verification.",
          tx_ref: cleanTxRef,
          ...sessionMeta,
        },
      };
    }

    return {
      statusCode: 200,
      body: {
        ok: true,
        tx_ref: cleanTxRef,
        chapa_reference: chapaRef,
        payment_state: "SUCCESSFUL",
        already_confirmed: Boolean(confirmed.already_confirmed),
        ...sessionMeta,
        order: confirmed.order ?? buildFallbackOrderObject("PAID"),
      },
    };
  }

  // Non-successful state (PENDING / FAILED / CANCELLED / EXPIRED)
  const { data: markedState } = await adminClient.rpc("mark_chapa_payment_state", {
    p_tx_ref: cleanTxRef,
    p_state: unifiedState,
    p_raw_payload: verifyJson,
  });

  return {
    statusCode: 200,
    body: {
      ok: false,
      retryable: unifiedState === "PENDING",
      tx_ref: cleanTxRef,
      payment_state: markedState?.payment_state ?? unifiedState,
      ...sessionMeta,
      message:
        outerMessage ||
        (unifiedState === "PENDING"
          ? "Payment is still pending confirmation from Chapa."
          : `Payment status: ${unifiedState}.`),
    },
  };
}

// ============================================================================
// CHAPA ACTION A: INITIALIZE PAYMENT
// ============================================================================
// Resolve stale/demo room IDs only through the exact, current room QR token.
// Never guess a room from its displayed number or bypass QR validation.
async function resolveChapaCheckoutRoom(
  adminClient: SupabaseClient,
  roomId: string,
  qrToken: string
): Promise<{ room: { id: string; room_number: string; status: string; qr_token: string; session_epoch?: number } | null; error: string | null }> {
  const columns = "id, room_number, status, qr_token, session_epoch";
  const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  const lookupCodes: string[] = [];
  const recordLookupError = (stage: string, error: unknown) => {
    const rawCode = error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "REQUEST_FAILED")
      : "REQUEST_FAILED";
    const code = /^[A-Z0-9_]{1,40}$/i.test(rawCode) ? rawCode : "REQUEST_FAILED";
    lookupCodes.push(code);
    // Never log QR tokens, guest details, keys, or error details containing row data.
    console.error(`[chapa-room-validation] ${stage} failed (${code})`);
  };

  if (isUuid(roomId)) {
    const { data, error } = await adminClient.from("rooms").select(columns).eq("id", roomId).maybeSingle();
    if (error) {
      recordLookupError("room-id lookup", error);
      // An ID lookup failure does not prove the current QR lookup will fail.
    } else if (data) {
      if (typeof data.qr_token !== "string" || data.qr_token.trim() !== qrToken) {
        return { room: null, error: "Invalid room QR token. Please scan the current QR code for your room." };
      }
      return { room: data, error: null };
    }
  }

  const { data, error } = await adminClient.from("rooms").select(columns).eq("qr_token", qrToken).maybeSingle();
  if (!error) {
    if (!data) return { room: null, error: "Room QR code was not found. Please scan the current QR code provided by reception." };
    return { room: data, error: null };
  }
  recordLookupError("exact QR lookup", error);
  // Never bypass an ambiguous token by asking a function that might pick one row.
  if (String(error.code ?? "") === "PGRST116") {
    return { room: null, error: "Room QR lookup returned an ambiguous result. Please ask reception to check this QR code." };
  }

  // The guest screen already uses this server-side QR validator. It can work
  // when direct REST table reads fail, without trusting a browser room number.
  const { data: validated, error: validationError } = await adminClient.rpc("validate_room_qr", {
    p_qr_token: qrToken,
  });
  if (validationError) {
    recordLookupError("validate_room_qr", validationError);
  } else if (validated && validated.valid === false) {
    return { room: null, error: "Room QR code is invalid or unavailable. Please scan the current QR code provided by reception." };
  } else if (
    validated && validated.valid === true &&
    typeof validated.room_id === "string" && isUuid(validated.room_id) &&
    typeof validated.room_number === "string" &&
    typeof validated.status === "string" &&
    (validated.qr_token == null || (typeof validated.qr_token === "string" && validated.qr_token.trim() === qrToken))
  ) {
    return {
      room: {
        id: validated.room_id,
        room_number: validated.room_number,
        status: validated.status,
        qr_token: typeof validated.qr_token === "string" ? validated.qr_token : qrToken,
        session_epoch: typeof validated.session_epoch === "number" ? validated.session_epoch : 1,
      },
      error: null,
    };
  } else {
    recordLookupError("validate_room_qr response", { code: "INVALID_RESPONSE" });
  }

  const codes = [...new Set(lookupCodes)].join(", ");
  return {
    room: null,
    error: `Room validation service is unavailable (${codes}). Please ask reception to check the create-staff function logs. Your cart is preserved.`,
  };
}

async function handleChapaInitialize(
  req: Request,
  adminClient: SupabaseClient,
  supabaseUrl: string,
  body: Partial<ChapaInitializePayload>
): Promise<Response> {
  const chapaSecretKey = getChapaSecretKey();
  if (!chapaSecretKey) {
    return jsonResponse(
      { error: "Server configuration incomplete. CHAPA_SECRET_KEY secret is not configured." },
      500
    );
  }

  const roomId = typeof body.room_id === "string" ? body.room_id.trim() : "";
  const qrToken = typeof body.qr_token === "string" ? body.qr_token.trim() : "";
  const guestSessionId = typeof body.guest_session_id === "string" ? body.guest_session_id.trim() : "";
  const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
  const customerNote = typeof body.customer_note === "string" ? body.customer_note.trim() : "";
  const guestName = typeof body.guest_name === "string" ? body.guest_name.trim() : "";
  const guestEmailRaw = typeof body.guest_email === "string" ? body.guest_email.trim() : "";
  const guestPhone = normalizeEthiopianPhone(body.guest_phone);
  const items = Array.isArray(body.items) ? body.items : [];

  if (!roomId) {
  return jsonResponse({ error: "room_id is required." }, 400);
}

if (!qrToken) {
  return jsonResponse(
    { error: "A valid room QR token is required to place an order." },
    400
  );
}

if (items.length === 0) {
  return jsonResponse({ error: "Cart items are required." }, 400);
}

  const sanitizedItems = items.map((it) => ({
    menu_item_id: String(it.menu_item_id ?? "").trim(),
    quantity: Math.floor(Number(it.quantity ?? 0)),
    note: typeof it.note === "string" ? it.note.trim().slice(0, 240) : "",
  }));

  for (const it of sanitizedItems) {
    if (!it.menu_item_id || !Number.isFinite(it.quantity) || it.quantity < 1 || it.quantity > 99) {
      return jsonResponse({ error: "Invalid menu item or quantity in cart." }, 400);
    }
  }

  // Stored sessions may contain an old ID (or a demo ID such as rm-101).
  // Resolve the actual database room without sending a non-UUID to its UUID column.
  const { room: roomRow, error: roomLookupError } = await resolveChapaCheckoutRoom(adminClient, roomId, qrToken);
  if (!roomRow) {
    return jsonResponse({ error: roomLookupError ?? "Unable to validate the selected room." }, 400);
  }
  if (roomRow.status === "Maintenance") {
    return jsonResponse(
      { error: `Room ${roomRow.room_number} is under Maintenance. Ordering is blocked.` },
      409
    );
  }

  const txRef = generateServerTxRef(String(roomRow.room_number));

  // Reserve pending order & calculate authoritative total strictly from DB prices
  const { data: reservation, error: reserveErr } = await adminClient.rpc("reserve_chapa_order", {
    p_room_id: roomRow.id,
    p_qr_token: roomRow.qr_token,
    p_customer_note: customerNote,
    p_idempotency_key: idempotencyKey || `idem-${txRef}`,
    p_guest_session_id: guestSessionId,
    p_items: sanitizedItems,
    p_tx_ref: txRef,
    p_guest_email: guestEmailRaw || null,
    p_guest_name: guestName || null,
    p_guest_phone: guestPhone ?? null,
  });

  if (reserveErr || !reservation) {
    return jsonResponse(
      { error: reserveErr?.message ?? "Failed to reserve pending order for checkout." },
      400
    );
  }

 if (reservation.already_paid) {
  return jsonResponse({
    ok: true,
    already_paid: true,
    room_id: roomRow.id,
    room_number: roomRow.room_number,
    qr_token: roomRow.qr_token,
    session_epoch: roomRow.session_epoch ?? 1,
    guest_session_id: guestSessionId,
    order_id: reservation.order_id,
    order_number: reservation.order_number,
    tracking_token: reservation.tracking_token,
    tx_ref: reservation.tx_ref,
    amount: reservation.total,
    currency: "ETB",
  });
}

// NEW CODE STARTS HERE
if (reservation.existing_pending) {
  const existingCheckoutUrl =
    typeof reservation.checkout_url === "string"
      ? reservation.checkout_url
      : "";

  if (!existingCheckoutUrl || !isAllowedChapaCheckoutUrl(existingCheckoutUrl)) {
    return jsonResponse(
      {
        ok: false,
        existing_pending: true,
        tx_ref: reservation.tx_ref,
        order_id: reservation.order_id,
        error: "Payment initialization is still processing. Please retry shortly.",
      },
      409
    );
  }

  return jsonResponse({
    ok: true,
    existing_pending: true,
    tx_ref: reservation.tx_ref,
    checkout_url: existingCheckoutUrl,
    order_id: reservation.order_id,
    order_number: reservation.order_number,
    tracking_token: reservation.tracking_token,
    room_id: reservation.room_id,
    room_number: reservation.room_number,
    qr_token: roomRow.qr_token,
    session_epoch: roomRow.session_epoch ?? 1,
    guest_session_id: guestSessionId,
    amount: Number(reservation.total),
    currency: "ETB",
  });
}
// NEW CODE ENDS HERE



  const finalTxRef = String(reservation.tx_ref || txRef);
  const payableAmount = Number(reservation.total);
  const roomNumber = String(reservation.room_number || roomRow.room_number);
  const orderNumber = String(reservation.order_number);

  const reqPathSlug =
    new URL(req.url).pathname.split("/").filter(Boolean).pop() || "create-staff";
  const configuredCallbackUrl = Deno.env.get("CHAPA_CALLBACK_URL")?.trim();
  const callbackUrl =
    configuredCallbackUrl && configuredCallbackUrl.startsWith("https://")
      ? configuredCallbackUrl
      : `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/${reqPathSlug}?action=chapa-callback`;

  const returnUrl = buildSafeReturnUrl(
    body.return_base_url,
    finalTxRef,
    String(roomRow.qr_token ?? qrToken),
    Deno.env.get("CHAPA_RETURN_URL")
  );

  if (!returnUrl) {
    await adminClient.rpc("mark_chapa_payment_state", {
      p_tx_ref: finalTxRef,
      p_state: "FAILED",
      p_raw_payload: { error: "Invalid return_url" },
    });
    return jsonResponse({ error: "A valid return URL is required for Chapa redirect." }, 400);
  }

  const { firstName, lastName } = splitGuestName(guestName, roomNumber);
  const customerEmail = normalizeGuestEmail(guestEmailRaw, roomNumber);

  const chapaPayload: Record<string, unknown> = {
    amount: payableAmount.toFixed(2),
    currency: "ETB",
    email: customerEmail,
    first_name: firstName,
    last_name: lastName,
    tx_ref: finalTxRef,
    callback_url: callbackUrl,
    return_url: returnUrl,
    customization: {
      title: "Meskerem Hotel",
      description: sanitizeChapaText(`Room ${roomNumber} Dining Order ${orderNumber}`, 80),
    },
  };
  if (guestPhone) {
    chapaPayload.phone_number = guestPhone;
  }

  const chapaApiBase = getChapaApiBase();
  const initRes = await fetch(`${chapaApiBase}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${chapaSecretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(chapaPayload),
  });

  const initJson = (await initRes.json().catch(() => ({}))) as Record<string, unknown>;
  const initData =
    initJson && typeof initJson.data === "object" && initJson.data !== null
      ? (initJson.data as Record<string, unknown>)
      : null;
  const checkoutUrl = initData?.checkout_url;

 if (!initRes.ok || initJson.status !== "success" || !isAllowedChapaCheckoutUrl(checkoutUrl)) {
  await adminClient.rpc("mark_chapa_payment_state", {
    p_tx_ref: finalTxRef,
    p_state: "FAILED",
    p_raw_payload: initJson,
  });

  const errMsg =
    typeof initJson.message === "string"
      ? initJson.message
      : "Unable to initialize Chapa payment transaction.";

  return jsonResponse({ error: errMsg, tx_ref: finalTxRef }, 400);
}

console.log("CHAPA INITIALIZATION RESULT:", {
  httpStatus: initRes.status,
  response: initJson,
});
  // Persist checkout URL & initialize response snapshot on payment & order records
  await Promise.all([
    adminClient
      .from("payments")
      .update({
        checkout_url: checkoutUrl,
        raw_initialize_response: initJson,
        updated_at: new Date().toISOString(),
      })
      .eq("tx_ref", finalTxRef),
    adminClient
      .from("orders")
      .update({
        chapa_checkout_url: checkoutUrl,
      })
      .eq("id", reservation.order_id),
  ]);

  return jsonResponse({
    ok: true,
    tx_ref: finalTxRef,
    checkout_url: checkoutUrl,
    order_id: reservation.order_id,
    order_number: orderNumber,
    tracking_token: reservation.tracking_token,
    room_id: reservation.room_id,
    room_number: roomNumber,
    qr_token: roomRow.qr_token,
    session_epoch: roomRow.session_epoch ?? 1,
    guest_session_id: guestSessionId,
    amount: payableAmount,
    currency: "ETB",
  });
}

// ============================================================================
// CHAPA ACTION B: CALLBACK / WEBHOOK RECEIVER
// ============================================================================
async function handleChapaCallback(
  req: Request,
  adminClient: SupabaseClient,
  rawBody: string,
  parsedBody: Record<string, unknown> | null
): Promise<Response> {
  const chapaSecretKey = getChapaSecretKey();
  if (!chapaSecretKey) {
    return jsonResponse(
      { error: "Server configuration incomplete. CHAPA_SECRET_KEY secret is not configured." },
      500
    );
  }

  // Verify Chapa webhook signature when CHAPA_WEBHOOK_SECRET (or POST signature header) is present
  const webhookSecret = Deno.env.get("CHAPA_WEBHOOK_SECRET")?.trim();
  const incomingSig =
    req.headers.get("x-chapa-signature") ?? req.headers.get("chapa-signature") ?? "";

  if (req.method === "POST" && webhookSecret) {
    if (!incomingSig) {
      return jsonResponse({ error: "Missing Chapa webhook signature." }, 401);
    }
    const rawDigest = await computeHmacSha256Hex(webhookSecret, rawBody);
    const jsonDigest = parsedBody
      ? await computeHmacSha256Hex(webhookSecret, JSON.stringify(parsedBody))
      : "";
    if (!constantTimeEqualHex(incomingSig, rawDigest) && !constantTimeEqualHex(incomingSig, jsonDigest)) {
      return jsonResponse({ error: "Invalid Chapa webhook signature." }, 401);
    }
  } else if (req.method === "POST" && incomingSig) {
    // Also validate against CHAPA_SECRET_KEY if Chapa sent Chapa-Signature without custom webhook secret
    const sigCheckKey = Deno.env.get("CHAPA_SECRET_KEY")?.trim() ?? "";
    const rawDigest = await computeHmacSha256Hex(sigCheckKey, rawBody);
    const jsonDigest = parsedBody
      ? await computeHmacSha256Hex(sigCheckKey, JSON.stringify(parsedBody))
      : "";
    const isSigMatch =
      constantTimeEqualHex(incomingSig, rawDigest) || constantTimeEqualHex(incomingSig, jsonDigest);
    if (!isSigMatch && !webhookSecret) {
      // Do not fail hard if merchant uses custom dashboard hash without setting CHAPA_WEBHOOK_SECRET,
      // because we STILL verify directly against Chapa's /v1/transaction/verify API below!
    }
  }

  const url = new URL(req.url);
  const txRefCandidate =
    (typeof parsedBody?.tx_ref === "string" && parsedBody.tx_ref) ||
    (typeof parsedBody?.trx_ref === "string" && parsedBody.trx_ref) ||
    url.searchParams.get("tx_ref") ||
    url.searchParams.get("trx_ref") ||
    "";

  if (!txRefCandidate.trim()) {
    return jsonResponse({ error: "Missing tx_ref / trx_ref in callback." }, 400);
  }

  // Always verify directly with Chapa API before updating payment/order state
  const result = await verifyChapaTransactionFromServer(
    adminClient,
    txRefCandidate,
    chapaSecretKey,
    parsedBody
  );
  return jsonResponse(result.body, result.statusCode);
}

// ============================================================================
// CHAPA ACTION C: FRONTEND RETURN VERIFY ENDPOINT
// ============================================================================
async function handleChapaVerify(
  adminClient: SupabaseClient,
  txRef: string
): Promise<Response> {
  const chapaSecretKey = getChapaSecretKey();
  if (!chapaSecretKey) {
    return jsonResponse(
      { error: "Server configuration incomplete. CHAPA_SECRET_KEY secret is not configured." },
      500
    );
  }
  const result = await verifyChapaTransactionFromServer(adminClient, txRef, chapaSecretKey, null);
  return jsonResponse(result.body, result.statusCode);
}

// ============================================================================
// MAIN EDGE FUNCTION SERVER (PRESERVES 100% OF EXISTING create-staff LOGIC)
// ============================================================================
serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    // SDK versions may add client headers. Echo the actual preflight header
    // list so the browser does not block the request before this handler runs.
    const requestedHeaders = req.headers.get("Access-Control-Request-Headers");
    return new Response(null, {
      status: 204,
      headers: {
        ...corsHeaders,
        "Access-Control-Allow-Headers": requestedHeaders || corsHeaders["Access-Control-Allow-Headers"],
        "Vary": "Access-Control-Request-Headers",
      },
    });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        {
          error:
            "Server configuration incomplete. Ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY secrets are set.",
        },
        500
      );
    }

    // Service-role admin client (no persistent browser session in Edge Runtime)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const url = new URL(req.url);
    const pathLower = url.pathname.toLowerCase();
    const queryAction = (url.searchParams.get("action") ?? "").toLowerCase();

    // Handle GET callbacks or verify checks cleanly
    if (req.method === "GET") {
      const txRefParam =
        url.searchParams.get("tx_ref") ?? url.searchParams.get("trx_ref") ?? "";
      if (queryAction === "chapa-verify" || pathLower.endsWith("/chapa-verify")) {
        return await handleChapaVerify(adminClient, txRefParam);
      }
      if (txRefParam || queryAction === "chapa-callback" || pathLower.endsWith("/chapa-callback")) {
        return await handleChapaCallback(req, adminClient, "", {
          tx_ref: txRefParam,
          status: url.searchParams.get("status") ?? "",
          ref_id: url.searchParams.get("ref_id") ?? "",
        });
      }
      return jsonResponse({ ok: true, service: "meskerem-edge-function" }, 200);
    }

    // Read raw body once so both Chapa webhook HMAC verification & JSON parsing work seamlessly
    const rawBody = await req.text();
    let parsedJson: Record<string, unknown> = {};
    try {
      parsedJson = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    } catch {
      return jsonResponse({ error: "Invalid JSON request body." }, 400);
    }

    const bodyAction=typeof parsedJson.action === "string" ? parsedJson.action.trim().toLowerCase() : "";
    const resolvedAction = bodyAction || queryAction;

    // Route Chapa Payment endpoints before Staff Manager JWT checks
    if (resolvedAction === "chapa-initialize" || pathLower.endsWith("/chapa-initialize")) {
      return await handleChapaInitialize(
        req,
        adminClient,
        supabaseUrl,
        parsedJson as Partial<ChapaInitializePayload>
      );
    }

    if (resolvedAction === "chapa-verify" || pathLower.endsWith("/chapa-verify")) {
      const txRef = typeof (parsedJson as Partial<ChapaVerifyPayload>).tx_ref === "string"
        ? (parsedJson as Partial<ChapaVerifyPayload>).tx_ref!
        : url.searchParams.get("tx_ref") ?? "";
      return await handleChapaVerify(adminClient, txRef);
    }
    const hasChapaSigHeader = Boolean(
      req.headers.get("x-chapa-signature") || req.headers.get("chapa-signature")
    );
    const looksLikeChapaWebhook =
      (typeof parsedJson.tx_ref === "string" || typeof parsedJson.trx_ref === "string") &&
      typeof parsedJson.password !== "string" &&
      typeof parsedJson.role !== "string";
    if (
      resolvedAction === "chapa-callback" ||
      pathLower.endsWith("/chapa-callback") ||
      hasChapaSigHeader ||
      looksLikeChapaWebhook
    ) {
      return await handleChapaCallback(req, adminClient, rawBody, parsedJson);
    }
    // ========================================================================
    // EXISTING create-staff FUNCTION (100% PRESERVED)
    // ========================================================================
    const authHeader = req.headers.get("Authorization") ?? req.headers.get("authorization");
    if (!authHeader?.toLowerCase().startsWith("bearer ")) {
      return jsonResponse({ error: "Missing authorization header." }, 401);
    }
    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!jwt) {
      return jsonResponse({ error: "Empty authorization bearer token." }, 401);
    }
    // 1. Verify caller JWT explicitly (passing jwt avoids "Auth session missing!" in Deno)
    const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
    if (userErr || !userData?.user) {
      return jsonResponse(
        {
          error: userErr?.message
            ? `Invalid session token: ${userErr.message}`
            : "Invalid session token.",
        },
        401
      );
    }
    const { data: callerProfile, error: profileErr } = await adminClient
      .from("profiles")
      .select("id, role, active")
      .eq("id", userData.user.id)
      .single();

    if (profileErr || !callerProfile) {
      return jsonResponse(
        {
          error: profileErr?.message
            ? `Caller profile lookup failed: ${profileErr.message}`
            : "Caller profile not found.",
        },
        403
      );
    }
    if (!callerProfile.active || callerProfile.role !== "manager") {
      return jsonResponse({ error: "Forbidden: active manager role required." }, 403);
    }
    // 2. Parse & validate request payload
    const body = parsedJson as Partial<CreateStaffPayload>;
    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role;
    const active = typeof body.active === "boolean" ? body.active : true;
    if (!fullName) {
      return jsonResponse({ error: "Full name is required." }, 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: "A valid email address is required." }, 400);
    }
    if (password.length < 8) {
      return jsonResponse({ error: "Password must be at least 8 characters." }, 400);
    }
    if (role !== "kitchen" && role !== "manager") {
      return jsonResponse({ error: "Role must be either 'kitchen' or 'manager'." }, 400);
    }
    // 3. Guard against duplicate accounts or orphaned public.profiles rows sharing this email
    const { data: existingProfile } = await adminClient
      .from("profiles")
      .select("id, email")
      .ilike("email", email)
      .maybeSingle();
    if (existingProfile?.id) {
      const { data: existingAuth } = await adminClient.auth.admin.getUserById(existingProfile.id);
      if (existingAuth?.user) {
        return jsonResponse(
          { error: `A staff account with email ${email} already exists.` },
          409
        );
      }
      // Clean up orphaned profile row so trigger UNIQUE(email) never causes "Database error creating new user"
      await adminClient.from("profiles").delete().eq("id", existingProfile.id);
    }
    // 4. Create Supabase Auth user with email pre-confirmed & metadata synced
    const { data: createdData, error: createUserErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role,
        active,
      },
      app_metadata: {
        role,
      },
    });
    if (createUserErr || !createdData?.user) {
      const msg = createUserErr?.message ?? "Failed to create auth user.";
      if (/already|registered|exists/i.test(msg)) {
        return jsonResponse({ error: msg }, 409);
      }
      if (/database error creating new user/i.test(msg)) {
        return jsonResponse(
          {
            error:
              "Database error creating new user: run fix_create_staff.sql in Supabase SQL Editor to repair the auth.users -> profiles trigger & permissions.",
          },
          500
        );
      }
      return jsonResponse({ error: msg }, 400);
    }
    const createdUser = createdData.user;
    // 5. Upsert into public.profiles (handles trigger sync cleanly via onConflict: "id")
    const { data: profile, error: upsertErr } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: createdUser.id,
          email,
          full_name: fullName,
          role,
          active,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    if (upsertErr) {
      // Roll back the auth user so partial accounts aren't left behind
      await adminClient.auth.admin.deleteUser(createdUser.id).catch(() => undefined);
      return jsonResponse(
        { error: `Failed to save staff profile: ${upsertErr.message}` },
        500
      );
    }
    // 6. Record audit log (non-fatal if audit_logs schema varies or insert fails)
    try {
      await adminClient.from("audit_logs").insert({
        actor_id: userData.user.id,
        action: "staff_created",
        entity_type: "profiles",
        entity_id: createdUser.id,
        metadata_json: {
          email,
          full_name: fullName,
          role,
          active,
        },
      });
    } catch {
      // Non-fatal
    }
    return jsonResponse(
      {
        ok: true,
        profile,
        user: {
          id: createdUser.id,
          email: createdUser.email ?? email,
          full_name: fullName,
          role,
          active,
        },
      },
      200
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
