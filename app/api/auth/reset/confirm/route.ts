import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "@/lib/auth/password";
import { getLocalDatabase, runInLocalTransaction } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
const schema=z.object({token:z.string().min(20).optional(),password:z.string().min(10).max(128)});
export async function GET(request:Request){const url=new URL(request.url);if(isSupabaseConfigured()){const code=url.searchParams.get("code");if(code){const supabase=await createServerSupabaseClient();const {error}=await supabase.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(new URL("/reset-password/confirm",request.url));}}return NextResponse.redirect(new URL("/reset-password/confirm?error=Reset%20link%20is%20invalid%20or%20expired",request.url));}
export async function POST(request:Request){const f=await request.formData();const values=Object.fromEntries(f);if(values.token==="")delete values.token;const parsed=schema.safeParse(values);if(!parsed.success)return NextResponse.redirect(new URL("/reset-password/confirm?error=Password%20must%20be%20at%20least%2010%20characters",request.url),303);
 if(isSupabaseConfigured()){const supabase=await createServerSupabaseClient();const {error}=await supabase.auth.updateUser({password:parsed.data.password});if(error)return NextResponse.redirect(new URL("/reset-password/confirm?error=Reset%20link%20is%20invalid%20or%20expired",request.url),303);return NextResponse.redirect(new URL("/login?message=Password%20updated",request.url),303);}
 if(!parsed.data.token)return NextResponse.redirect(new URL("/reset-password/confirm?error=Reset%20token%20is%20required",request.url),303);const db=getLocalDatabase();const hash=hashPassword(parsed.data.password);const result=runInLocalTransaction(tx=>tx.prepare("UPDATE local_credentials SET password_hash=?,reset_token=NULL,reset_token_expires_at=NULL,updated_at=? WHERE reset_token=? AND reset_token_expires_at>? ").run(hash,new Date().toISOString(),parsed.data.token!,new Date().toISOString()),db);if(!result.changes)return NextResponse.redirect(new URL("/reset-password/confirm?error=Reset%20link%20is%20invalid%20or%20expired",request.url),303);return NextResponse.redirect(new URL("/login?message=Password%20updated",request.url),303);
}
