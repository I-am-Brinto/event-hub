import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import { getLocalDatabase } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const schema=z.object({email:z.string().email().max(254),password:z.string().min(8).max(128),next:z.string().optional()});
export async function POST(request:Request){
 const form=await request.formData();const parsed=schema.safeParse(Object.fromEntries(form));
 if(!parsed.success)return NextResponse.redirect(new URL("/login?error=Enter%20a%20valid%20email%20and%20password",request.url),303);
 const {email,password}=parsed.data;let dest=parsed.data.next?.startsWith("/")&&!parsed.data.next.startsWith("//")?parsed.data.next:"/dashboard";
 try{
  if(isSupabaseConfigured()){
   const supabase=await createServerSupabaseClient();const {data,error}=await supabase.auth.signInWithPassword({email,password});
   if(error||!data.user)return NextResponse.redirect(new URL("/login?error=Email%20or%20password%20is%20incorrect",request.url),303);
   const {data:profile}=await supabase.from("profiles").select("role").eq("id",data.user.id).maybeSingle<{role:string}>();
   if(!parsed.data.next)dest=profile?.role==="admin"?"/admin":profile?.role==="organizer"?"/organizer":"/dashboard";
  } else {
   const db=getLocalDatabase();const row=db.prepare(`SELECT p.id,p.email,p.role,c.password_hash FROM profiles p JOIN local_credentials c ON c.user_id=p.id WHERE lower(p.email)=lower(?)`).get<{id:string;email:string;role:"attendee"|"organizer"|"admin";password_hash:string}>(email);
   if(!row||!verifyPassword(password,row.password_hash))return NextResponse.redirect(new URL("/login?error=Email%20or%20password%20is%20incorrect",request.url),303);
   await setSessionCookie({userId:row.id,email:row.email,role:row.role});if(!parsed.data.next)dest=row.role==="admin"?"/admin":row.role==="organizer"?"/organizer":"/dashboard";
  }
  return NextResponse.redirect(new URL(dest,request.url),303);
 }catch{return NextResponse.redirect(new URL("/login?error=Sign%20in%20failed",request.url),303);}
}
