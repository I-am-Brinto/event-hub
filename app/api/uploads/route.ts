import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {z} from "zod";
import { AuthError, requireAuth } from "@/lib/auth/session";
import { getDbMode } from "@/lib/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getErrorStatusCode } from "@/services/errors";
const ALLOWED=new Map([["image/jpeg","jpg"],["image/png","png"],["image/webp","webp"],["image/gif","gif"]]);
const uploadSchema=z.instanceof(File).refine(file=>ALLOWED.has(file.type),"Use a JPEG, PNG, WebP, or GIF image").refine(file=>file.size>0&&file.size<=5*1024*1024,"Image must be no larger than 5 MB");
function validSignature(mime:string,b:Uint8Array){if(mime==="image/jpeg")return b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217;if(mime==="image/png")return [137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x);if(mime==="image/gif")return new TextDecoder().decode(b.slice(0,6)).startsWith("GIF8");return b[0]===82&&b[1]===73&&b[2]===70&&b[3]===70&&new TextDecoder().decode(b.slice(8,12))==="WEBP";}
export async function POST(request:Request){try{await requireAuth(["organizer","admin"]);const form=await request.formData();const parsed=uploadSchema.safeParse(form.get("file"));if(!parsed.success)return NextResponse.json({data:null,error:parsed.error.issues[0]?.message||"An image file is required"},{status:400});const file=parsed.data;const ext=ALLOWED.get(file.type)!;const bytes=new Uint8Array(await file.arrayBuffer());if(!validSignature(file.type,bytes))return NextResponse.json({data:null,error:"File contents do not match the selected image type"},{status:400});const key=`events/${crypto.randomUUID()}.${ext}`;let url:string;if(getDbMode()==="supabase"){const supabase=await createServerSupabaseClient();const {data,error}=await supabase.storage.from("event-assets").upload(key,bytes,{contentType:file.type,upsert:false});if(error||!data)return NextResponse.json({data:null,error:error?.message||"Upload failed"},{status:500});url=supabase.storage.from("event-assets").getPublicUrl(data.path).data.publicUrl;}else{const filename=path.basename(key);const target=path.join(process.cwd(),"public","uploads",filename);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,bytes,{flag:"wx"});url=`/uploads/${filename}`;}return NextResponse.json({data:{url},error:null},{status:201});}catch(e){return NextResponse.json({data:null,error:e instanceof Error?e.message:"Upload failed"},{status:e instanceof AuthError?e.statusCode:getErrorStatusCode(e)});}}
