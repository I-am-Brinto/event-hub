import {redirect} from "next/navigation";
import {CalendarDays,Users,Ticket,DollarSign} from "lucide-react";
import {DashboardShell} from "@/components/layout/DashboardShell";
import {AdminPanel} from "@/components/dashboard/AdminPanel";
import {KpiStatCards,SalesRevenueChart,TicketSalesDonut,PopularCategoriesCard} from "@/components/dashboard/AnalyticsCharts";
import {getAuthContext} from "@/lib/auth/session";
import {getDashboardAnalytics} from "@/services/analytics.service";
import {listEvents} from "@/services/event.service";
import {listCategories} from "@/services/category.service";
import {listBookingsForUser} from "@/services/booking.service";
import {getDbMode,getLocalDatabase} from "@/lib/db";
import {createServerSupabaseClient} from "@/lib/supabase/server";
import type {Profile} from "@/types";
async function loadUsers():Promise<Profile[]>{if(getDbMode()==="supabase"){const s=await createServerSupabaseClient();const {data,error}=await s.from("profiles").select("id,email,full_name,avatar_url,role,bio,organization_name,created_at,updated_at").order("created_at",{ascending:false});if(error)throw new Error(error.message);return data as Profile[];}return getLocalDatabase().prepare("SELECT id,email,full_name,avatar_url,role,bio,organization_name,created_at,updated_at FROM profiles ORDER BY created_at DESC").all<Profile>();}
export default async function AdminDashboard({searchParams}:{searchParams:Promise<{tab?:string}>}){const {user,mode}=await getAuthContext();if(!user)redirect("/login?next=%2Fadmin");if(user.role!=="admin")redirect(user.role==="organizer"?"/organizer":"/dashboard");const [q,a,events,categories,users,bookings]=await Promise.all([searchParams,getDashboardAnalytics(user),listEvents({status:"all"},user),listCategories(),loadUsers(),listBookingsForUser(user,"all")]);const stats=[{label:"Events",value:a.kpis.primaryValue,icon:<CalendarDays size={20}/>},{label:"Users",value:a.kpis.totalUsers||0,icon:<Users size={20}/>},{label:"Tickets sold",value:a.kpis.tertiaryValue,icon:<Ticket size={20}/>},{label:"Revenue",value:`$${a.kpis.totalRevenue.toFixed(2)}`,icon:<DollarSign size={20}/> }];return <DashboardShell user={JSON.parse(JSON.stringify(user))} mode={mode} title="Admin console" subtitle="Platform operations, moderation, and health." activeTab={q.tab}><div className="space-y-6"><KpiStatCards items={stats}/><div className="grid gap-5 lg:grid-cols-2"><SalesRevenueChart data={a.monthlyRevenue} totalRevenue={a.kpis.totalRevenue}/><TicketSalesDonut distribution={a.ticketDistribution}/></div><PopularCategoriesCard categories={a.popularCategories}/><AdminPanel categories={JSON.parse(JSON.stringify(categories))} events={JSON.parse(JSON.stringify(events))} initialUsers={JSON.parse(JSON.stringify(users))}/><p className="text-xs text-stone-400">{bookings.length} platform bookings</p></div></DashboardShell>}
