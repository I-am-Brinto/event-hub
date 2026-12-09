import type {
  BookingRecord,
  Category,
  CategoryDistributionPoint,
  DashboardAnalytics,
  EventRecord,
  MonthlyRevenuePoint,
  Profile,
  TicketDistribution,
  TicketType,
} from "@/types";
import { getDbMode, getLocalDatabase } from "@/lib/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ServiceError } from "./errors";

export { ServiceError };

interface AnalyticsSourceData {
  mode: "supabase" | "local-sqlite";
  categories: Category[];
  events: EventRecord[];
  ticketTypes: TicketType[];
  bookings: BookingRecord[];
  totalUsers?: number;
}

const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function buildMonthBuckets(rangeMonths: number): {
  key: string;
  label: string;
  revenue: number;
  bookings: number;
}[] {
  const safeRange = Math.max(1, Math.min(24, Math.floor(rangeMonths)));
  const now = new Date();
  const buckets: {
    key: string;
    label: string;
    revenue: number;
    bookings: number;
  }[] = [];

  for (let offset = safeRange - 1; offset >= 0; offset -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)
    );
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    buckets.push({
      key: `${year}-${month}`,
      label: MONTH_FORMATTER.format(d),
      revenue: 0,
      bookings: 0,
    });
  }

  return buckets;
}

function computeMonthlyRevenue(
  confirmedBookings: BookingRecord[],
  rangeMonths: number
): MonthlyRevenuePoint[] {
  const buckets = buildMonthBuckets(rangeMonths);
  const bucketMap = new Map(buckets.map((b) => [b.key, b]));

  for (const booking of confirmedBookings) {
    const monthKey = booking.created_at.slice(0, 7);
    const bucket = bucketMap.get(monthKey);
    if (!bucket) continue;
    bucket.revenue =
      Math.round((bucket.revenue + Number(booking.total_amount)) * 100) / 100;
    bucket.bookings += 1;
  }

  return buckets.map(({ label, revenue, bookings }) => ({
    month: label,
    revenue,
    bookings,
  }));
}

function computePopularCategories(
  categories: Category[],
  scopedEvents: EventRecord[],
  confirmedBookings: BookingRecord[]
): CategoryDistributionPoint[] {
  const eventToCategory = new Map(
    scopedEvents.map((e) => [e.id, e.category_id])
  );

  const eventCounts = new Map<string, number>();
  for (const ev of scopedEvents) {
    eventCounts.set(ev.category_id, (eventCounts.get(ev.category_id) ?? 0) + 1);
  }

  const bookingCounts = new Map<string, number>();
  for (const b of confirmedBookings) {
    const categoryId = eventToCategory.get(b.event_id);
    if (!categoryId) continue;
    bookingCounts.set(categoryId, (bookingCounts.get(categoryId) ?? 0) + 1);
  }

  const totalBookings = Array.from(bookingCounts.values()).reduce(
    (sum, v) => sum + v,
    0
  );
  const totalEvents = Array.from(eventCounts.values()).reduce(
    (sum, v) => sum + v,
    0
  );

  const points: CategoryDistributionPoint[] = [];

  for (const category of categories) {
    const eventsCount = eventCounts.get(category.id) ?? 0;
    const bookingsCount = bookingCounts.get(category.id) ?? 0;

    if (eventsCount === 0 && bookingsCount === 0) {
      continue;
    }

    const sharePercent =
      totalBookings > 0
        ? Math.round((bookingsCount / totalBookings) * 1000) / 10
        : totalEvents > 0
          ? Math.round((eventsCount / totalEvents) * 1000) / 10
          : 0;

    points.push({
      categoryId: category.id,
      name: category.name,
      slug: category.slug,
      eventsCount,
      bookingsCount,
      sharePercent,
    });
  }

  points.sort((a, b) => {
    if (b.bookingsCount !== a.bookingsCount) {
      return b.bookingsCount - a.bookingsCount;
    }
    if (b.eventsCount !== a.eventsCount) {
      return b.eventsCount - a.eventsCount;
    }
    return a.name.localeCompare(b.name);
  });

  return points;
}

function computeAnalyticsFromRecords(
  actor: Profile,
  source: AnalyticsSourceData,
  rangeMonths: number
): DashboardAnalytics {
  const nowMs = Date.now();
  const ticketsByEvent = new Map<string, TicketType[]>();
  for (const ticket of source.ticketTypes) {
    const list = ticketsByEvent.get(ticket.event_id) ?? [];
    list.push(ticket);
    ticketsByEvent.set(ticket.event_id, list);
  }

  const eventMap = new Map(source.events.map((e) => [e.id, e]));

  if (actor.role === "attendee") {
    const myBookings = source.bookings.filter((b) => b.user_id === actor.id);
    const confirmedBookings = myBookings.filter((b) => b.status === "confirmed");
    const cancelledBookings = myBookings.filter((b) => b.status === "cancelled");

    const upcomingEventIds = new Set<string>();
    const bookedEventIds = new Set<string>();
    let confirmedTickets = 0;
    let totalSpend = 0;

    for (const b of confirmedBookings) {
      confirmedTickets += Number(b.quantity);
      totalSpend += Number(b.total_amount);
      bookedEventIds.add(b.event_id);

      const ev = eventMap.get(b.event_id);
      if (
        ev &&
        ev.status === "published" &&
        new Date(ev.end_datetime).getTime() >= nowMs
      ) {
        upcomingEventIds.add(ev.id);
      }
    }

    const cancelledTickets = cancelledBookings.reduce(
      (sum, b) => sum + Number(b.quantity),
      0
    );
    const totalTickets = confirmedTickets + cancelledTickets;

    let soldOutEventsCount = 0;
    for (const eventId of bookedEventIds) {
      const ev = eventMap.get(eventId);
      const tiers = ticketsByEvent.get(eventId) ?? [];
      if (
        ev?.status === "published" &&
        tiers.length > 0 &&
        tiers.every((t) => Number(t.available_quantity) === 0)
      ) {
        soldOutEventsCount += 1;
      }
    }

    const scopedEvents = source.events.filter((e) => bookedEventIds.has(e.id));

    return {
      mode: source.mode,
      role: actor.role,
      kpis: {
        primaryLabel: "Upcoming Events",
        primaryValue: upcomingEventIds.size,
        secondaryLabel: "Confirmed Bookings",
        secondaryValue: confirmedBookings.length,
        tertiaryLabel: "Tickets Purchased",
        tertiaryValue: confirmedTickets,
        totalRevenue: Math.round(totalSpend * 100) / 100,
      },
      ticketDistribution: {
        totalTickets,
        soldTickets: confirmedTickets,
        reservedOrBookedRatio:
          totalTickets > 0
            ? Math.round((confirmedTickets / totalTickets) * 1000) / 10
            : 0,
        availableTickets: cancelledTickets,
        soldOutEventsCount,
      },
      monthlyRevenue: computeMonthlyRevenue(confirmedBookings, rangeMonths),
      popularCategories: computePopularCategories(
        source.categories,
        scopedEvents,
        confirmedBookings
      ),
    };
  }

  // Organizer or Admin scope
  const scopedEvents =
    actor.role === "admin"
      ? source.events
      : source.events.filter((e) => e.organizer_id === actor.id);

  const scopedEventIds = new Set(scopedEvents.map((e) => e.id));
  const confirmedBookings = source.bookings.filter(
    (b) => b.status === "confirmed" && scopedEventIds.has(b.event_id)
  );

  const ticketsSold = confirmedBookings.reduce(
    (sum, b) => sum + Number(b.quantity),
    0
  );
  const totalRevenue =
    Math.round(
      confirmedBookings.reduce((sum, b) => sum + Number(b.total_amount), 0) *
        100
    ) / 100;

  const inventoryEvents = scopedEvents.filter(
    (e) => e.status === "published" || e.status === "completed"
  );

  let totalTickets = 0;
  let availableTickets = 0;
  let soldOutEventsCount = 0;

  for (const ev of inventoryEvents) {
    const tiers = ticketsByEvent.get(ev.id) ?? [];
    let eventAvailable = 0;
    for (const tier of tiers) {
      totalTickets += Number(tier.total_quantity);
      availableTickets += Number(tier.available_quantity);
      eventAvailable += Number(tier.available_quantity);
    }
    if (ev.status === "published" && tiers.length > 0 && eventAvailable === 0) {
      soldOutEventsCount += 1;
    }
  }

  const soldTickets = Math.max(0, totalTickets - availableTickets);
  const ticketDistribution: TicketDistribution = {
    totalTickets,
    soldTickets,
    reservedOrBookedRatio:
      totalTickets > 0
        ? Math.round((soldTickets / totalTickets) * 1000) / 10
        : 0,
    availableTickets,
    soldOutEventsCount,
  };

  return {
    mode: source.mode,
    role: actor.role,
    kpis: {
      primaryLabel: actor.role === "admin" ? "Total Events" : "My Events",
      primaryValue: scopedEvents.length,
      secondaryLabel: "Confirmed Bookings",
      secondaryValue: confirmedBookings.length,
      tertiaryLabel: "Tickets Sold",
      tertiaryValue: ticketsSold,
      totalRevenue,
      ...(actor.role === "admin" ? { totalUsers: source.totalUsers ?? 0 } : {}),
    },
    ticketDistribution,
    monthlyRevenue: computeMonthlyRevenue(confirmedBookings, rangeMonths),
    popularCategories: computePopularCategories(
      source.categories,
      scopedEvents,
      confirmedBookings
    ),
  };
}

/**
 * Computes real dashboard analytics (KPIs, ticket distribution, monthly revenue,
 * and category popularity) strictly from database records scoped to the actor.
 */
export async function getDashboardAnalytics(
  actor: Profile,
  rangeMonths = 6
): Promise<DashboardAnalytics> {
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();

    const [categoriesRes, eventsRes, ticketsRes, bookingsRes, usersCountRes] =
      await Promise.all([
        supabase
          .from("categories")
          .select("id, name, slug, icon, description, created_at"),
        actor.role === "organizer"
          ? supabase
              .from("events")
              .select("*")
              .eq("organizer_id", actor.id)
          : supabase.from("events").select("*"),
        supabase.from("ticket_types").select("*"),
        actor.role === "attendee"
          ? supabase.from("bookings").select("*").eq("user_id", actor.id)
          : supabase.from("bookings").select("*"),
        actor.role === "admin"
          ? supabase
              .from("profiles")
              .select("id", { count: "exact", head: true })
          : Promise.resolve({ count: null, error: null }),
      ]);

    if (categoriesRes.error) {
      throw new ServiceError(categoriesRes.error.message, 500);
    }
    if (eventsRes.error) {
      throw new ServiceError(eventsRes.error.message, 500);
    }
    if (ticketsRes.error) {
      throw new ServiceError(ticketsRes.error.message, 500);
    }
    if (bookingsRes.error) {
      throw new ServiceError(bookingsRes.error.message, 500);
    }

    const events = (eventsRes.data ?? []).map((e) => ({
      ...(e as EventRecord),
      is_featured: Boolean((e as { is_featured: boolean }).is_featured),
    }));

    return computeAnalyticsFromRecords(
      actor,
      {
        mode: "supabase",
        categories: (categoriesRes.data ?? []) as Category[],
        events,
        ticketTypes: (ticketsRes.data ?? []) as TicketType[],
        bookings: (bookingsRes.data ?? []) as BookingRecord[],
        totalUsers: usersCountRes.count ?? undefined,
      },
      rangeMonths
    );
  }

  const db = getLocalDatabase();

  const categories = db
    .prepare("SELECT id, name, slug, icon, description, created_at FROM categories")
    .all<Category>();

  const rawEvents = db
    .prepare("SELECT * FROM events")
    .all<Omit<EventRecord, "is_featured"> & { is_featured: number | boolean }>();
  const events: EventRecord[] = rawEvents.map((e) => ({
    ...e,
    is_featured: Boolean(e.is_featured),
  }));

  const ticketTypes = db
    .prepare("SELECT * FROM ticket_types")
    .all<TicketType>();

  const bookings = db
    .prepare("SELECT * FROM bookings")
    .all<BookingRecord>();

  let totalUsers: number | undefined;
  if (actor.role === "admin") {
    const userCountRow = db
      .prepare("SELECT COUNT(*) AS count FROM profiles")
      .get<{ count: number }>();
    totalUsers = Number(userCountRow?.count ?? 0);
  }

  return computeAnalyticsFromRecords(
    actor,
    {
      mode: "local-sqlite",
      categories,
      events,
      ticketTypes,
      bookings,
      totalUsers,
    },
    rangeMonths
  );
}
