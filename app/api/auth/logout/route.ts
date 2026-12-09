import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
export async function POST(request:Request){if(isSupabaseConfigured()){const supabase=await createServerSupabaseClient();await supabase.auth.signOut();}await clearSessionCookie();return NextResponse.redirect(new URL("/",request.url),303);}
