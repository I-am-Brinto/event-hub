import {redirect} from "next/navigation";
import {DollarSign,Ticket,Users,CalendarDays} from "lucide-react";
import {DashboardShell} from "@/components/layout/DashboardShell";
import {OrganizerPanel} from "@/components/dashboard/OrganizerPanel";
import {KpiStatCards,SalesRevenueChart,TicketSalesDonut,PopularCategoriesCard} from "@/components/dashboard/AnalyticsCharts";
import {getAuthContext} from "@/lib/auth/session";
import {listEvents} from "@/services/event.service";
import {listCategories} from "@/services/category.service";
import {listBookingsForUser} from "@/services/booking.service";
import {getDashboardAnalytics} from "@/services/analytics.service";
export default async function OrganizerDashboard({searchParams}:{searchParams:Promise<{tab?:string}>}){const {user,mode}=await getAuthContext();if(!user)redirect("/login?next=%2Forganizer");if(user.role==="admin")redirect("/admin");if(user.role!=="organizer")redirect("/dashboard");const [q,events,categories,bookings,a]=await Promise.all([searchParams,listEvents({organizerId:user.id,status:"all"},user),listCategories(),listBookingsForUser(user,"organizer"),getDashboardAnalytics(user)]);const stats=[{label:"Events",value:a.kpis.primaryValue,icon:<CalendarDays size={20}/>},{label:"Tickets sold",value:a.kpis.tertiaryValue,icon:<Ticket size={20}/>},{label:"Confirmed bookings",value:a.kpis.secondaryValue,icon:<Users size={20}/>},{label:"Revenue",value:`$${a.kpis.totalRevenue.toFixed(2)}`,icon:<DollarSign size={20}/> }];return <DashboardShell user={JSON.parse(JSON.stringify(user))} mode={mode} title="Organizer studio" subtitle="Manage your events, ticket inventory, attendees, and performance." activeTab={q.tab}><div className="space-y-6"><KpiStatCards items={stats}/><div className="grid gap-5 lg:grid-cols-2"><SalesRevenueChart data={a.monthlyRevenue} totalRevenue={a.kpis.totalRevenue}/><TicketSalesDonut distribution={a.ticketDistribution}/></div><PopularCategoriesCard categories={a.popularCategories}/><OrganizerPanel events={JSON.parse(JSON.stringify(events))} categories={JSON.parse(JSON.stringify(categories))} bookings={JSON.parse(JSON.stringify(bookings))}/></div></DashboardShell>}
