import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import { getLocalDatabase, runInLocalTransaction } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const schema=z.object({full_name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(254),password:z.string().min(10).max(128),role:z.enum(["attendee","organizer"]).default("attendee"),organization_name:z.string().trim().max(120).optional()});
export async function POST(request:Request){const parsed=schema.safeParse(Object.fromEntries(await request.formData()));if(!parsed.success)return NextResponse.redirect(new URL("/signup?error=Please%20check%20your%20details",request.url),303);const {full_name,email,password,role,organization_name}=parsed.data;
 try{if(isSupabaseConfigured()){const supabase=await createServerSupabaseClient();const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name,role,organization_name:organization_name||null}}});if(error||!data.user)return NextResponse.redirect(new URL(`/signup?error=${encodeURIComponent(error?.message||"Could not create account")}`,request.url),303);if(data.session){const {data:profile}=await supabase.from("profiles").select("role").eq("id",data.user.id).maybeSingle<{role:string}>();return NextResponse.redirect(new URL(profile?.role==="organizer"?"/organizer":"/dashboard",request.url),303);}return NextResponse.redirect(new URL("/login?message=Check%20your%20email%20to%20confirm%20your%20account",request.url),303);}
 const db=getLocalDatabase();const id=crypto.randomUUID();const now=new Date().toISOString();runInLocalTransaction(tx=>{tx.prepare(`INSERT INTO profiles(id,email,full_name,role,organization_name,created_at,updated_at) VALUES(?,?,?,?,?,?,?)`).run(id,email.toLowerCase(),full_name,role,role==="organizer"?organization_name||null:null,now,now);tx.prepare("INSERT INTO local_credentials(user_id,password_hash) VALUES(?,?)").run(id,hashPassword(password));},db);await setSessionCookie({userId:id,email:email.toLowerCase(),role});return NextResponse.redirect(new URL(role==="organizer"?"/organizer":"/dashboard",request.url),303);
 }catch{return NextResponse.redirect(new URL("/signup?error=An%20account%20with%20that%20email%20may%20already%20exist",request.url),303);}}
