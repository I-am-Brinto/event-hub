export type UserRole = "attendee" | "organizer" | "admin";

export type EventStatus = "draft" | "published" | "cancelled" | "completed";

export type BookingStatus = "pending" | "confirmed" | "cancelled";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  bio: string | null;
  organization_name: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  description: string | null;
  created_at: string;
}

export interface TicketType {
  id: string;
  event_id: string;
  name: string;
  description: string | null;
  price: number;
  total_quantity: number;
  available_quantity: number;
  created_at: string;
}

export interface EventRecord {
  id: string;
  organizer_id: string;
  title: string;
  slug: string;
  description: string;
  category_id: string;
  cover_image: string | null;
  location: string;
  venue: string;
  start_datetime: string;
  end_datetime: string;
  status: EventStatus;
  is_featured: boolean;
  created_at: string;
  updated_at?: string;
}

export interface EventWithRelations extends EventRecord {
  category?: Category | null;
  organizer?: Pick<Profile, "id" | "full_name" | "avatar_url" | "organization_name" | "email"> | null;
  ticket_types: TicketType[];
  min_price?: number;
  total_capacity?: number;
  total_available?: number;
  bookings_count?: number;
}

export interface BookingRecord {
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
}

export interface BookingWithDetails extends BookingRecord {
  event?: Pick<
    EventRecord,
    "id" | "title" | "slug" | "cover_image" | "location" | "venue" | "start_datetime" | "end_datetime" | "status"
  > & {
    category?: Pick<Category, "id" | "name" | "slug"> | null;
  };
  ticket_type?: Pick<TicketType, "id" | "name" | "price">;
  user?: Pick<Profile, "id" | "full_name" | "email" | "avatar_url">;
}

export interface EventReview {
  id: string;
  event_id: string;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  user?: Pick<Profile, "id" | "full_name" | "avatar_url">;
}

export interface MonthlyRevenuePoint {
  month: string;
  revenue: number;
  bookings: number;
}

export interface CategoryDistributionPoint {
  categoryId: string;
  name: string;
  slug: string;
  eventsCount: number;
  bookingsCount: number;
  sharePercent: number;
}

export interface TicketDistribution {
  totalTickets: number;
  soldTickets: number;
  reservedOrBookedRatio: number;
  availableTickets: number;
  soldOutEventsCount: number;
}

export interface DashboardAnalytics {
  mode: "supabase" | "local-sqlite";
  role: UserRole;
  kpis: {
    primaryLabel: string;
    primaryValue: number;
    secondaryLabel: string;
    secondaryValue: number;
    tertiaryLabel: string;
    tertiaryValue: number;
    totalRevenue: number;
    totalUsers?: number;
  };
  ticketDistribution: TicketDistribution;
  monthlyRevenue: MonthlyRevenuePoint[];
  popularCategories: CategoryDistributionPoint[];
}

export interface EventFilterParams {
  q?: string;
  category?: string;
  location?: string;
  date?: string; // "upcoming" | "this_week" | "this_month" | YYYY-MM-DD
  price?: "all" | "free" | "paid" | "under_50";
  sort?: "upcoming" | "popular" | "price_asc" | "price_desc";
  status?: EventStatus | "all";
  organizerId?: string;
  featured?: boolean;
  limit?: number;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}
