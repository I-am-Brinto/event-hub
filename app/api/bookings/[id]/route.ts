import { NextResponse } from "next/server";
import { AuthError, requireAuth } from "@/lib/auth/session";
import { cancelBooking } from "@/services/booking.service";
import { getErrorStatusCode } from "@/services/errors";
export async function DELETE(_request:Request,{params}:{params:Promise<{id:string}>}){try{const {user}=await requireAuth();const booking=await cancelBooking((await params).id,user);return NextResponse.json({data:booking,error:null});}catch(e){return NextResponse.json({data:null,error:e instanceof Error?e.message:"Cancellation failed"},{status:e instanceof AuthError?e.statusCode:getErrorStatusCode(e)});}}
