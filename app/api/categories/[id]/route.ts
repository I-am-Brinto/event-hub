import { NextResponse } from "next/server";
import { AuthError,requireAuth } from "@/lib/auth/session";
import { deleteCategory } from "@/services/category.service";
import { getErrorStatusCode } from "@/services/errors";
export async function DELETE(_r:Request,{params}:{params:Promise<{id:string}>}){try{const {user}=await requireAuth(["admin"]);return NextResponse.json({data:await deleteCategory((await params).id,user),error:null});}catch(e){return NextResponse.json({data:null,error:e instanceof Error?e.message:"Delete failed"},{status:e instanceof AuthError?e.statusCode:getErrorStatusCode(e)});}}
