import { NextResponse } from "next/server";
import { z } from "zod";
import { generateResetToken } from "@/lib/auth/password";
import { getLocalDatabase } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
export async function POST(request:Request){const parsed=z.object({email:z.string().email().max(254)}).safeParse(Object.fromEntries(await request.formData()));if(!parsed.success)return NextResponse.redirect(new URL("/reset-password?error=Enter%20a%20valid%20email",request.url),303);
 if(isSupabaseConfigured()){const supabase=await createServerSupabaseClient();const callback=new URL("/api/auth/reset/confirm",request.url).toString();await supabase.auth.resetPasswordForEmail(parsed.data.email,{redirectTo:callback});return NextResponse.redirect(new URL("/reset-password?message=If%20an%20account%20exists,%20a%20reset%20link%20was%20sent",request.url),303);}
 const db=getLocalDatabase();const row=db.prepare("SELECT user_id FROM local_credentials WHERE user_id=(SELECT id FROM profiles WHERE lower(email)=lower(?))").get<{user_id:string}>(parsed.data.email);if(!row)return NextResponse.redirect(new URL("/reset-password?message=If%20an%20account%20exists,%20a%20reset%20link%20was%20sent",request.url),303);
 const token=generateResetToken();const expiry=new Date(Date.now()+30*60*1000).toISOString();db.prepare("UPDATE local_credentials SET reset_token=?,reset_token_expires_at=?,updated_at=? WHERE user_id=?").run(token,expiry,new Date().toISOString(),row.user_id);return NextResponse.redirect(new URL(`/reset-password/confirm?token=${token}`,request.url),303);
}
