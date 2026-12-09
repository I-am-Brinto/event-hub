import type { DatabaseSync } from "node:sqlite";
import type { BookingStatus, EventStatus, UserRole } from "@/types";
import { hashPassword } from "@/lib/auth/password";
import {
  getLocalDb,
  isDbEmpty,
  registerSeeder,
  runInLocalTransaction,
} from "@/lib/db/local-sqlite";

export const DEMO_PASSWORD = "DemoPass123!";

export const DEMO_USER_IDS = {
  attendee: "11111111-1111-4111-8111-111111111101",
  organizer1: "11111111-1111-4111-8111-111111111102",
  organizer2: "11111111-1111-4111-8111-111111111103",
  admin: "11111111-1111-4111-8111-111111111104",
  attendee2: "11111111-1111-4111-8111-111111111105",
  attendee3: "11111111-1111-4111-8111-111111111106",
} as const;

export const DEMO_CATEGORY_IDS = {
  music: "22222222-2222-4222-8222-222222222201",
  technology: "22222222-2222-4222-8222-222222222202",
  food: "22222222-2222-4222-8222-222222222203",
  sports: "22222222-2222-4222-8222-222222222204",
  art: "22222222-2222-4222-8222-222222222205",
  fashion: "22222222-2222-4222-8222-222222222206",
  business: "22222222-2222-4222-8222-222222222207",
  wellness: "22222222-2222-4222-8222-222222222208",
} as const;

interface SeedProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  bio: string;
  organization_name: string | null;
  created_at: string;
}

interface SeedCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string;
}

interface SeedTicketInput {
  id: string;
  name: string;
  description: string;
  price: number;
  total_quantity: number;
}

interface SeedEvent {
  id: string;
  organizer_id: string;
  title: string;
  slug: string;
  description: string;
  category_id: string;
  cover_image: string;
  location: string;
  venue: string;
  start_datetime: string;
  end_datetime: string;
  status: EventStatus;
  is_featured: boolean;
  created_at: string;
  tickets: SeedTicketInput[];
}

interface SeedBooking {
  id: string;
  user_id: string;
  event_id: string;
  ticket_type_id: string;
  quantity: number;
  booking_reference: string;
  status: BookingStatus;
  created_at: string;
}

interface SeedReview {
  id: string;
  event_id: string;
  user_id: string;
  rating: number;
  comment: string;
  created_at: string;
}

const SEED_PROFILES: SeedProfile[] = [
  {
    id: DEMO_USER_IDS.attendee,
    email: "attendee@eventhub.demo",
    full_name: "Maya Lin",
    avatar_url: null,
    role: "attendee",
    bio: "Live music enthusiast, tech conference regular, and weekend food market explorer.",
    organization_name: null,
    created_at: "2026-06-15T10:00:00.000Z",
  },
  {
    id: DEMO_USER_IDS.organizer1,
    email: "organizer@eventhub.demo",
    full_name: "Marcus Vance",
    avatar_url: null,
    role: "organizer",
    bio: "Producing large-scale concerts, tech summits, and founder showcases across North America.",
    organization_name: "Vance Live Productions",
    created_at: "2026-06-01T09:00:00.000Z",
  },
  {
    id: DEMO_USER_IDS.organizer2,
    email: "elena@eventhub.demo",
    full_name: "Elena Rostova",
    avatar_url: null,
    role: "organizer",
    bio: "Curator of immersive culinary nights, art biennales, fashion showcases, and mindful retreats.",
    organization_name: "Horizon Cultural Collective",
    created_at: "2026-06-05T11:30:00.000Z",
  },
  {
    id: DEMO_USER_IDS.admin,
    email: "admin@eventhub.demo",
    full_name: "Tife Becca",
    avatar_url: null,
    role: "admin",
    bio: "Platform operations lead and trust & safety administrator at EventHub.",
    organization_name: "EventHub Platform",
    created_at: "2026-05-20T08:00:00.000Z",
  },
  {
    id: DEMO_USER_IDS.attendee2,
    email: "jordan.reyes@eventhub.demo",
    full_name: "Jordan Reyes",
    avatar_url: null,
    role: "attendee",
    bio: "Product designer and marathon runner exploring creative gatherings.",
    organization_name: null,
    created_at: "2026-06-18T14:20:00.000Z",
  },
  {
    id: DEMO_USER_IDS.attendee3,
    email: "priya.nair@eventhub.demo",
    full_name: "Priya Nair",
    avatar_url: null,
    role: "attendee",
    bio: "Engineering manager attending systems forums, jazz nights, and culinary pop-ups.",
    organization_name: null,
    created_at: "2026-06-22T16:45:00.000Z",
  },
];

const SEED_CATEGORIES: SeedCategory[] = [
  {
    id: DEMO_CATEGORY_IDS.music,
    name: "Music",
    slug: "music",
    icon: "Music",
    description: "Concerts, indie festivals, intimate jazz nights, and live acoustic sessions.",
  },
  {
    id: DEMO_CATEGORY_IDS.technology,
    name: "Technology",
    slug: "technology",
    icon: "Cpu",
    description: "AI summits, developer conferences, open-source forums, and hardware showcases.",
  },
  {
    id: DEMO_CATEGORY_IDS.food,
    name: "Food & Culinary",
    slug: "food-culinary",
    icon: "Utensils",
    description: "Night markets, chef tasting menus, fermentation fairs, and pastry labs.",
  },
  {
    id: DEMO_CATEGORY_IDS.sports,
    name: "Sports",
    slug: "sports",
    icon: "Trophy",
    description: "City marathons, fitness expos, charity tournaments, and endurance challenges.",
  },
  {
    id: DEMO_CATEGORY_IDS.art,
    name: "Art & Culture",
    slug: "art-culture",
    icon: "Palette",
    description: "Digital art biennales, gallery openings, film retrospectives, and museum nights.",
  },
  {
    id: DEMO_CATEGORY_IDS.fashion,
    name: "Fashion",
    slug: "fashion",
    icon: "Sparkles",
    description: "Runway presentations, emerging designer pop-ups, and textile ateliers.",
  },
  {
    id: DEMO_CATEGORY_IDS.business,
    name: "Business & Startup",
    slug: "business-startup",
    icon: "Briefcase",
    description: "Founder demo days, venture forums, leadership roundtables, and creator summits.",
  },
  {
    id: DEMO_CATEGORY_IDS.wellness,
    name: "Wellness & Outdoor",
    slug: "wellness-outdoor",
    icon: "Sun",
    description: "Coastal trail retreats, soundbaths, breathwork mornings, and outdoor mindfulness.",
  },
];

const SEED_EVENTS: SeedEvent[] = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "Neon Skyline Indie Fest",
    slug: "neon-skyline-indie-fest",
    description:
      "Three open-air stages overlooking downtown Los Angeles featuring 14 touring synth-pop and indie rock acts, spatial light installations, and late-night vinyl DJ sets.",
    category_id: DEMO_CATEGORY_IDS.music,
    cover_image: "/images/events/event-1.svg",
    location: "Los Angeles, CA",
    venue: "Grand Park Skyline Amphitheater",
    start_datetime: "2026-12-12T18:00:00.000Z",
    end_datetime: "2026-12-12T23:30:00.000Z",
    status: "published",
    is_featured: true,
    created_at: "2026-07-02T10:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444401",
        name: "General Admission",
        description: "Full festival lawn and main stage access from doors open to encore.",
        price: 45,
        total_quantity: 220,
      },
      {
        id: "44444444-4444-4444-8444-444444444402",
        name: "Standard",
        description: "Priority entry lane plus dedicated shaded terrace viewing deck.",
        price: 85,
        total_quantity: 90,
      },
      {
        id: "44444444-4444-4444-8444-444444444403",
        name: "VIP",
        description: "Front-of-stage pit access, artist lounge hospitality, and commemorative poster.",
        price: 165,
        total_quantity: 40,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "NextGen AI & Cloud Summit 2026",
    slug: "nextgen-ai-cloud-summit-2026",
    description:
      "A full-day engineering summit covering production agent architectures, distributed inference systems, observability at scale, and live architecture reviews.",
    category_id: DEMO_CATEGORY_IDS.technology,
    cover_image: "/images/events/event-2.svg",
    location: "San Francisco, CA",
    venue: "Moscone West Innovation Hall",
    start_datetime: "2026-12-15T09:00:00.000Z",
    end_datetime: "2026-12-15T18:00:00.000Z",
    status: "published",
    is_featured: true,
    created_at: "2026-07-10T12:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444404",
        name: "General Admission",
        description: "Access to all keynote tracks, expo floor, and afternoon lightning talks.",
        price: 129,
        total_quantity: 260,
      },
      {
        id: "44444444-4444-4444-8444-444444444405",
        name: "Standard",
        description: "Includes hands-on workshop labs, lunch, and recorded session archive.",
        price: 219,
        total_quantity: 120,
      },
      {
        id: "44444444-4444-4444-8444-444444444406",
        name: "VIP",
        description: "Speaker dinner invitation, reserved front-row seating, and 1:1 office hours.",
        price: 399,
        total_quantity: 45,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Winter Night Market & Chef Showcase",
    slug: "winter-night-market-chef-showcase",
    description:
      "An indoor-outdoor culinary celebration in Brooklyn bringing together 28 regional chefs, wood-fired street kitchens, craft zero-proof pairings, and live acoustic sets.",
    category_id: DEMO_CATEGORY_IDS.food,
    cover_image: "/images/events/event-3.svg",
    location: "New York, NY",
    venue: "Brooklyn Navy Yard Dock 72",
    start_datetime: "2026-12-19T17:00:00.000Z",
    end_datetime: "2026-12-19T22:30:00.000Z",
    status: "published",
    is_featured: true,
    created_at: "2026-08-03T15:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444407",
        name: "General Admission",
        description: "Market entry with four chef tasting tokens and live music courtyard access.",
        price: 38,
        total_quantity: 180,
      },
      {
        id: "44444444-4444-4444-8444-444444444408",
        name: "VIP",
        description: "Early 4 PM chef preview hour, eight tasting tokens, and sommelier bar lounge.",
        price: 110,
        total_quantity: 60,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333304",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "Lakeshore Half Marathon & Recovery Expo",
    slug: "lakeshore-half-marathon-recovery-expo",
    description:
      "Scenic winter lakefront 21.1K and 5K run along Lake Michigan followed by a heated recovery village with sports physiotherapists, warm broths, and gear demos.",
    category_id: DEMO_CATEGORY_IDS.sports,
    cover_image: "/images/events/event-4.svg",
    location: "Chicago, IL",
    venue: "Grant Park Lakefront Pavilion",
    start_datetime: "2026-12-22T07:30:00.000Z",
    end_datetime: "2026-12-22T13:00:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-08-14T09:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444409",
        name: "General Admission",
        description: "5K Fun Run entry with chip timing, finisher medal, and recovery expo access.",
        price: 42,
        total_quantity: 150,
      },
      {
        id: "44444444-4444-4444-8444-444444444410",
        name: "Standard",
        description: "Half Marathon race bib, technical thermal pullover, and pace-group support.",
        price: 78,
        total_quantity: 160,
      },
      {
        id: "44444444-4444-4444-8444-444444444411",
        name: "VIP",
        description: "Heated indoor gear check, pre-race espresso bar, and post-race massage lounge.",
        price: 135,
        total_quantity: 35,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333305",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Luminous Digital Art & Projection Biennale",
    slug: "luminous-digital-art-projection-biennale",
    description:
      "Monumental architectural light projections, kinetic sculptures, and generative soundscapes curated across four industrial galleries in Toronto's Distillery District.",
    category_id: DEMO_CATEGORY_IDS.art,
    cover_image: "/images/events/event-5.svg",
    location: "Toronto, ON",
    venue: "Fermenting Cellar & Brickworks Gallery",
    start_datetime: "2027-01-09T11:00:00.000Z",
    end_datetime: "2027-01-09T20:00:00.000Z",
    status: "published",
    is_featured: true,
    created_at: "2026-09-04T13:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444412",
        name: "General Admission",
        description: "Timed entry to all four projection galleries and interactive sound rooms.",
        price: 32,
        total_quantity: 200,
      },
      {
        id: "44444444-4444-4444-8444-444444444413",
        name: "VIP",
        description: "Curator-led evening walkthrough, catalog book, and opening reception access.",
        price: 95,
        total_quantity: 50,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333306",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "Austin Founders & Venture Demo Day",
    slug: "austin-founders-venture-demo-day",
    description:
      "Twenty seed-stage startups pitch live to operators and investors alongside candid panels on bootstrapping, B2B go-to-market, and sustainable unit economics.",
    category_id: DEMO_CATEGORY_IDS.business,
    cover_image: "/images/events/event-6.svg",
    location: "Austin, TX",
    venue: "Capital Factory Atrium",
    start_datetime: "2027-01-16T10:00:00.000Z",
    end_datetime: "2027-01-16T17:30:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-09-19T11:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444414",
        name: "General Admission",
        description: "Complimentary community pass for students, builders, and indie founders.",
        price: 0,
        total_quantity: 120,
      },
      {
        id: "44444444-4444-4444-8444-444444444415",
        name: "Standard",
        description: "Full pitch stage access, networking lunch, and founder directory.",
        price: 65,
        total_quantity: 100,
      },
      {
        id: "44444444-4444-4444-8444-444444444416",
        name: "VIP",
        description: "Investor roundtable seating and private rooftop mixer.",
        price: 150,
        total_quantity: 30,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333307",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Emerald SoundBath & Coastal Trail Retreat",
    slug: "emerald-soundbath-coastal-trail-retreat",
    description:
      "Guided evergreen forest hike overlooking Puget Sound followed by an acoustic crystal-bowl soundbath, breathwork session, and herbal tea circle.",
    category_id: DEMO_CATEGORY_IDS.wellness,
    cover_image: "/images/events/event-7.svg",
    location: "Seattle, WA",
    venue: "Discovery Park Bluff Sanctuary",
    start_datetime: "2027-01-24T08:30:00.000Z",
    end_datetime: "2027-01-24T15:00:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-10-05T10:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444417",
        name: "General Admission",
        description: "Free community morning trail walk and guided outdoor breathwork.",
        price: 0,
        total_quantity: 80,
      },
      {
        id: "44444444-4444-4444-8444-444444444418",
        name: "Standard",
        description: "Full-day retreat including heated pavilion soundbath and botanical lunch.",
        price: 55,
        total_quantity: 60,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333308",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Miami Resort & Avant-Garde Runway Night",
    slug: "miami-resort-avant-garde-runway-night",
    description:
      "Twelve independent resortwear and sustainable textile labels present their 2027 capsule collections beside an open-air courtyard pool in Miami's Design District.",
    category_id: DEMO_CATEGORY_IDS.fashion,
    cover_image: "/images/events/event-8.svg",
    location: "Miami, FL",
    venue: "Moore Building Design Atrium",
    start_datetime: "2027-01-30T19:00:00.000Z",
    end_datetime: "2027-01-30T23:00:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-10-16T14:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444419",
        name: "General Admission",
        description: "Standing gallery viewing and designer showroom pop-up access.",
        price: 68,
        total_quantity: 140,
      },
      {
        id: "44444444-4444-4444-8444-444444444420",
        name: "VIP",
        description: "Front-row runway seating, backstage atelier preview, and champagne reception.",
        price: 195,
        total_quantity: 40,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333309",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Midnight Jazz & Vinyl Listening Room",
    slug: "midnight-jazz-vinyl-listening-room",
    description:
      "Intimate 40-seat acoustic quartet session paired with hi-fi Japanese horn speakers, rare Blue Note pressings, and candlelit table service.",
    category_id: DEMO_CATEGORY_IDS.music,
    cover_image: "/images/events/event-9.svg",
    location: "New York, NY",
    venue: "West Village Listening Cellar",
    start_datetime: "2027-02-06T20:00:00.000Z",
    end_datetime: "2027-02-06T23:45:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-10-28T16:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444421",
        name: "Standard",
        description: "Reserved acoustic listening table seat for two live sets.",
        price: 54,
        total_quantity: 10,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333310",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "Open Source Systems & Security Forum",
    slug: "open-source-systems-security-forum",
    description:
      "Deep-dive technical sessions on memory-safe kernels, supply-chain attestation, SQLite-at-the-edge patterns, and zero-trust infrastructure.",
    category_id: DEMO_CATEGORY_IDS.technology,
    cover_image: "/images/events/event-10.svg",
    location: "Seattle, WA",
    venue: "Bell Harbor International Conference Center",
    start_datetime: "2027-02-14T09:30:00.000Z",
    end_datetime: "2027-02-14T17:00:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-11-03T09:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444422",
        name: "General Admission",
        description: "Free community developer pass for open-source maintainers and students.",
        price: 0,
        total_quantity: 150,
      },
      {
        id: "44444444-4444-4444-8444-444444444423",
        name: "Standard",
        description: "Corporate conference pass with workshop kit and catered lunch.",
        price: 95,
        total_quantity: 110,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333311",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Spring Botanical Brunch & Pastry Lab",
    slug: "spring-botanical-brunch-pastry-lab",
    description:
      "Hands-on laminated pastry masterclass and seasonal greenhouse brunch featuring heirloom citrus, floral infusions, and local specialty coffee roasters.",
    category_id: DEMO_CATEGORY_IDS.food,
    cover_image: "/images/events/event-11.svg",
    location: "San Francisco, CA",
    venue: "Conservatory Courtyard Glasshouse",
    start_datetime: "2027-03-06T10:30:00.000Z",
    end_datetime: "2027-03-06T14:30:00.000Z",
    status: "published",
    is_featured: false,
    created_at: "2026-11-18T11:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444424",
        name: "General Admission",
        description: "Three-course botanical brunch and coffee flight.",
        price: 48,
        total_quantity: 70,
      },
      {
        id: "44444444-4444-4444-8444-444444444425",
        name: "VIP",
        description: "Includes morning hands-on viennoiserie baking workshop and recipe zine.",
        price: 115,
        total_quantity: 25,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333312",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "Autumn Indie Creators Summit",
    slug: "autumn-indie-creators-summit",
    description:
      "A packed two-track gathering of independent software makers, newsletter publishers, and studio founders sharing transparent revenue lessons.",
    category_id: DEMO_CATEGORY_IDS.business,
    cover_image: "/images/events/event-12.svg",
    location: "Austin, TX",
    venue: "Paramount Theater & Annex",
    start_datetime: "2026-11-14T09:00:00.000Z",
    end_datetime: "2026-11-14T17:00:00.000Z",
    status: "completed",
    is_featured: false,
    created_at: "2026-07-20T10:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444426",
        name: "Standard",
        description: "Full-day summit pass with afternoon breakout roundtables.",
        price: 89,
        total_quantity: 140,
      },
      {
        id: "44444444-4444-4444-8444-444444444427",
        name: "VIP",
        description: "Speaker reception dinner and video archive bundle.",
        price: 179,
        total_quantity: 30,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333313",
    organizer_id: DEMO_USER_IDS.organizer1,
    title: "Rooftop Winter Solstice Gala",
    slug: "rooftop-winter-solstice-gala",
    description:
      "Black-tie rooftop showcase rescheduled for spring due to municipal permit maintenance; ticket holders receive automatic full refunds.",
    category_id: DEMO_CATEGORY_IDS.fashion,
    cover_image: "/images/events/event-8.svg",
    location: "Los Angeles, CA",
    venue: "Downtown Arts District Skydeck",
    start_datetime: "2026-12-28T19:00:00.000Z",
    end_datetime: "2026-12-28T23:30:00.000Z",
    status: "cancelled",
    is_featured: false,
    created_at: "2026-09-12T10:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444428",
        name: "General Admission",
        description: "Rooftop evening showcase admission.",
        price: 75,
        total_quantity: 100,
      },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333314",
    organizer_id: DEMO_USER_IDS.organizer2,
    title: "Midwest Craft Roasters & Fermentation Fair",
    slug: "midwest-craft-roasters-fermentation-fair",
    description:
      "Upcoming regional showcase of micro-lot coffee roasters, small-batch sourdough bakers, and botanical ferments (final vendor lineup in progress).",
    category_id: DEMO_CATEGORY_IDS.food,
    cover_image: "/images/events/event-3.svg",
    location: "Chicago, IL",
    venue: "Fulton Market Loft",
    start_datetime: "2027-02-21T11:00:00.000Z",
    end_datetime: "2027-02-21T18:00:00.000Z",
    status: "draft",
    is_featured: false,
    created_at: "2026-12-01T14:00:00.000Z",
    tickets: [
      {
        id: "44444444-4444-4444-8444-444444444429",
        name: "General Admission",
        description: "Tasting floor entry and cupping bar access.",
        price: 35,
        total_quantity: 120,
      },
    ],
  },
];

const SEED_BOOKINGS: SeedBooking[] = [
  // July 2026
  {
    id: "55555555-5555-4555-8555-555555555501",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333301",
    ticket_type_id: "44444444-4444-4444-8444-444444444401",
    quantity: 2,
    booking_reference: "EH-IND101",
    status: "confirmed",
    created_at: "2026-07-14T15:20:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555502",
    user_id: DEMO_USER_IDS.attendee2,
    event_id: "33333333-3333-4333-8333-333333333302",
    ticket_type_id: "44444444-4444-4444-8444-444444444405",
    quantity: 3,
    booking_reference: "EH-TEC202",
    status: "confirmed",
    created_at: "2026-07-24T11:05:00.000Z",
  },
  // August 2026
  {
    id: "55555555-5555-4555-8555-555555555503",
    user_id: DEMO_USER_IDS.attendee3,
    event_id: "33333333-3333-4333-8333-333333333303",
    ticket_type_id: "44444444-4444-4444-8444-444444444408",
    quantity: 2,
    booking_reference: "EH-FOD303",
    status: "confirmed",
    created_at: "2026-08-11T18:30:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555504",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333312",
    ticket_type_id: "44444444-4444-4444-8444-444444444426",
    quantity: 2,
    booking_reference: "EH-BIZ404",
    status: "confirmed",
    created_at: "2026-08-21T09:45:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555505",
    user_id: DEMO_USER_IDS.attendee2,
    event_id: "33333333-3333-4333-8333-333333333304",
    ticket_type_id: "44444444-4444-4444-8444-444444444410",
    quantity: 4,
    booking_reference: "EH-RUN505",
    status: "confirmed",
    created_at: "2026-08-28T13:15:00.000Z",
  },
  // September 2026
  {
    id: "55555555-5555-4555-8555-555555555506",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333302",
    ticket_type_id: "44444444-4444-4444-8444-444444444406",
    quantity: 2,
    booking_reference: "EH-AIV606",
    status: "confirmed",
    created_at: "2026-09-09T10:12:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555507",
    user_id: DEMO_USER_IDS.attendee3,
    event_id: "33333333-3333-4333-8333-333333333305",
    ticket_type_id: "44444444-4444-4444-8444-444444444413",
    quantity: 3,
    booking_reference: "EH-ART707",
    status: "confirmed",
    created_at: "2026-09-17T16:40:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555508",
    user_id: DEMO_USER_IDS.attendee2,
    event_id: "33333333-3333-4333-8333-333333333306",
    ticket_type_id: "44444444-4444-4444-8444-444444444416",
    quantity: 2,
    booking_reference: "EH-FND808",
    status: "confirmed",
    created_at: "2026-09-25T14:00:00.000Z",
  },
  // October 2026
  {
    id: "55555555-5555-4555-8555-555555555509",
    user_id: DEMO_USER_IDS.attendee3,
    event_id: "33333333-3333-4333-8333-333333333312",
    ticket_type_id: "44444444-4444-4444-8444-444444444427",
    quantity: 3,
    booking_reference: "EH-CRE909",
    status: "confirmed",
    created_at: "2026-10-08T12:10:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555510",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333303",
    ticket_type_id: "44444444-4444-4444-8444-444444444407",
    quantity: 3,
    booking_reference: "EH-WIN010",
    status: "confirmed",
    created_at: "2026-10-19T19:00:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555511",
    user_id: DEMO_USER_IDS.attendee2,
    event_id: "33333333-3333-4333-8333-333333333308",
    ticket_type_id: "44444444-4444-4444-8444-444444444420",
    quantity: 2,
    booking_reference: "EH-MIA111",
    status: "confirmed",
    created_at: "2026-10-27T17:20:00.000Z",
  },
  // November 2026 (includes sold-out Jazz event + cancelled booking)
  {
    id: "55555555-5555-4555-8555-555555555512",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333309",
    ticket_type_id: "44444444-4444-4444-8444-444444444421",
    quantity: 4,
    booking_reference: "EH-JAZ212",
    status: "confirmed",
    created_at: "2026-11-04T20:15:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555513",
    user_id: DEMO_USER_IDS.attendee3,
    event_id: "33333333-3333-4333-8333-333333333309",
    ticket_type_id: "44444444-4444-4444-8444-444444444421",
    quantity: 6,
    booking_reference: "EH-JAZ313",
    status: "confirmed",
    created_at: "2026-11-09T21:00:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555514",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333301",
    ticket_type_id: "44444444-4444-4444-8444-444444444402",
    quantity: 2,
    booking_reference: "EH-CXL414",
    status: "cancelled",
    created_at: "2026-11-15T11:30:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555515",
    user_id: DEMO_USER_IDS.attendee2,
    event_id: "33333333-3333-4333-8333-333333333310",
    ticket_type_id: "44444444-4444-4444-8444-444444444423",
    quantity: 4,
    booking_reference: "EH-OSS515",
    status: "confirmed",
    created_at: "2026-11-22T15:50:00.000Z",
  },
  // December 2026
  {
    id: "55555555-5555-4555-8555-555555555516",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333305",
    ticket_type_id: "44444444-4444-4444-8444-444444444412",
    quantity: 2,
    booking_reference: "EH-LUM616",
    status: "confirmed",
    created_at: "2026-12-02T10:25:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555517",
    user_id: DEMO_USER_IDS.attendee,
    event_id: "33333333-3333-4333-8333-333333333307",
    ticket_type_id: "44444444-4444-4444-8444-444444444417",
    quantity: 2,
    booking_reference: "EH-WLN717",
    status: "confirmed",
    created_at: "2026-12-04T09:10:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555518",
    user_id: DEMO_USER_IDS.attendee3,
    event_id: "33333333-3333-4333-8333-333333333311",
    ticket_type_id: "44444444-4444-4444-8444-444444444425",
    quantity: 3,
    booking_reference: "EH-BRN818",
    status: "confirmed",
    created_at: "2026-12-06T14:40:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555519",
    user_id: DEMO_USER_IDS.attendee2,
    event_id: "33333333-3333-4333-8333-333333333301",
    ticket_type_id: "44444444-4444-4444-8444-444444444403",
    quantity: 3,
    booking_reference: "EH-VIP919",
    status: "confirmed",
    created_at: "2026-12-07T18:05:00.000Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555520",
    user_id: DEMO_USER_IDS.attendee3,
    event_id: "33333333-3333-4333-8333-333333333313",
    ticket_type_id: "44444444-4444-4444-8444-444444444428",
    quantity: 2,
    booking_reference: "EH-GAL020",
    status: "cancelled",
    created_at: "2026-12-01T12:00:00.000Z",
  },
];

const SEED_REVIEWS: SeedReview[] = [
  {
    id: "66666666-6666-4666-8666-666666666601",
    event_id: "33333333-3333-4333-8333-333333333312",
    user_id: DEMO_USER_IDS.attendee,
    rating: 5,
    comment: "Incredible operator stories and zero fluff. Met three future collaborators during the afternoon roundtables.",
    created_at: "2026-11-16T10:00:00.000Z",
  },
  {
    id: "66666666-6666-4666-8666-666666666602",
    event_id: "33333333-3333-4333-8333-333333333312",
    user_id: DEMO_USER_IDS.attendee3,
    rating: 5,
    comment: "Best indie founder gathering in Austin this year. Audio and pacing were top notch.",
    created_at: "2026-11-17T14:30:00.000Z",
  },
  {
    id: "66666666-6666-4666-8666-666666666603",
    event_id: "33333333-3333-4333-8333-333333333301",
    user_id: DEMO_USER_IDS.attendee2,
    rating: 5,
    comment: "Last year's Neon Skyline sound engineering was crystal clear. Counting down to doors open!",
    created_at: "2026-12-03T19:00:00.000Z",
  },
  {
    id: "66666666-6666-4666-8666-666666666604",
    event_id: "33333333-3333-4333-8333-333333333302",
    user_id: DEMO_USER_IDS.attendee2,
    rating: 4,
    comment: "Strong technical agenda with real production case studies rather than vendor pitches.",
    created_at: "2026-12-05T11:15:00.000Z",
  },
];

/**
 * Computes confirmed ticket counts per ticket_type_id so seeded available_quantity
 * always equals total_quantity - confirmed_booked_quantity.
 */
function buildConfirmedCountsByTicketType(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const booking of SEED_BOOKINGS) {
    if (booking.status !== "confirmed") continue;
    counts.set(
      booking.ticket_type_id,
      (counts.get(booking.ticket_type_id) ?? 0) + booking.quantity
    );
  }
  return counts;
}

function buildTicketPriceMap(): Map<string, number> {
  const prices = new Map<string, number>();
  for (const ev of SEED_EVENTS) {
    for (const ticket of ev.tickets) {
      prices.set(ticket.id, ticket.price);
    }
  }
  return prices;
}

/**
 * Idempotently seeds the local SQLite database with realistic demo accounts,
 * categories, 14 diverse events, ticket tiers, bookings, and reviews.
 */
export function seedLocalDatabase(db: DatabaseSync = getLocalDb()): void {
  if (!isDbEmpty(db)) {
    return;
  }

  runInLocalTransaction((tx) => {
    if (!isDbEmpty(tx)) {
      return;
    }

    const insertProfile = tx.prepare(
      `INSERT INTO profiles (id, email, full_name, avatar_url, role, bio, organization_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertCredential = tx.prepare(
      `INSERT INTO local_credentials (user_id, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?)`
    );

    for (const profile of SEED_PROFILES) {
      insertProfile.run(
        profile.id,
        profile.email,
        profile.full_name,
        profile.avatar_url,
        profile.role,
        profile.bio,
        profile.organization_name,
        profile.created_at,
        profile.created_at
      );
      insertCredential.run(
        profile.id,
        hashPassword(DEMO_PASSWORD),
        profile.created_at,
        profile.created_at
      );
    }

    const insertCategory = tx.prepare(
      `INSERT INTO categories (id, name, slug, icon, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const category of SEED_CATEGORIES) {
      insertCategory.run(
        category.id,
        category.name,
        category.slug,
        category.icon,
        category.description,
        "2026-06-01T08:00:00.000Z"
      );
    }

    const confirmedByTicketType = buildConfirmedCountsByTicketType();

    const insertEvent = tx.prepare(
      `INSERT INTO events (
        id, organizer_id, title, slug, description, category_id, cover_image,
        location, venue, start_datetime, end_datetime, status, is_featured, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertTicketType = tx.prepare(
      `INSERT INTO ticket_types (
        id, event_id, name, description, price, total_quantity, available_quantity, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const event of SEED_EVENTS) {
      insertEvent.run(
        event.id,
        event.organizer_id,
        event.title,
        event.slug,
        event.description,
        event.category_id,
        event.cover_image,
        event.location,
        event.venue,
        event.start_datetime,
        event.end_datetime,
        event.status,
        event.is_featured ? 1 : 0,
        event.created_at,
        event.created_at
      );

      for (const ticket of event.tickets) {
        const bookedQty = confirmedByTicketType.get(ticket.id) ?? 0;
        const availableQty = Math.max(0, ticket.total_quantity - bookedQty);

        insertTicketType.run(
          ticket.id,
          event.id,
          ticket.name,
          ticket.description,
          ticket.price,
          ticket.total_quantity,
          availableQty,
          event.created_at
        );
      }
    }

    const ticketPrices = buildTicketPriceMap();
    const insertBooking = tx.prepare(
      `INSERT INTO bookings (
        id, user_id, event_id, ticket_type_id, quantity, total_amount,
        booking_reference, status, payment_mode, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'simulated', ?, ?)`
    );

    for (const booking of SEED_BOOKINGS) {
      const unitPrice = ticketPrices.get(booking.ticket_type_id) ?? 0;
      const totalAmount = Math.round(unitPrice * booking.quantity * 100) / 100;

      insertBooking.run(
        booking.id,
        booking.user_id,
        booking.event_id,
        booking.ticket_type_id,
        booking.quantity,
        totalAmount,
        booking.booking_reference,
        booking.status,
        booking.created_at,
        booking.created_at
      );
    }

    const insertReview = tx.prepare(
      `INSERT INTO event_reviews (id, event_id, user_id, rating, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const review of SEED_REVIEWS) {
      insertReview.run(
        review.id,
        review.event_id,
        review.user_id,
        review.rating,
        review.comment,
        review.created_at
      );
    }
  }, db);
}

function sqlEscape(value: string): string {
  return value.replace(/'/g, "''");
}

/**
 * Optional SQL seed script for Supabase Postgres projects.
 * Create the demo Auth users in Supabase Authentication first (matching the emails below),
 * or run this after creating profiles so categories, events, and ticket tiers populate cleanly.
 */
export const supabaseSeedSql = (() => {
  const confirmedCounts = buildConfirmedCountsByTicketType();
  const lines: string[] = [
    "-- EventHub Supabase Seed SQL (Categories, Events & Ticket Tiers)",
    "-- 1. Create demo users in Supabase Auth (attendee@eventhub.demo, organizer@eventhub.demo,",
    "--    elena@eventhub.demo, admin@eventhub.demo) with password DemoPass123! and update",
    "--    their roles in public.profiles as needed.",
    "",
    "INSERT INTO public.categories (id, name, slug, icon, description) VALUES",
    ...SEED_CATEGORIES.map((c, idx) => {
      const comma = idx < SEED_CATEGORIES.length - 1 ? "," : "";
      return `  ('${c.id}', '${sqlEscape(c.name)}', '${sqlEscape(c.slug)}', '${sqlEscape(c.icon)}', '${sqlEscape(c.description)}')${comma}`;
    }),
    "ON CONFLICT (slug) DO NOTHING;",
    "",
    "-- Events & ticket_types require organizer profiles matching organizer_id.",
    "-- Replace organizer UUIDs if your Supabase Auth user IDs differ.",
    "INSERT INTO public.events (id, organizer_id, title, slug, description, category_id, cover_image, location, venue, start_datetime, end_datetime, status, is_featured) VALUES",
    ...SEED_EVENTS.map((e, idx) => {
      const comma = idx < SEED_EVENTS.length - 1 ? "," : "";
      return `  ('${e.id}', '${e.organizer_id}', '${sqlEscape(e.title)}', '${sqlEscape(e.slug)}', '${sqlEscape(e.description)}', '${e.category_id}', '${sqlEscape(e.cover_image)}', '${sqlEscape(e.location)}', '${sqlEscape(e.venue)}', '${e.start_datetime}', '${e.end_datetime}', '${e.status}', ${e.is_featured})${comma}`;
    }),
    "ON CONFLICT (slug) DO NOTHING;",
    "",
    "INSERT INTO public.ticket_types (id, event_id, name, description, price, total_quantity, available_quantity) VALUES",
  ];

  const ticketRows: string[] = [];
  for (const event of SEED_EVENTS) {
    for (const ticket of event.tickets) {
      const booked = confirmedCounts.get(ticket.id) ?? 0;
      const available = Math.max(0, ticket.total_quantity - booked);
      ticketRows.push(
        `  ('${ticket.id}', '${event.id}', '${sqlEscape(ticket.name)}', '${sqlEscape(ticket.description)}', ${ticket.price}, ${ticket.total_quantity}, ${available})`
      );
    }
  }
  lines.push(
    ...ticketRows.map((row, idx) => (idx < ticketRows.length - 1 ? `${row},` : `${row};`))
  );

  return lines.join("\n");
})();

// Automatically register seeder whenever this module is imported.
registerSeeder(seedLocalDatabase);
