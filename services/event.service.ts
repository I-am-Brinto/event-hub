import crypto from "node:crypto";
import type {
  Category,
  EventFilterParams,
  EventRecord,
  EventReview,
  EventStatus,
  EventWithRelations,
  Profile,
  TicketType,
} from "@/types";
import {
  getDbMode,
  getLocalDatabase,
  runInLocalTransaction,
} from "@/lib/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { ServiceError } from "./errors";

export { ServiceError };

export interface TicketTypeInput {
  id?: string;
  name: string;
  description?: string | null;
  price: number;
  total_quantity: number;
  available_quantity?: number;
}

export interface CreateEventInput {
  title: string;
  slug?: string;
  description?: string;
  category_id: string;
  cover_image?: string | null;
  location: string;
  venue: string;
  start_datetime: string;
  end_datetime: string;
  status?: EventStatus;
  is_featured?: boolean;
  ticket_types?: TicketTypeInput[];
}

export interface UpdateEventInput {
  title?: string;
  slug?: string;
  description?: string;
  category_id?: string;
  cover_image?: string | null;
  location?: string;
  venue?: string;
  start_datetime?: string;
  end_datetime?: string;
  status?: EventStatus;
  is_featured?: boolean;
}

export interface EventDetail extends EventWithRelations {
  reviews: EventReview[];
  event_reviews: EventReview[];
  average_rating: number | null;
  reviews_count: number;
}

type SqliteEventRow = Omit<EventRecord, "is_featured"> & {
  is_featured: number | boolean;
};

const VALID_EVENT_STATUSES: EventStatus[] = [
  "draft",
  "published",
  "cancelled",
  "completed",
];

function toSafeOrganizer(
  profile: Partial<Profile> | null | undefined
): EventWithRelations["organizer"] {
  if (!profile || !profile.id) return null;
  return {
    id: profile.id,
    full_name: profile.full_name ?? "",
    avatar_url: profile.avatar_url ?? null,
    organization_name: profile.organization_name ?? null,
    email: profile.email ?? "",
  };
}

function canViewEvent(
  event: Pick<EventRecord, "status" | "organizer_id">,
  actor?: Profile | null
): boolean {
  if (event.status === "published" || event.status === "completed") {
    return true;
  }
  if (!actor) return false;
  if (actor.role === "admin") return true;
  return actor.role === "organizer" && actor.id === event.organizer_id;
}

function computeEventMetrics(
  event: EventRecord,
  category: Category | null,
  organizer: EventWithRelations["organizer"],
  ticketTypes: TicketType[],
  confirmedBookingsCount: number
): EventWithRelations {
  const sortedTickets = [...ticketTypes].sort((a, b) => a.price - b.price);
  const minPrice =
    sortedTickets.length > 0
      ? Math.min(...sortedTickets.map((t) => Number(t.price)))
      : 0;
  const totalCapacity = sortedTickets.reduce(
    (sum, t) => sum + Number(t.total_quantity),
    0
  );
  const totalAvailable = sortedTickets.reduce(
    (sum, t) => sum + Number(t.available_quantity),
    0
  );

  return {
    ...event,
    is_featured: Boolean(event.is_featured),
    category,
    organizer,
    ticket_types: sortedTickets.map((t) => ({
      ...t,
      price: Number(t.price),
      total_quantity: Number(t.total_quantity),
      available_quantity: Number(t.available_quantity),
    })),
    min_price: minPrice,
    total_capacity: totalCapacity,
    total_available: totalAvailable,
    bookings_count: confirmedBookingsCount,
  };
}

function matchesDateFilter(event: EventRecord, dateFilter?: string): boolean {
  if (!dateFilter || dateFilter === "all") return true;

  const now = new Date();
  const startMs = new Date(event.start_datetime).getTime();
  const endMs = new Date(event.end_datetime).getTime();

  if (dateFilter === "upcoming") {
    return endMs >= now.getTime();
  }

  if (dateFilter === "this_week") {
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)
    ).getTime();
    const sevenDaysLater = startOfToday + 7 * 24 * 60 * 60 * 1000 + 86399999;
    return startMs >= startOfToday && startMs <= sevenDaysLater;
  }

  if (dateFilter === "this_month") {
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0);
    const monthEnd = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() + 1,
      0,
      23,
      59,
      59,
      999
    );
    return startMs >= monthStart && startMs <= monthEnd;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
    const startDate = event.start_datetime.slice(0, 10);
    const endDate = event.end_datetime.slice(0, 10);
    return startDate <= dateFilter && endDate >= dateFilter;
  }

  return true;
}

function applyEventFiltersAndSort(
  events: EventWithRelations[],
  filters: EventFilterParams,
  actor?: Profile | null
): EventWithRelations[] {
  let result = events.filter((ev) => canViewEvent(ev, actor));

  if (filters.status && filters.status !== "all") {
    result = result.filter((ev) => ev.status === filters.status);
  }

  if (filters.organizerId) {
    result = result.filter((ev) => ev.organizer_id === filters.organizerId);
  }

  if (filters.featured !== undefined) {
    result = result.filter((ev) => Boolean(ev.is_featured) === filters.featured);
  }

  if (filters.q && filters.q.trim()) {
    const needle = filters.q.trim().toLowerCase();
    result = result.filter((ev) => {
      const haystack = [
        ev.title,
        ev.description,
        ev.venue,
        ev.location,
        ev.category?.name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }

  if (filters.category && filters.category !== "all") {
    const catFilter = filters.category.trim().toLowerCase();
    result = result.filter(
      (ev) =>
        ev.category_id.toLowerCase() === catFilter ||
        ev.category?.slug.toLowerCase() === catFilter
    );
  }

  if (filters.location && filters.location !== "all") {
    const locFilter = filters.location.trim().toLowerCase();
    result = result.filter(
      (ev) =>
        ev.location.toLowerCase().includes(locFilter) ||
        ev.venue.toLowerCase().includes(locFilter)
    );
  }

  if (filters.date) {
    result = result.filter((ev) => matchesDateFilter(ev, filters.date));
  }

  if (filters.price && filters.price !== "all") {
    result = result.filter((ev) => {
      const hasTiers = ev.ticket_types.length > 0;
      const minPrice = ev.min_price ?? 0;
      if (filters.price === "free") {
        return hasTiers && minPrice === 0;
      }
      if (filters.price === "paid") {
        return hasTiers && minPrice > 0;
      }
      if (filters.price === "under_50") {
        return hasTiers && minPrice < 50;
      }
      return true;
    });
  }

  const sortMode = filters.sort ?? "upcoming";
  result.sort((a, b) => {
    if (sortMode === "popular") {
      const diff = (b.bookings_count ?? 0) - (a.bookings_count ?? 0);
      if (diff !== 0) return diff;
    } else if (sortMode === "price_asc") {
      const diff = (a.min_price ?? 0) - (b.min_price ?? 0);
      if (diff !== 0) return diff;
    } else if (sortMode === "price_desc") {
      const diff = (b.min_price ?? 0) - (a.min_price ?? 0);
      if (diff !== 0) return diff;
    }
    return (
      new Date(a.start_datetime).getTime() -
      new Date(b.start_datetime).getTime()
    );
  });

  if (filters.limit && Number.isInteger(filters.limit) && filters.limit > 0) {
    result = result.slice(0, filters.limit);
  }

  return result;
}

function validateTicketInput(ticket: TicketTypeInput): {
  name: string;
  description: string | null;
  price: number;
  total_quantity: number;
  available_quantity: number;
} {
  const name = ticket.name?.trim();
  if (!name) {
    throw new ServiceError("Ticket tier name is required", 400);
  }

  const price = Number(ticket.price);
  if (!Number.isFinite(price) || price < 0) {
    throw new ServiceError("Ticket price must be zero or greater", 400);
  }

  const totalQty = Number(ticket.total_quantity);
  if (!Number.isInteger(totalQty) || totalQty <= 0) {
    throw new ServiceError("Ticket total_quantity must be a positive integer", 400);
  }

  const availableQty =
    ticket.available_quantity !== undefined
      ? Number(ticket.available_quantity)
      : totalQty;

  if (
    !Number.isInteger(availableQty) ||
    availableQty < 0 ||
    availableQty > totalQty
  ) {
    throw new ServiceError(
      "Ticket available_quantity must be between 0 and total_quantity",
      400
    );
  }

  return {
    name,
    description: ticket.description?.trim() || null,
    price: Math.round(price * 100) / 100,
    total_quantity: totalQty,
    available_quantity: availableQty,
  };
}

function validateDatetimeRange(startIso: string, endIso: string): void {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new ServiceError("Invalid event start or end datetime", 400);
  }
  if (end.getTime() < start.getTime()) {
    throw new ServiceError(
      "Event end_datetime must be equal to or after start_datetime",
      400
    );
  }
}

function requireEventCreator(actor: Profile): void {
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }
  if (actor.role !== "organizer" && actor.role !== "admin") {
    throw new ServiceError(
      "Only organizers or admins can manage events",
      403
    );
  }
}

function requireEventOwnerOrAdmin(
  event: Pick<EventRecord, "organizer_id">,
  actor: Profile
): void {
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }
  if (actor.role !== "admin" && event.organizer_id !== actor.id) {
    throw new ServiceError(
      "Not authorized to modify this event",
      403
    );
  }
}

async function generateUniqueLocalSlug(
  baseInput: string,
  excludeEventId?: string
): Promise<string> {
  const db = getLocalDatabase();
  const baseSlug = slugify(baseInput) || `event-${crypto.randomBytes(3).toString("hex")}`;

  const checkStmt = excludeEventId
    ? db.prepare("SELECT id FROM events WHERE slug = ? AND id != ? LIMIT 1")
    : db.prepare("SELECT id FROM events WHERE slug = ? LIMIT 1");

  const exists = (candidate: string) =>
    excludeEventId
      ? Boolean(checkStmt.get(candidate, excludeEventId))
      : Boolean(checkStmt.get(candidate));

  if (!exists(baseSlug)) return baseSlug;

  for (let i = 2; i <= 50; i += 1) {
    const candidate = `${baseSlug}-${i}`;
    if (!exists(candidate)) return candidate;
  }

  return `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
}

async function generateUniqueSupabaseSlug(
  baseInput: string,
  excludeEventId?: string
): Promise<string> {
  const supabase = await createServerSupabaseClient();
  const baseSlug = slugify(baseInput) || `event-${crypto.randomBytes(3).toString("hex")}`;

  const isTaken = async (candidate: string) => {
    let query = supabase
      .from("events")
      .select("id")
      .eq("slug", candidate)
      .limit(1);
    if (excludeEventId) {
      query = query.neq("id", excludeEventId);
    }
    const { data } = await query;
    return Boolean(data && data.length > 0);
  };

  if (!(await isTaken(baseSlug))) return baseSlug;

  for (let i = 2; i <= 20; i += 1) {
    const candidate = `${baseSlug}-${i}`;
    if (!(await isTaken(candidate))) return candidate;
  }

  return `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
}

function hydrateLocalEvents(
  rawEvents: SqliteEventRow[]
): EventWithRelations[] {
  if (rawEvents.length === 0) return [];

  const db = getLocalDatabase();
  const categories = db
    .prepare("SELECT id, name, slug, icon, description, created_at FROM categories")
    .all<Category>();
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const profiles = db
    .prepare(
      "SELECT id, email, full_name, avatar_url, organization_name FROM profiles"
    )
    .all<Pick<Profile, "id" | "email" | "full_name" | "avatar_url" | "organization_name">>();
  const organizerMap = new Map(profiles.map((p) => [p.id, toSafeOrganizer(p)]));

  const tickets = db
    .prepare(
      `SELECT id, event_id, name, description, price, total_quantity, available_quantity, created_at
       FROM ticket_types
       ORDER BY price ASC, created_at ASC`
    )
    .all<TicketType>();
  const ticketsByEvent = new Map<string, TicketType[]>();
  for (const t of tickets) {
    const list = ticketsByEvent.get(t.event_id) ?? [];
    list.push(t);
    ticketsByEvent.set(t.event_id, list);
  }

  const bookingCounts = db
    .prepare(
      `SELECT event_id, COUNT(*) AS count
       FROM bookings
       WHERE status = 'confirmed'
       GROUP BY event_id`
    )
    .all<{ event_id: string; count: number }>();
  const bookingsMap = new Map(
    bookingCounts.map((b) => [b.event_id, Number(b.count)])
  );

  return rawEvents.map((row) => {
    const normalized: EventRecord = {
      ...row,
      is_featured: Boolean(row.is_featured),
    };
    return computeEventMetrics(
      normalized,
      categoryMap.get(row.category_id) ?? null,
      organizerMap.get(row.organizer_id) ?? null,
      ticketsByEvent.get(row.id) ?? [],
      bookingsMap.get(row.id) ?? 0
    );
  });
}

async function fetchSupabaseEventsWithRelations(): Promise<EventWithRelations[]> {
  const supabase = await createServerSupabaseClient();

  const { data: eventsData, error: eventsError } = await supabase
    .from("events")
    .select(
      `
      id, organizer_id, title, slug, description, category_id, cover_image,
      location, venue, start_datetime, end_datetime, status, is_featured,
      created_at, updated_at,
      category:categories(id, name, slug, icon, description, created_at),
      organizer:profiles!events_organizer_id_fkey(id, full_name, avatar_url, organization_name, email),
      ticket_types(id, event_id, name, description, price, total_quantity, available_quantity, created_at)
    `
    );

  if (eventsError) {
    throw new ServiceError(
      `Failed to fetch events: ${eventsError.message}`,
      500
    );
  }

  const eventIds = (eventsData ?? []).map((e) => e.id as string);
  const bookingsCountMap = new Map<string, number>();

  if (eventIds.length > 0) {
    const { data: bookingsData } = await supabase
      .from("bookings")
      .select("event_id")
      .eq("status", "confirmed")
      .in("event_id", eventIds);

    for (const row of bookingsData ?? []) {
      const eventId = row.event_id as string;
      bookingsCountMap.set(eventId, (bookingsCountMap.get(eventId) ?? 0) + 1);
    }
  }

  return (eventsData ?? []).map((row) => {
    const rawCat = Array.isArray(row.category) ? row.category[0] : row.category;
    const rawOrg = Array.isArray(row.organizer)
      ? row.organizer[0]
      : row.organizer;
    const ticketTypes = Array.isArray(row.ticket_types)
      ? (row.ticket_types as TicketType[])
      : [];

    const baseEvent: EventRecord = {
      id: row.id as string,
      organizer_id: row.organizer_id as string,
      title: row.title as string,
      slug: row.slug as string,
      description: row.description as string,
      category_id: row.category_id as string,
      cover_image: (row.cover_image as string | null) ?? null,
      location: row.location as string,
      venue: row.venue as string,
      start_datetime: row.start_datetime as string,
      end_datetime: row.end_datetime as string,
      status: row.status as EventStatus,
      is_featured: Boolean(row.is_featured),
      created_at: row.created_at as string,
      updated_at: row.updated_at as string | undefined,
    };

    return computeEventMetrics(
      baseEvent,
      (rawCat as Category | null) ?? null,
      toSafeOrganizer(rawOrg as Partial<Profile> | null),
      ticketTypes,
      bookingsCountMap.get(baseEvent.id) ?? 0
    );
  });
}

/**
 * Lists events with rich filtering, sorting, visibility enforcement, and computed ticket/booking metrics.
 */
export async function listEvents(
  filters: EventFilterParams = {},
  actor?: Profile | null
): Promise<EventWithRelations[]> {
  if (getDbMode() === "supabase") {
    const allEvents = await fetchSupabaseEventsWithRelations();
    return applyEventFiltersAndSort(allEvents, filters, actor);
  }

  const db = getLocalDatabase();
  const rows = db
    .prepare(
      `SELECT id, organizer_id, title, slug, description, category_id, cover_image,
              location, venue, start_datetime, end_datetime, status, is_featured,
              created_at, updated_at
       FROM events`
    )
    .all<SqliteEventRow>();

  const hydrated = hydrateLocalEvents(rows);
  return applyEventFiltersAndSort(hydrated, filters, actor);
}

/**
 * Fetches a single event by slug or UUID along with category, organizer, ticket types, and reviews.
 * Respects draft/cancelled visibility rules.
 */
export async function getEventBySlugOrId(
  slugOrId: string,
  actor?: Profile | null
): Promise<EventDetail | null> {
  const key = slugOrId?.trim();
  if (!key) return null;

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        key
      );

    let query = supabase
      .from("events")
      .select(
        `
        id, organizer_id, title, slug, description, category_id, cover_image,
        location, venue, start_datetime, end_datetime, status, is_featured,
        created_at, updated_at,
        category:categories(id, name, slug, icon, description, created_at),
        organizer:profiles!events_organizer_id_fkey(id, full_name, avatar_url, organization_name, email),
        ticket_types(id, event_id, name, description, price, total_quantity, available_quantity, created_at)
      `
      )
      .limit(1);

    query = isUuid ? query.eq("id", key) : query.eq("slug", key);

    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new ServiceError(`Failed to fetch event: ${error.message}`, 500);
    }
    if (!data) return null;

    const baseEvent: EventRecord = {
      id: data.id as string,
      organizer_id: data.organizer_id as string,
      title: data.title as string,
      slug: data.slug as string,
      description: data.description as string,
      category_id: data.category_id as string,
      cover_image: (data.cover_image as string | null) ?? null,
      location: data.location as string,
      venue: data.venue as string,
      start_datetime: data.start_datetime as string,
      end_datetime: data.end_datetime as string,
      status: data.status as EventStatus,
      is_featured: Boolean(data.is_featured),
      created_at: data.created_at as string,
      updated_at: data.updated_at as string | undefined,
    };

    if (!canViewEvent(baseEvent, actor)) {
      return null;
    }

    const { count: bookingsCount } = await supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("event_id", baseEvent.id)
      .eq("status", "confirmed");

    const { data: reviewRows } = await supabase
      .from("event_reviews")
      .select(
        `
        id, event_id, user_id, rating, comment, created_at,
        user:profiles!event_reviews_user_id_fkey(id, full_name, avatar_url)
      `
      )
      .eq("event_id", baseEvent.id)
      .order("created_at", { ascending: false });

    const reviews: EventReview[] = (reviewRows ?? []).map((r) => {
      const reviewer = Array.isArray(r.user) ? r.user[0] : r.user;
      return {
        id: r.id as string,
        event_id: r.event_id as string,
        user_id: r.user_id as string,
        rating: Number(r.rating),
        comment: (r.comment as string | null) ?? null,
        created_at: r.created_at as string,
        user: reviewer
          ? {
              id: (reviewer as Profile).id,
              full_name: (reviewer as Profile).full_name,
              avatar_url: (reviewer as Profile).avatar_url ?? null,
            }
          : undefined,
      };
    });

    const rawCat = Array.isArray(data.category) ? data.category[0] : data.category;
    const rawOrg = Array.isArray(data.organizer)
      ? data.organizer[0]
      : data.organizer;
    const ticketTypes = Array.isArray(data.ticket_types)
      ? (data.ticket_types as TicketType[])
      : [];

    const hydrated = computeEventMetrics(
      baseEvent,
      (rawCat as Category | null) ?? null,
      toSafeOrganizer(rawOrg as Partial<Profile> | null),
      ticketTypes,
      bookingsCount ?? 0
    );

    const avgRating =
      reviews.length > 0
        ? Math.round(
            (reviews.reduce((sum, rev) => sum + rev.rating, 0) /
              reviews.length) *
              10
          ) / 10
        : null;

    return {
      ...hydrated,
      reviews,
      event_reviews: reviews,
      average_rating: avgRating,
      reviews_count: reviews.length,
    };
  }

  const db = getLocalDatabase();
  const row = db
    .prepare(
      `SELECT id, organizer_id, title, slug, description, category_id, cover_image,
              location, venue, start_datetime, end_datetime, status, is_featured,
              created_at, updated_at
       FROM events
       WHERE id = ? OR slug = ?
       LIMIT 1`
    )
    .get<SqliteEventRow>(key, key);

  if (!row) return null;

  const eventRecord: EventRecord = {
    ...row,
    is_featured: Boolean(row.is_featured),
  };

  if (!canViewEvent(eventRecord, actor)) {
    return null;
  }

  const [hydrated] = hydrateLocalEvents([row]);

  const rawReviews = db
    .prepare(
      `SELECT r.id, r.event_id, r.user_id, r.rating, r.comment, r.created_at,
              p.full_name AS user_full_name, p.avatar_url AS user_avatar_url
       FROM event_reviews r
       LEFT JOIN profiles p ON p.id = r.user_id
       WHERE r.event_id = ?
       ORDER BY r.created_at DESC`
    )
    .all<{
      id: string;
      event_id: string;
      user_id: string;
      rating: number;
      comment: string | null;
      created_at: string;
      user_full_name: string | null;
      user_avatar_url: string | null;
    }>(row.id);

  const reviews: EventReview[] = rawReviews.map((r) => ({
    id: r.id,
    event_id: r.event_id,
    user_id: r.user_id,
    rating: Number(r.rating),
    comment: r.comment,
    created_at: r.created_at,
    user: {
      id: r.user_id,
      full_name: r.user_full_name ?? "Attendee",
      avatar_url: r.user_avatar_url,
    },
  }));

  const avgRating =
    reviews.length > 0
      ? Math.round(
          (reviews.reduce((sum, rev) => sum + rev.rating, 0) / reviews.length) *
            10
        ) / 10
      : null;

  return {
    ...hydrated,
    reviews,
    event_reviews: reviews,
    average_rating: avgRating,
    reviews_count: reviews.length,
  };
}

/**
 * Creates a new event and initial ticket tiers atomically.
 * Restricted to organizers and admins.
 */
export async function createEvent(
  input: CreateEventInput,
  actor: Profile
): Promise<EventWithRelations> {
  requireEventCreator(actor);

  const title = input.title?.trim();
  const location = input.location?.trim();
  const venue = input.venue?.trim();
  const categoryId = input.category_id?.trim();

  if (!title || title.length < 3) {
    throw new ServiceError("Event title must be at least 3 characters", 400);
  }
  if (!location) {
    throw new ServiceError("Event location is required", 400);
  }
  if (!venue) {
    throw new ServiceError("Event venue is required", 400);
  }
  if (!categoryId) {
    throw new ServiceError("Event category_id is required", 400);
  }

  validateDatetimeRange(input.start_datetime, input.end_datetime);

  const status: EventStatus = input.status ?? "draft";
  if (!VALID_EVENT_STATUSES.includes(status)) {
    throw new ServiceError("Invalid event status", 400);
  }

  const normalizedTickets = (input.ticket_types ?? []).map(validateTicketInput);

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();

    const { data: catExists } = await supabase
      .from("categories")
      .select("id")
      .eq("id", categoryId)
      .maybeSingle();

    if (!catExists) {
      throw new ServiceError("Selected category does not exist", 400);
    }

    const slug = await generateUniqueSupabaseSlug(input.slug?.trim() || title);

    const { data: insertedEvent, error: insertError } = await supabase
      .from("events")
      .insert({
        organizer_id: actor.id,
        title,
        slug,
        description: input.description?.trim() ?? "",
        category_id: categoryId,
        cover_image: input.cover_image?.trim() || null,
        location,
        venue,
        start_datetime: input.start_datetime,
        end_datetime: input.end_datetime,
        status,
        is_featured: Boolean(input.is_featured),
      })
      .select("id")
      .single<{ id: string }>();

    if (insertError || !insertedEvent) {
      throw new ServiceError(
        insertError?.message || "Failed to create event",
        500
      );
    }

    if (normalizedTickets.length > 0) {
      const { error: ticketError } = await supabase
        .from("ticket_types")
        .insert(
          normalizedTickets.map((t) => ({
            event_id: insertedEvent.id,
            name: t.name,
            description: t.description,
            price: t.price,
            total_quantity: t.total_quantity,
            available_quantity: t.available_quantity,
          }))
        );

      if (ticketError) {
        await supabase.from("events").delete().eq("id", insertedEvent.id);
        throw new ServiceError(
          `Failed to create ticket types: ${ticketError.message}`,
          500
        );
      }
    }

    const detail = await getEventBySlugOrId(insertedEvent.id, actor);
    if (!detail) {
      throw new ServiceError("Created event could not be retrieved", 500);
    }
    return detail;
  }

  const db = getLocalDatabase();
  const catExists = db
    .prepare("SELECT id FROM categories WHERE id = ?")
    .get<{ id: string }>(categoryId);
  if (!catExists) {
    throw new ServiceError("Selected category does not exist", 400);
  }

  const slug = await generateUniqueLocalSlug(input.slug?.trim() || title);
  const eventId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  runInLocalTransaction((tx) => {
    tx.prepare(
      `INSERT INTO events (
        id, organizer_id, title, slug, description, category_id, cover_image,
        location, venue, start_datetime, end_datetime, status, is_featured,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      eventId,
      actor.id,
      title,
      slug,
      input.description?.trim() ?? "",
      categoryId,
      input.cover_image?.trim() || null,
      location,
      venue,
      input.start_datetime,
      input.end_datetime,
      status,
      input.is_featured ? 1 : 0,
      nowIso,
      nowIso
    );

    const insertTicket = tx.prepare(
      `INSERT INTO ticket_types (
        id, event_id, name, description, price, total_quantity, available_quantity, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const ticket of normalizedTickets) {
      insertTicket.run(
        crypto.randomUUID(),
        eventId,
        ticket.name,
        ticket.description,
        ticket.price,
        ticket.total_quantity,
        ticket.available_quantity,
        nowIso
      );
    }
  }, db);

  const detail = await getEventBySlugOrId(eventId, actor);
  if (!detail) {
    throw new ServiceError("Created event could not be retrieved", 500);
  }
  return detail;
}

/**
 * Updates an existing event after verifying ownership or admin privileges.
 */
export async function updateEvent(
  id: string,
  input: UpdateEventInput,
  actor: Profile
): Promise<EventWithRelations> {
  const eventId = id?.trim();
  if (!eventId) {
    throw new ServiceError("Event id is required", 400);
  }

  if (input.status !== undefined && !VALID_EVENT_STATUSES.includes(input.status)) {
    throw new ServiceError("Invalid event status", 400);
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: existing, error: fetchError } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle<EventRecord>();

    if (fetchError) {
      throw new ServiceError(fetchError.message, 500);
    }
    if (!existing) {
      throw new ServiceError("Event not found", 404);
    }

    requireEventOwnerOrAdmin(existing, actor);

    const mergedStart = input.start_datetime ?? existing.start_datetime;
    const mergedEnd = input.end_datetime ?? existing.end_datetime;
    validateDatetimeRange(mergedStart, mergedEnd);

    if (input.category_id) {
      const { data: cat } = await supabase
        .from("categories")
        .select("id")
        .eq("id", input.category_id)
        .maybeSingle();
      if (!cat) {
        throw new ServiceError("Selected category does not exist", 400);
      }
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle || nextTitle.length < 3) {
      throw new ServiceError("Event title must be at least 3 characters", 400);
    }

    const nextSlug = input.slug
      ? await generateUniqueSupabaseSlug(input.slug, eventId)
      : existing.slug;

    const { error: updateError } = await supabase
      .from("events")
      .update({
        title: nextTitle,
        slug: nextSlug,
        description:
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
        category_id: input.category_id ?? existing.category_id,
        cover_image:
          input.cover_image !== undefined
            ? input.cover_image?.trim() || null
            : existing.cover_image,
        location:
          input.location !== undefined
            ? input.location.trim()
            : existing.location,
        venue:
          input.venue !== undefined ? input.venue.trim() : existing.venue,
        start_datetime: mergedStart,
        end_datetime: mergedEnd,
        status: input.status ?? existing.status,
        is_featured:
          input.is_featured !== undefined
            ? Boolean(input.is_featured)
            : existing.is_featured,
      })
      .eq("id", eventId);

    if (updateError) {
      throw new ServiceError(updateError.message, 500);
    }

    const updated = await getEventBySlugOrId(eventId, actor);
    if (!updated) {
      throw new ServiceError("Updated event could not be retrieved", 500);
    }
    return updated;
  }

  const db = getLocalDatabase();
  const existing = db
    .prepare("SELECT * FROM events WHERE id = ?")
    .get<SqliteEventRow>(eventId);

  if (!existing) {
    throw new ServiceError("Event not found", 404);
  }

  requireEventOwnerOrAdmin(existing, actor);

  const mergedStart = input.start_datetime ?? existing.start_datetime;
  const mergedEnd = input.end_datetime ?? existing.end_datetime;
  validateDatetimeRange(mergedStart, mergedEnd);

  const nextCategoryId = input.category_id?.trim() ?? existing.category_id;
  if (input.category_id !== undefined) {
    const cat = db
      .prepare("SELECT id FROM categories WHERE id = ?")
      .get<{ id: string }>(nextCategoryId);
    if (!cat) {
      throw new ServiceError("Selected category does not exist", 400);
    }
  }

  const nextTitle =
    input.title !== undefined ? input.title.trim() : existing.title;
  if (!nextTitle || nextTitle.length < 3) {
    throw new ServiceError("Event title must be at least 3 characters", 400);
  }

  const nextLocation =
    input.location !== undefined ? input.location.trim() : existing.location;
  const nextVenue =
    input.venue !== undefined ? input.venue.trim() : existing.venue;
  if (!nextLocation || !nextVenue) {
    throw new ServiceError("Event location and venue cannot be empty", 400);
  }

  const nextSlug = input.slug
    ? await generateUniqueLocalSlug(input.slug, eventId)
    : existing.slug;
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE events
     SET title = ?,
         slug = ?,
         description = ?,
         category_id = ?,
         cover_image = ?,
         location = ?,
         venue = ?,
         start_datetime = ?,
         end_datetime = ?,
         status = ?,
         is_featured = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(
    nextTitle,
    nextSlug,
    input.description !== undefined
      ? input.description.trim()
      : existing.description,
    nextCategoryId,
    input.cover_image !== undefined
      ? input.cover_image?.trim() || null
      : existing.cover_image,
    nextLocation,
    nextVenue,
    mergedStart,
    mergedEnd,
    input.status ?? existing.status,
    input.is_featured !== undefined
      ? input.is_featured
        ? 1
        : 0
      : existing.is_featured
        ? 1
        : 0,
    nowIso,
    eventId
  );

  const updated = await getEventBySlugOrId(eventId, actor);
  if (!updated) {
    throw new ServiceError("Updated event could not be retrieved", 500);
  }
  return updated;
}

/**
 * Deletes an event (owner or admin) if it has no associated bookings.
 */
export async function deleteEvent(
  id: string,
  actor: Profile
): Promise<{ deleted: true; id: string }> {
  const eventId = id?.trim();
  if (!eventId) {
    throw new ServiceError("Event id is required", 400);
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: existing, error: fetchError } = await supabase
      .from("events")
      .select("id, organizer_id")
      .eq("id", eventId)
      .maybeSingle<{ id: string; organizer_id: string }>();

    if (fetchError) {
      throw new ServiceError(fetchError.message, 500);
    }
    if (!existing) {
      throw new ServiceError("Event not found", 404);
    }

    requireEventOwnerOrAdmin(existing, actor);

    const { count: bookingsCount, error: countError } = await supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId);

    if (countError) {
      throw new ServiceError(countError.message, 500);
    }
    if ((bookingsCount ?? 0) > 0) {
      throw new ServiceError(
        "Cannot delete an event with existing bookings. Cancel the event instead.",
        409
      );
    }

    const { error: deleteError } = await supabase
      .from("events")
      .delete()
      .eq("id", eventId);

    if (deleteError) {
      throw new ServiceError(deleteError.message, 500);
    }

    return { deleted: true, id: eventId };
  }

  const db = getLocalDatabase();
  const existing = db
    .prepare("SELECT id, organizer_id FROM events WHERE id = ?")
    .get<{ id: string; organizer_id: string }>(eventId);

  if (!existing) {
    throw new ServiceError("Event not found", 404);
  }

  requireEventOwnerOrAdmin(existing, actor);

  const bookingsRow = db
    .prepare("SELECT COUNT(*) AS count FROM bookings WHERE event_id = ?")
    .get<{ count: number }>(eventId);

  if (Number(bookingsRow?.count ?? 0) > 0) {
    throw new ServiceError(
      "Cannot delete an event with existing bookings. Cancel the event instead.",
      409
    );
  }

  db.prepare("DELETE FROM events WHERE id = ?").run(eventId);
  return { deleted: true, id: eventId };
}

/**
 * Creates or updates a ticket tier for an event (owner or admin only).
 * Enforces price >= 0, total_quantity > 0, and 0 <= available_quantity <= total_quantity.
 */
export async function upsertTicketType(
  eventId: string,
  ticketInput: TicketTypeInput,
  actor: Profile
): Promise<TicketType> {
  const cleanEventId = eventId?.trim();
  if (!cleanEventId) {
    throw new ServiceError("Event id is required", 400);
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("id, organizer_id")
      .eq("id", cleanEventId)
      .maybeSingle<{ id: string; organizer_id: string }>();

    if (eventError) {
      throw new ServiceError(eventError.message, 500);
    }
    if (!event) {
      throw new ServiceError("Event not found", 404);
    }

    requireEventOwnerOrAdmin(event, actor);

    if (ticketInput.id) {
      const { data: existingTicket, error: ticketFetchError } = await supabase
        .from("ticket_types")
        .select("*")
        .eq("id", ticketInput.id)
        .eq("event_id", cleanEventId)
        .maybeSingle<TicketType>();

      if (ticketFetchError) {
        throw new ServiceError(ticketFetchError.message, 500);
      }
      if (!existingTicket) {
        throw new ServiceError("Ticket type not found for this event", 404);
      }

      const soldCount =
        Number(existingTicket.total_quantity) -
        Number(existingTicket.available_quantity);
      const nextTotal = Number(ticketInput.total_quantity);
      if (!Number.isInteger(nextTotal) || nextTotal <= 0) {
        throw new ServiceError("total_quantity must be a positive integer", 400);
      }
      if (ticketInput.available_quantity === undefined && nextTotal < soldCount) {
        throw new ServiceError(
          `Cannot reduce total_quantity below already booked tickets (${soldCount})`,
          409
        );
      }

      const computedAvailable =
        ticketInput.available_quantity !== undefined
          ? Number(ticketInput.available_quantity)
          : Math.max(0, nextTotal - soldCount);

      const validated = validateTicketInput({
        ...ticketInput,
        total_quantity: nextTotal,
        available_quantity: computedAvailable,
      });

      const { data: updated, error: updateError } = await supabase
        .from("ticket_types")
        .update({
          name: validated.name,
          description: validated.description,
          price: validated.price,
          total_quantity: validated.total_quantity,
          available_quantity: validated.available_quantity,
        })
        .eq("id", ticketInput.id)
        .select("*")
        .single<TicketType>();

      if (updateError || !updated) {
        throw new ServiceError(
          updateError?.message || "Failed to update ticket type",
          500
        );
      }
      return updated;
    }

    const validated = validateTicketInput(ticketInput);
    const { data: inserted, error: insertError } = await supabase
      .from("ticket_types")
      .insert({
        event_id: cleanEventId,
        name: validated.name,
        description: validated.description,
        price: validated.price,
        total_quantity: validated.total_quantity,
        available_quantity: validated.available_quantity,
      })
      .select("*")
      .single<TicketType>();

    if (insertError || !inserted) {
      throw new ServiceError(
        insertError?.message || "Failed to create ticket type",
        500
      );
    }
    return inserted;
  }

  const db = getLocalDatabase();
  const event = db
    .prepare("SELECT id, organizer_id FROM events WHERE id = ?")
    .get<{ id: string; organizer_id: string }>(cleanEventId);

  if (!event) {
    throw new ServiceError("Event not found", 404);
  }

  requireEventOwnerOrAdmin(event, actor);

  if (ticketInput.id) {
    const existingTicket = db
      .prepare("SELECT * FROM ticket_types WHERE id = ? AND event_id = ?")
      .get<TicketType>(ticketInput.id, cleanEventId);

    if (!existingTicket) {
      throw new ServiceError("Ticket type not found for this event", 404);
    }

    const soldCount =
      Number(existingTicket.total_quantity) -
      Number(existingTicket.available_quantity);
    const nextTotal = Number(ticketInput.total_quantity);
    if (!Number.isInteger(nextTotal) || nextTotal <= 0) {
      throw new ServiceError("total_quantity must be a positive integer", 400);
    }
    if (ticketInput.available_quantity === undefined && nextTotal < soldCount) {
      throw new ServiceError(
        `Cannot reduce total_quantity below already booked tickets (${soldCount})`,
        409
      );
    }

    const computedAvailable =
      ticketInput.available_quantity !== undefined
        ? Number(ticketInput.available_quantity)
        : Math.max(0, nextTotal - soldCount);

    const validated = validateTicketInput({
      ...ticketInput,
      total_quantity: nextTotal,
      available_quantity: computedAvailable,
    });

    db.prepare(
      `UPDATE ticket_types
       SET name = ?, description = ?, price = ?, total_quantity = ?, available_quantity = ?
       WHERE id = ? AND event_id = ?`
    ).run(
      validated.name,
      validated.description,
      validated.price,
      validated.total_quantity,
      validated.available_quantity,
      ticketInput.id,
      cleanEventId
    );

    const updated = db
      .prepare("SELECT * FROM ticket_types WHERE id = ?")
      .get<TicketType>(ticketInput.id);

    if (!updated) {
      throw new ServiceError("Failed to read updated ticket type", 500);
    }
    return updated;
  }

  const validated = validateTicketInput(ticketInput);
  const ticketId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO ticket_types (
      id, event_id, name, description, price, total_quantity, available_quantity, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    ticketId,
    cleanEventId,
    validated.name,
    validated.description,
    validated.price,
    validated.total_quantity,
    validated.available_quantity,
    nowIso
  );

  const inserted = db
    .prepare("SELECT * FROM ticket_types WHERE id = ?")
    .get<TicketType>(ticketId);

  if (!inserted) {
    throw new ServiceError("Failed to read created ticket type", 500);
  }
  return inserted;
}
