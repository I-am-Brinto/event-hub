import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui";
import { getAuthContext } from "@/lib/auth/session";
import { getDbMode } from "@/lib/db";
import { getEventBySlugOrId } from "@/services/event.service";
import { formatCurrency, formatEventDate, formatEventTimeRange } from "@/lib/utils";

export default async function EventDetailPage({ params, searchParams }: { params: Promise<{slug:string}>; searchParams: Promise<{checkout?:string}> }) {
  const [{slug}, query, auth] = await Promise.all([params, searchParams, getAuthContext()]);
  let event;
  try { event = await getEventBySlugOrId(slug, auth.user); } catch { notFound(); }
  if (!event) notFound();
  if (query.checkout === "1" && !auth.user) redirect(`/login?next=${encodeURIComponent(`/events/${slug}?checkout=1`)}`);
  const tickets = event.ticket_types;
  return <><Navbar user={auth.user} mode={getDbMode()}/><main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><Link href="/events" className="text-sm font-semibold text-[#F26B27]">← All events</Link><div className="mt-5 grid gap-10 lg:grid-cols-[1fr_360px]"><section><div className="overflow-hidden rounded-3xl bg-stone-100"><img src={event.cover_image||"/images/events/placeholder.svg"} alt={event.title} className="max-h-[520px] w-full object-cover"/></div><span className="mt-7 inline-block rounded-full bg-[#FFF2EA] px-3 py-1 text-xs font-bold text-[#F26B27]">{event.category?.name||"Event"}</span><h1 className="mt-3 text-4xl font-extrabold tracking-tight">{event.title}</h1><p className="mt-5 whitespace-pre-line text-base leading-7 text-stone-600">{event.description}</p><h2 className="mt-9 text-xl font-bold">About this experience</h2><div className="mt-4 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl border border-stone-200 bg-white p-5"><CalendarDays className="text-[#F26B27]"/><p className="mt-3 font-bold">{formatEventDate(event.start_datetime)}</p><p className="mt-1 text-sm text-stone-500">{formatEventTimeRange(event.start_datetime,event.end_datetime)}</p></div><div className="rounded-2xl border border-stone-200 bg-white p-5"><MapPin className="text-[#F26B27]"/><p className="mt-3 font-bold">{event.venue}</p><p className="mt-1 text-sm text-stone-500">{event.location}</p></div></div></section><aside className="h-fit rounded-3xl border border-stone-200 bg-white p-6 shadow-sm lg:sticky lg:top-24"><p className="text-sm text-stone-500">Tickets from</p><p className="mt-1 text-3xl font-extrabold">{formatCurrency(event.min_price||0)}</p><p className="mt-1 text-sm text-stone-500">{event.total_available||0} spots remaining</p><div className="mt-6 space-y-3">{tickets.map(ticket=><div key={ticket.id} className="flex items-start justify-between gap-3 rounded-xl bg-[#F8F8F6] p-4"><div><p className="font-bold">{ticket.name}</p><p className="mt-1 text-xs text-stone-500">{ticket.available_quantity} available</p></div><p className="font-bold">{formatCurrency(ticket.price)}</p></div>)}</div>{query.checkout==="1"&&auth.user?<CheckoutForm eventId={event.id} tickets={tickets} disabled={!tickets.some(t=>t.available_quantity>0)}/>:<Link href={`/events/${slug}?checkout=1`} className="mt-6 block"><Button className="w-full" size="lg" disabled={!tickets.some(t=>t.available_quantity>0)}>{tickets.some(t=>t.available_quantity>0)?"Reserve tickets":"Sold out"}</Button></Link>}<p className="mt-3 text-center text-xs text-stone-500">Simulated checkout. No payment is charged.</p></aside></div></main><Footer/></>;
}

function CheckoutForm({eventId,tickets,disabled}:{eventId:string;tickets:{id:string;name:string;price:number;available_quantity:number}[];disabled:boolean}) {
  return <form action="/api/bookings" method="post" className="mt-5 space-y-3"><input type="hidden" name="event_id" value={eventId}/><label className="block text-sm font-semibold" htmlFor="ticket">Ticket type</label><select id="ticket" name="ticket_type_id" required className="w-full rounded-xl border border-stone-200 px-3 py-3 text-sm">{tickets.map(ticket=><option key={ticket.id} value={ticket.id} disabled={ticket.available_quantity===0}>{ticket.name} · {formatCurrency(ticket.price)} · {ticket.available_quantity} left</option>)}</select><label className="block text-sm font-semibold" htmlFor="quantity">Quantity</label><input id="quantity" name="quantity" type="number" min="1" max="20" defaultValue="1" required className="w-full rounded-xl border border-stone-200 px-3 py-3 text-sm"/><Button type="submit" className="w-full" disabled={disabled}>Confirm reservation <Ticket size={16}/></Button></form>;
}
