import Link from "next/link";
import { Search } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { EventCard } from "@/components/events/EventCard";
import { getAuthContext } from "@/lib/auth/session";
import { getDbMode } from "@/lib/db";
import { listCategories } from "@/services/category.service";
import { listEvents } from "@/services/event.service";

type SearchParams = Promise<{ q?: string; category?: string; location?: string; date?: string; sort?: string }>;

export default async function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const filters = { q: params.q, category: params.category, location: params.location, date: params.date, sort: params.sort as "upcoming" | "popular" | "price_asc" | "price_desc" | undefined, status: "published" as const };
  const [{ user }, rawEvents, categories] = await Promise.all([getAuthContext(), listEvents(filters), listCategories()]);
  const events = JSON.parse(JSON.stringify(rawEvents)) as typeof rawEvents;
  return <><Navbar user={user} mode={getDbMode()}/><main className="mx-auto min-h-[70vh] max-w-7xl px-4 py-12 sm:px-6 lg:px-8"><p className="text-sm font-bold uppercase tracking-wide text-[#F26B27]">Discover</p><h1 className="mt-2 text-4xl font-extrabold tracking-tight">Find your next experience</h1><p className="mt-3 text-stone-500">Explore upcoming events picked for great days and good company.</p>
    <form className="mt-8 grid gap-3 rounded-2xl border border-[#EFEFEA] bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"><label className="sr-only" htmlFor="q">Search events</label><input id="q" name="q" defaultValue={params.q} placeholder="Search events, places, or ideas" className="h-11 rounded-xl border border-stone-200 px-4 text-sm outline-none focus:border-[#F26B27]"/><select name="category" defaultValue={params.category||"all"} className="h-11 rounded-xl border border-stone-200 px-3 text-sm"><option value="all">All categories</option>{categories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select><input name="location" defaultValue={params.location} placeholder="City or place" className="h-11 rounded-xl border border-stone-200 px-4 text-sm"/><select name="date" defaultValue={params.date||"upcoming"} className="h-11 rounded-xl border border-stone-200 px-3 text-sm"><option value="upcoming">Upcoming</option><option value="this_week">This week</option><option value="this_month">This month</option></select><button className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#F26B27] px-5 text-sm font-bold text-white"><Search size={16}/> Search</button></form>
    <div className="mt-8 flex items-center justify-between"><p className="text-sm text-stone-500">{events.length} {events.length===1?"event":"events"} found</p><Link href="/events" className="text-xs font-semibold text-[#F26B27]">Clear filters</Link></div>{events.length?<div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{events.map(event=><EventCard key={event.id} event={event}/>)}</div>:<div className="mt-5 rounded-2xl bg-white p-12 text-center text-stone-500">No events match those filters. Try a different search.</div>}</main><Footer/></>;
}
