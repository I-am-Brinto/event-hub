import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError,requireAuth } from "@/lib/auth/session";
import { createCategory,listCategories } from "@/services/category.service";
import { getErrorStatusCode } from "@/services/errors";
export async function GET(){try{return NextResponse.json({data:await listCategories(),error:null});}catch(e){return NextResponse.json({data:null,error:e instanceof Error?e.message:"Could not list categories"},{status:getErrorStatusCode(e)});}}
export async function POST(request:Request){try{const {user}=await requireAuth(["admin"]);const p=z.object({name:z.string().trim().min(2).max(60),slug:z.string().trim().max(70).optional(),icon:z.string().max(40).nullable().optional(),description:z.string().max(500).nullable().optional()}).safeParse(await request.json());if(!p.success)return NextResponse.json({data:null,error:p.error.issues[0]?.message||"Invalid category"},{status:400});return NextResponse.json({data:await createCategory(p.data,user),error:null},{status:201});}catch(e){return NextResponse.json({data:null,error:e instanceof Error?e.message:"Category creation failed"},{status:e instanceof AuthError?e.statusCode:getErrorStatusCode(e)});}}
