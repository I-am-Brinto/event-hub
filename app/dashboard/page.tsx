import {redirect} from "next/navigation";
import {CalendarDays,Ticket,Users,DollarSign} from "lucide-react";
import {DashboardShell} from "@/components/layout/DashboardShell";
import {AttendeePanel} from "@/components/dashboard/AttendeePanel";
import {KpiStatCards} from "@/components/dashboard/AnalyticsCharts";
import {getAuthContext} from "@/lib/auth/session";
import {listBookingsForUser} from "@/services/booking.service";
import {getDashboardAnalytics} from "@/services/analytics.service";
export default async function AttendeeDashboard({searchParams}:{searchParams:Promise<{tab?:string}>}){const {user,mode}=await getAuthContext();if(!user)redirect("/login?next=%2Fdashboard");if(user.role==="admin")redirect("/admin");if(user.role==="organizer")redirect("/organizer");const [q,bookings,analytics]=await Promise.all([searchParams,listBookingsForUser(user),getDashboardAnalytics(user)]);const stats=[{label:"My bookings",value:bookings.length,icon:<Ticket size={20}/>},{label:"Events attended / planned",value:new Set(bookings.filter(b=>b.status!=="cancelled").map(b=>b.event_id)).size,icon:<CalendarDays size={20}/>},{label:"Tickets reserved",value:bookings.filter(b=>b.status!=="cancelled").reduce((n,b)=>n+b.quantity,0),icon:<Users size={20}/> }];return <DashboardShell user={JSON.parse(JSON.stringify(user))} mode={mode} title="Your dashboard" subtitle="Your tickets, plans, and account details in one place." activeTab={q.tab}><div className="space-y-6"><KpiStatCards items={stats}/><AttendeePanel bookings={JSON.parse(JSON.stringify(bookings))} profile={JSON.parse(JSON.stringify(user))}/><p className="text-xs text-stone-400">Lifetime booking value: ${analytics.kpis.totalRevenue.toFixed(2)}</p><span className="sr-only"><DollarSign/></span></div></DashboardShell>}
