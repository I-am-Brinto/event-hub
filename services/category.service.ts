import crypto from "node:crypto";
import type { Category, Profile } from "@/types";
import { requireAuth } from "@/lib/auth/session";
import { getDbMode, getLocalDatabase } from "@/lib/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { ServiceError } from "./errors";

export { ServiceError };

export interface CreateCategoryInput {
  name: string;
  slug?: string;
  icon?: string | null;
  description?: string | null;
}

async function resolveAdminActor(actor?: Profile | null): Promise<Profile> {
  if (actor === undefined) {
    const { user } = await requireAuth(["admin"]);
    return user;
  }
  if (!actor) {
    throw new ServiceError("Authentication required", 401);
  }
  if (actor.role !== "admin") {
    throw new ServiceError("Admin permissions required", 403);
  }
  return actor;
}

/**
 * Lists all event categories sorted alphabetically by name.
 */
export async function listCategories(): Promise<Category[]> {
  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, slug, icon, description, created_at")
      .order("name", { ascending: true });

    if (error) {
      throw new ServiceError(`Failed to list categories: ${error.message}`, 500);
    }
    return (data ?? []) as Category[];
  }

  const db = getLocalDatabase();
  return db
    .prepare(
      `SELECT id, name, slug, icon, description, created_at
       FROM categories
       ORDER BY name ASC`
    )
    .all<Category>();
}

/**
 * Creates a new category (Admin only) with unique slug and name enforcement.
 */
export async function createCategory(
  input: CreateCategoryInput,
  actor?: Profile | null
): Promise<Category> {
  await resolveAdminActor(actor);

  const name = input.name?.trim();
  if (!name || name.length < 2) {
    throw new ServiceError("Category name must be at least 2 characters long", 400);
  }

  const slug = slugify(input.slug?.trim() || name);
  if (!slug) {
    throw new ServiceError("Category slug is invalid", 400);
  }

  const icon = input.icon?.trim() || null;
  const description = input.description?.trim() || null;

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: existing } = await supabase
      .from("categories")
      .select("id, name, slug")
      .or(`slug.eq.${slug},name.eq.${name}`)
      .limit(1);

    if (existing && existing.length > 0) {
      throw new ServiceError(
        "A category with this name or slug already exists",
        409
      );
    }

    const { data, error } = await supabase
      .from("categories")
      .insert({
        name,
        slug,
        icon,
        description,
      })
      .select("id, name, slug, icon, description, created_at")
      .single<Category>();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new ServiceError(
          "A category with this name or slug already exists",
          409
        );
      }
      throw new ServiceError(
        error?.message || "Failed to create category",
        500
      );
    }

    return data;
  }

  const db = getLocalDatabase();
  const conflict = db
    .prepare(
      `SELECT id FROM categories WHERE lower(slug) = lower(?) OR lower(name) = lower(?) LIMIT 1`
    )
    .get<{ id: string }>(slug, name);

  if (conflict) {
    throw new ServiceError(
      "A category with this name or slug already exists",
      409
    );
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO categories (id, name, slug, icon, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, name, slug, icon, description, createdAt);

  const created = db
    .prepare(
      `SELECT id, name, slug, icon, description, created_at FROM categories WHERE id = ?`
    )
    .get<Category>(id);

  if (!created) {
    throw new ServiceError("Failed to read created category", 500);
  }

  return created;
}

/**
 * Deletes a category (Admin only) after verifying no events depend on it.
 */
export async function deleteCategory(
  id: string,
  actor?: Profile | null
): Promise<{ deleted: true; id: string }> {
  await resolveAdminActor(actor);

  const categoryId = id?.trim();
  if (!categoryId) {
    throw new ServiceError("Category id is required", 400);
  }

  if (getDbMode() === "supabase") {
    const supabase = await createServerSupabaseClient();

    const { data: existing, error: fetchError } = await supabase
      .from("categories")
      .select("id")
      .eq("id", categoryId)
      .maybeSingle<{ id: string }>();

    if (fetchError) {
      throw new ServiceError(fetchError.message, 500);
    }
    if (!existing) {
      throw new ServiceError("Category not found", 404);
    }

    const { count, error: countError } = await supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("category_id", categoryId);

    if (countError) {
      throw new ServiceError(countError.message, 500);
    }
    if ((count ?? 0) > 0) {
      throw new ServiceError(
        "Cannot delete category while events are assigned to it",
        409
      );
    }

    const { error: deleteError } = await supabase
      .from("categories")
      .delete()
      .eq("id", categoryId);

    if (deleteError) {
      throw new ServiceError(deleteError.message, 500);
    }

    return { deleted: true, id: categoryId };
  }

  const db = getLocalDatabase();
  const existing = db
    .prepare("SELECT id FROM categories WHERE id = ?")
    .get<{ id: string }>(categoryId);

  if (!existing) {
    throw new ServiceError("Category not found", 404);
  }

  const dependentRow = db
    .prepare("SELECT COUNT(*) AS count FROM events WHERE category_id = ?")
    .get<{ count: number }>(categoryId);

  if (Number(dependentRow?.count ?? 0) > 0) {
    throw new ServiceError(
      "Cannot delete category while events are assigned to it",
      409
    );
  }

  db.prepare("DELETE FROM categories WHERE id = ?").run(categoryId);
  return { deleted: true, id: categoryId };
}
