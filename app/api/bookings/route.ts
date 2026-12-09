import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireAuth } from "@/lib/auth/session";
import { createBooking } from "@/services/booking.service";
import { getErrorStatusCode } from "@/services/errors";

const bookingSchema = z.object({
  event_id: z.string().min(1),
  ticket_type_id: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(20),
});

export async function POST(request: Request) {
  try {
    const { user } = await requireAuth(["attendee", "organizer", "admin"]);
    const type = request.headers.get("content-type") || "";
    const raw = type.includes("application/json") ? await request.json() : Object.fromEntries(await request.formData());
    const parsed = bookingSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({data:null,error:parsed.error.issues[0]?.message||"Invalid booking"},{status:400});
    const booking = await createBooking({userId:user.id,eventId:parsed.data.event_id,ticketTypeId:parsed.data.ticket_type_id,quantity:parsed.data.quantity});
    if (type.includes("application/json")) return NextResponse.json({data:booking,error:null},{status:201});
    return NextResponse.redirect(new URL(`/dashboard?booking=${encodeURIComponent(booking.booking_reference)}`, request.url), 303);
  } catch (error) {
    const status = error instanceof AuthError ? error.statusCode : getErrorStatusCode(error);
    const message = error instanceof Error ? error.message : "Booking failed";
    if (!(request.headers.get("content-type")||"").includes("application/json")) {
      return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(message)}`, request.url), 303);
    }
    return NextResponse.json({data:null,error:message},{status});
  }
}
