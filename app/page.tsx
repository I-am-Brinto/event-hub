import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Sparkles, TicketCheck } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { EventCard } from "@/components/events/EventCard";
import { Button } from "@/components/ui";
import { getAuthContext } from "@/lib/auth/session";
import { getDbMode } from "@/lib/db";
import { listEvents } from "@/services/event.service";

export default async function Home() {
  const [{ user }, rawEvents] = await Promise.all([
    getAuthContext(),
    listEvents({ status: "published", featured: true, limit: 3 }),
  ]);
  const events = JSON.parse(JSON.stringify(rawEvents)) as typeof rawEvents;
  const mode = getDbMode();

  return <>
    <Navbar user={user} mode={mode} />
    <main>
      <section className="relative overflow-hidden bg-[#1A1D26] text-white">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle at 75% 20%, #F26B27 0, transparent 34%), radial-gradient(circle at 10% 100%, #a34d26 0, transparent 38%)" }} />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1.1fr_.9fr] lg:px-8">
          <div className="max-w-2xl self-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-orange-200"><Sparkles size={14}/> Find your next great experience</span>
            <h1 className="mt-7 text-5xl leading-[1.06] font-extrabold tracking-tight sm:text-6xl">Make room for <span className="text-[#FF9864]">something</span> unforgettable.</h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/70">Discover thoughtful gatherings, live shows, and ideas worth sharing. Your next favorite day starts here.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link href="/events"><Button size="lg" pill rightIcon={<ArrowRight size={16}/>}>Explore events</Button></Link><Link href="/signup?role=organizer"><Button size="lg" variant="outline" pill className="border-white/20 bg-white/5 text-white hover:bg-white/10">Host an event</Button></Link></div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-white/60"><span className="flex items-center gap-2"><TicketCheck size={16} className="text-[#FF9864]"/>Easy, secure booking</span><span className="flex items-center gap-2"><CalendarDays size={16} className="text-[#FF9864]"/>Experiences for every week</span><span className="flex items-center gap-2"><MapPin size={16} className="text-[#FF9864]"/>Local and beyond</span></div>
          </div>
          <div className="hidden items-center justify-center lg:flex"><div className="relative w-full max-w-md rounded-[2rem] border border-white/10 bg-white/[.07] p-5 shadow-2xl backdrop-blur"><div className="grid grid-cols-2 gap-4">{[1,4,7,10].map((n,i)=><div key={n} className={`overflow-hidden rounded-2xl ${i===0||i===3?"translate-y-5":""}`}><img src={`/images/events/event-${n}.svg`} alt="Illustrated event" className="aspect-square w-full object-cover"/></div>)}</div><div className="absolute -bottom-5 -left-6 rounded-2xl bg-white px-5 py-4 text-[#1A1D26] shadow-xl"><p className="text-xs text-stone-500">Your next story</p><p className="mt-1 font-bold">Starts with a ticket.</p></div></div></div>
        </div>
      </section>
      <section id="categories" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"><div className="flex items-end justify-between gap-4"><div><p className="text-sm font-bold tracking-wide text-[#F26B27] uppercase">Handpicked for you</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight">Featured experiences</h2></div><Link href="/events" className="hidden items-center gap-2 text-sm font-bold text-[#F26B27] sm:flex">View all events <ArrowRight size={16}/></Link></div>
      {events.length ? <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{events.map(event=><EventCard key={event.id} event={event}/>)}</div> : <div className="mt-8 rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center"><p className="font-semibold">New experiences are on the way.</p><p className="mt-2 text-sm text-stone-500">Browse all upcoming events and find something for you.</p><Link href="/events" className="mt-4 inline-block font-bold text-[#F26B27]">Explore events <ArrowRight className="inline" size={15}/></Link></div>}
      </section>
      <section id="how-it-works" className="bg-white"><div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-3 lg:px-8">{[["01","Find your thing","Browse events by date, place, or what you love."],["02","Save your spot","Choose tickets and reserve them in a few clicks."],["03","Show up and enjoy","Your plans are set. The good part is next."]].map(([n,t,d])=><article key={n} className="rounded-2xl border border-[#EFEFEA] p-6"><span className="text-sm font-extrabold text-[#F26B27]">{n}</span><h3 className="mt-4 text-lg font-bold">{t}</h3><p className="mt-2 text-sm leading-6 text-stone-500">{d}</p></article>)}</div></section>
    </main><Footer/>
  </>;
}
