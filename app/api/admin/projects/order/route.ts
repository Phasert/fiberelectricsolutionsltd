import { NextResponse } from "next/server";
import { z } from "zod";
import { requestHasTrustedOrigin, verifyAdminSession } from "@/lib/auth/session";
import { reorderProjects } from "@/lib/projects/repository";
import { invalidatePublicProjects } from "@/lib/projects/public-cache";
import { invalidatePublicHomepageFeatured } from "@/lib/featured/public-cache";

const orderSchema = z.object({ ids: z.array(z.string().trim().min(1).max(128)).min(1).max(500) })
  .refine((value) => new Set(value.ids).size === value.ids.length, "Duplicate project ids.");

export async function PUT(request: Request) {
  if (!requestHasTrustedOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const admin = await verifyAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "The project order is invalid." }, { status: 400 });
  try {
    await reorderProjects(parsed.data.ids, admin.uid);
    invalidatePublicProjects();
    invalidatePublicHomepageFeatured();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "PROJECT_NOT_FOUND") return NextResponse.json({ error: "One of these projects no longer exists. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "The project order could not be saved." }, { status: 500 });
  }
}
