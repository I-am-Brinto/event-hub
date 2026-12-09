import type {
  BookingRecord,
  BookingStatus,
  BookingWithDetails,
  Category,
  EventStatus,
  Profile,
} from "@/types";
import {
  cancelBookingAtomicLocal,
  createBookingAtomicLocal,
  getDbMode,
  getLocalDatabase,
  LocalBookingError,
} from "@/lib/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ServiceError } from "./errors";

export { ServiceError };

export interface CreateBookingInput {
  userId: string;
  eventId: string;
  ticketTypeId: string;
  quantity: number;
}

export type BookingListScope = "mine" | "organizer" | "all";

interface LocalBookingJoinedRow extends BookingRecord {
  event_title: string;
  event_slug: string;
  event_cover_image: string | null;
  event_location: string;
  event_venue: string;
  event_start_datetime: string;
  event_end_datetime: string;
  event_status: EventStatus;
  event_organizer_id: string;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  ticket_name: string;
  ticket_price: number;
  user_full_name: string;
  user_email: string;
  user_avatar_url: string | null;
}

function mapSupabaseRpcError(error: {
  code?: string;
  message?: string;
  details?: string;
}): ServiceError {
  const code = error.code ?? "";
  const message = error.message || "Booking operation failed";
  const lower = message.toLowerCase();

  if (code === "42501" || lower.includes("not authorized")) {
    return new ServiceError(message, 403, code);
  }
  if (code === "23505" || lower.includes("idx_bookings_active_unique")) {
    return new ServiceError("You already have an active booking for this ticket", 409, code);
  }
  if (code === "P0002" || lower.includes("not found")) {
    return new ServiceError(message, 404, code);
  }
  if (
    code === "P0001" ||
    lower.includes("insufficient") ||
    lower.includes("not published") ||
    lower.includes("already cancelled")
  ) {
    return new ServiceError(message, 409, code);
  }
  if (code === "22023" || lower.includes("quantity") || lower.includes("belong")) {
    return new ServiceError(message, 400, code);
  }

  return new ServiceError(message, 400, code || undefined);
}

function mapLocalRowToBookingWithDetails(
  row: LocalBookingJoinedRow
): BookingWithDetails {
  const category: Pick<Category, "id" | "name" | "slug"> | null =
    row.category_id && row.category_name && row.category_slug
      ? {
          id: row.category_id,
          name: row.category_name,
          slug: row.category_slug,
        }
      : null;

  return {
    id: row.id,
    user_id: row.user_id,
    event_id: row.event_id,
    ticket_type_id: row.ticket_type_id,
    quantity: Number(row.quantity),
    total_amount: Number(row.total_amount),
    booking_reference: row.booking_reference,
    status: row.status as BookingStatus,
    payment_mode: "simulated",
    created_at: row.created_at,
    updated_at: row.updated_at,
    event: {
      id: row.event_id,
      title: row.event_title,
      slug: row.event_slug,
      cover_image: row.event_cover_image,
      location: row.event_location,
      venue: row.event_venue,
      start_datetime: row.event_start_datetime,
      end_datetime: row.event_end_datetime,
      status: row.event_status,
      category,
    },
    ticket_type: {
      id: row.ticket_type_id,
      name: row.ticket_name,
      price: Number(row.ticket_price),
    },
    user: {
      id: row.user_id,
      full_name: row.user_full_name,
      email: row.user_email,
      avatar_url: row.user_avatar_url,
    },
  };
}

const LOCAL_BOOKING_SELECT_SQL = `
  SELECT
    b.id, b.user_id, b.event_id, b.ticket_type_id, b.quantity, b.total_amount,
    b.booking_reference, b.status, b.payment_mode, b.created_at, b.updated_at,
    e.title AS event_title,
    e.slug AS event_slug,
    e.cover_image AS event_cover_image,
    e.location AS event_location,
    e.venue AS event_venue,
    e.start_datetime AS event_start_datetime,
    e.end_datetime AS event_end_datetime,
    e.status AS event_status,
    e.organizer_id AS event_organizer_id,
    c.id AS category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    t.name AS ticket_name,
    t.price AS ticket_price,
    p.full_name AS user_full_name,
    p.email AS user_email,
    p.avatar_url AS user_avatar_url
  FROM bookings b
  INNER JOIN events e ON e.id = b.event_id
  LEFT JOIN categories c ON c.id = e.category_id
  INNER JOIN ticket_types t ON t.id = b.ticket_type_id
  INNER JOIN profiles p ON p.id = b.user_id
`;

function getLocalBookingJoinedById(
  bookingId: string
): LocalBookingJoinedRow | undefined {
  const db = getLocalDatabase();
  return db
    .prepare(`${LOCAL_BOOKING_SELECT_SQL} WHERE b.id = ? LIMIT 1`)
    .get<LocalBookingJoinedRow>(bookingId);
}

interface SupabaseBookingRow {
  id: string;
  user_id: string;
  event_id: string;
  ticket_type_id: string;
  quantity: number;
  total_amount: number;
  booking_reference: string;
  status: BookingStatus;
  payment_mode: "simulated";
  created_at: string;
  updated_at?: string;
  event?: {
    id: string;
    title: string;
    slug: string;
    cover_image: string | null;
    location: string;
    venue: string;
    start_datetime: string;
    end_datetime: string;
    status: EventStatus;
    organizer_id: string;
    category?: { id: string; name: string; slug: string } | { id: string; name: string; slug: string }[] | null;
  } | {
    id: string;
    title: string;
    slug: string;
    cover_image: string | null;
    location: string;
    venue: string;
    start_datetime: string;
    end_datetime: string;
    status: EventStatus;
    organizer_id: string;
    category?: { id: string; name: string; slug: string } | { id: string; name: string; slug: string }[] | null;
  }[] | null;
  ticket_type?: { id: string; name: string; price: number } | { id: string; name: string; price: number }[] | null;
  user?: { id: string; full_name: string; email: string; avatar_url: string | null } | { id: string; full_name: string; email: string; avatar_url: string | null }[] | null;
}

function mapSupabaseRowToBookingWithDetails(row: SupabaseBookingRow): {
  booking: BookingWithDetails;
  organizerId: string | null;
} {
  const rawEvent = Array.isArray(row.event) ? row.event[0] : row.event;
  const rawCategory = rawEvent
    ? Array.isArray(rawEvent.category)
      ? rawEvent.category[0]
      : rawEvent.category
    : null;
  const rawTicket = Array.isArray(row.ticket_type)
    ? row.ticket_type[0]
    : row.ticket_type;
  const rawUser = Array.isArray(row.user) ? row.user[0] : row.user;

  return {
    organizerId: rawEvent?.organizer_id ?? null,
    booking: {
      id: row.id,
      user_id: row.user_id,
      event_id: row.event_id,
      ticket_type_id: row.ticket_type_id,
      quantity: Number(row.quantity),
      total_amount: Number(row.total_amount),
      booking_reference: row.booking_reference,
      status: row.status,
      payment_mode: "simulated",
      created_at: row.created_at,
      updated_at: row.updated_at,
      event: rawEvent
        ? {
            id: rawEvent.id,
            title: rawEvent.title,
            slug: rawEvent.slug,
            cover_image: rawEvent.cover_image,
            location: rawEvent.location,
            venue: rawEvent.venue,
            start_datetime: rawEvent.start_datetime,
            end_datetime: rawEvent.end_datetime,
            status: rawEvent.status,
            category: rawCategory
              ? {
                  id: rawCategory.id,
                  name: rawCategory.name,
                  slug: rawCategory.slug,
                }
              : null,
          }
        : undefined,
      ticket_type: rawTicket
        ? {
            id: rawTicket.id,
            name: rawTicket.name,
            price: Number(rawTicket.price),
          }
        : undefined,
      user: rawUser
        ? {
            id: rawUser.id,
            full_name: rawUser.full_name,
            email: rawUser.email,
            avatar_url: rawUser.avatar_url,
          }
        : undefined,
    },
  };
}

const SUPABASE_BOOKING_SELECT = `
  id, user_id, event_id, ticket_type_id, quantity, total_amount,
  booking_reference, status, payment_mode, created_at, updated_at,
  event:events!bookings_event_id_fkey(
    id, title, slug, cover_image, location, venue,
    start_datetime, end_datetime, status, organizer_id,
    category:categories(id, name, slug)
  ),
  ticket_type:ticket_types!bookings_ticket_type_id_fkey(id, name, price),
  user:profiles!bookings_user_id_fkey(id, full_name, email, avatar_url)
`;

async function fetchSupabaseBookingDetails(
  bookingId: string
): Promise<{ booking: BookingWithDetails; organizerId: string | null } | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(SUPABASE_BOOKING_SELECT)
    .eq("id", bookingId)
    .maybeSingle<SupabaseBookingRow>();

  if (error) {
    throw new ServiceError(`Failed to fetch booking: ${error.message}`, 500);
  }
  if (!data) return null;

  return mapSupabaseRowToBookingWithDetails(data);
}

/**
 * Atomically creates a confirmed booking and decrements ticket availability.
 * Enforces integer quantity in [1, 20], published event status, and no overselling.
 */
export async function createBooking(
  input: CreateBookingInput
): Promise<BookingWithDetails> {
  const { userId, eventId, ticketTypeId, quantity } = input;

  if (!userId?.trim() || !eventId?.trim() || !ticketTypeId?.trim()) {
    throw new ServiceError(
      "userId, eventId, and ticketTypeId are required",
      400
    );
  }

  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 20) {
    throw new ServiceError(
      "Ticket quantity must be a whole number between 1 and 20",
      400
    );
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("create_booking_atomic", {
      p_user_id: userId,
      p_event_id: eventId,
      p_ticket_type_id: ticketTypeId,
      p_quantity: quantity,
    });

    if (error) {
      throw mapSupabaseRpcError(error);
    }

    const created = data as BookingRecord | null;
    if (!created?.id) {
      throw new ServiceError("Booking creation returned empty response", 500);
    }

    const detailed = await fetchSupabaseBookingDetails(created.id);
    if (!detailed) {
      throw new ServiceError("Created booking could not be loaded", 500);
    }
    return detailed.booking;
  }

  // Ensure local DB is initialized & seeded before atomic booking transaction.
  getLocalDatabase();

  let created: BookingRecord;
  try {
    created = createBookingAtomicLocal({
      userId,
      eventId,
      ticketTypeId,
      quantity,
    });
  } catch (err) {
    if (err instanceof LocalBookingError) {
      throw new ServiceError(err.message, err.statusCode);
    }
    throw err;
  }

  const joined = getLocalBookingJoinedById(created.id);
  if (!joined) {
    throw new ServiceError("Created booking could not be loaded", 500);
  }

  return mapLocalRowToBookingWithDetails(joined);
}

/**
 * Lists bookings strictly scoped to the actor's role and requested scope.
 * - attendee: always returns only their own bookings
 * - organizer + scope === 'organizer': returns bookings for events they own
 * - admin + scope === 'all': returns all platform bookings
 */
export async function listBookingsForUser(
  actor: Profile,
  scope: BookingListScope = "mine"
): Promise<BookingWithDetails[]> {
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }

  let effectiveScope: BookingListScope = "mine";
  if (actor.role === "admin") {
    effectiveScope = scope;
  } else if (actor.role === "organizer") {
    effectiveScope = scope === "organizer" ? "organizer" : "mine";
  } else {
    effectiveScope = "mine";
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("bookings")
      .select(SUPABASE_BOOKING_SELECT)
      .order("created_at", { ascending: false });

    if (effectiveScope === "mine") {
      query = query.eq("user_id", actor.id);
    } else if (effectiveScope === "organizer") {
      const { data: ownEvents, error: eventsError } = await supabase
        .from("events")
        .select("id")
        .eq("organizer_id", actor.id);

      if (eventsError) {
        throw new ServiceError(eventsError.message, 500);
      }

      const eventIds = (ownEvents ?? []).map((e) => e.id as string);
      if (eventIds.length === 0) {
        return [];
      }
      query = query.in("event_id", eventIds);
    }

    const { data, error } = await query;
    if (error) {
      throw new ServiceError(
        `Failed to list bookings: ${error.message}`,
        500
      );
    }

    return ((data ?? []) as SupabaseBookingRow[]).map(
      (row) => mapSupabaseRowToBookingWithDetails(row).booking
    );
  }

  const db = getLocalDatabase();
  let rows: LocalBookingJoinedRow[];

  if (effectiveScope === "all") {
    rows = db
      .prepare(`${LOCAL_BOOKING_SELECT_SQL} ORDER BY b.created_at DESC`)
      .all<LocalBookingJoinedRow>();
  } else if (effectiveScope === "organizer") {
    rows = db
      .prepare(
        `${LOCAL_BOOKING_SELECT_SQL} WHERE e.organizer_id = ? ORDER BY b.created_at DESC`
      )
      .all<LocalBookingJoinedRow>(actor.id);
  } else {
    rows = db
      .prepare(
        `${LOCAL_BOOKING_SELECT_SQL} WHERE b.user_id = ? ORDER BY b.created_at DESC`
      )
      .all<LocalBookingJoinedRow>(actor.id);
  }

  return rows.map(mapLocalRowToBookingWithDetails);
}

/**
 * Fetches a single booking by ID after verifying the actor is the booking owner,
 * the event organizer, or an admin.
 */
export async function getBookingById(
  bookingId: string,
  actor: Profile
): Promise<BookingWithDetails> {
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }
  const cleanId = bookingId?.trim();
  if (!cleanId) {
    throw new ServiceError("Booking id is required", 400);
  }

  if (getDbMode() === "supabase") {
    const result = await fetchSupabaseBookingDetails(cleanId);
    if (!result) {
      throw new ServiceError("Booking not found", 404);
    }

    const isAuthorized =
      actor.role === "admin" ||
      result.booking.user_id === actor.id ||
      result.organizerId === actor.id;

    if (!isAuthorized) {
      throw new ServiceError("Not authorized to access this booking", 403);
    }

    return result.booking;
  }

  const row = getLocalBookingJoinedById(cleanId);
  if (!row) {
    throw new ServiceError("Booking not found", 404);
  }

  const isAuthorized =
    actor.role === "admin" ||
    row.user_id === actor.id ||
    row.event_organizer_id === actor.id;

  if (!isAuthorized) {
    throw new ServiceError("Not authorized to access this booking", 403);
  }

  return mapLocalRowToBookingWithDetails(row);
}

/**
 * Atomically cancels a booking and restores ticket availability.
 * Allowed for the booking owner, event organizer, or admin.
 */
export async function cancelBooking(
  bookingId: string,
  actor: Profile
): Promise<BookingWithDetails> {
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }
  const cleanId = bookingId?.trim();
  if (!cleanId) {
    throw new ServiceError("Booking id is required", 400);
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("cancel_booking_atomic", {
      p_booking_id: cleanId,
      p_actor_id: actor.id,
    });

    if (error) {
      throw mapSupabaseRpcError(error);
    }

    const cancelled = data as BookingRecord | null;
    if (!cancelled?.id) {
      throw new ServiceError("Cancellation returned empty response", 500);
    }

    const detailed = await fetchSupabaseBookingDetails(cancelled.id);
    if (!detailed) {
      throw new ServiceError("Cancelled booking could not be loaded", 500);
    }
    return detailed.booking;
  }

  getLocalDatabase();

  let cancelled: BookingRecord;
  try {
    cancelled = cancelBookingAtomicLocal({
      bookingId: cleanId,
      actorId: actor.id,
    });
  } catch (err) {
    if (err instanceof LocalBookingError) {
      throw new ServiceError(err.message, err.statusCode);
    }
    throw err;
  }

  const joined = getLocalBookingJoinedById(cancelled.id);
  if (!joined) {
    throw new ServiceError("Cancelled booking could not be loaded", 500);
  }

  return mapLocalRowToBookingWithDetails(joined);
}
