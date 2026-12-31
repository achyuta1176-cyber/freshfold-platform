
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error("Supabase server configuration is incomplete.");
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Authentication required." }, 401);
    }

    // Verify the signed-in user using their access token.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: authorization },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: "Invalid or expired session." }, 401);
    }

    // Server-only client. Never expose this key to the frontend.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const body = await req.json();
    const orderId = body.order_id;
    const afterImage = body.after_image;

    if (
      typeof orderId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)
    ) {
      return jsonResponse({ error: "A valid order_id is required." }, 400);
    }

    if (
      typeof afterImage !== "string" ||
      afterImage.length > 1024 ||
      !afterImage.startsWith(`orders/${orderId}/after/`)
    ) {
      return jsonResponse({ error: "Invalid after-cleaning photo path." }, 400);
    }

    // Confirm that the order exists.
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, customer_id, shop_id")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return jsonResponse({ error: "Order not found." }, 404);
    }

    // Only the owner of the relevant shop or an administrator can submit
    // the after-cleaning inspection.
    const { data: shop, error: shopError } = await admin
      .from("shop_profiles")
      .select("id, owner_id")
      .eq("id", order.shop_id)
      .maybeSingle();

    if (shopError) throw shopError;

    let authorized = shop?.owner_id === user.id;

    if (!authorized) {
      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      authorized = profile?.role === "admin";
    }

    if (!authorized) {
      return jsonResponse(
        { error: "You are not authorized to inspect this order." },
        403,
      );
    }

    // Confirm that the after-cleaning photo was actually uploaded
    // and registered against this order by an authorized uploader.
    const { data: afterPhoto, error: afterError } = await admin
      .from("clothing_photos")
      .select("storage_path, photo_stage, uploaded_by")
      .eq("order_id", orderId)
      .eq("storage_path", afterImage)
      .eq("photo_stage", "after")
      .maybeSingle();

    if (afterError) throw afterError;

    if (
      !afterPhoto ||
      (afterPhoto.uploaded_by !== user.id && shop?.owner_id !== user.id)
    ) {
      return jsonResponse(
        { error: "The after-cleaning photo could not be verified." },
        403,
      );
    }

    // Check that the uploaded image exists in the private bucket.
    const { data: storedPhoto, error: storageError } = await admin.storage
      .from("garment-inspections")
      .createSignedUrl(afterImage, 60);

    if (storageError || !storedPhoto?.signedUrl) {
      return jsonResponse(
        { error: "The after-cleaning photo is not available in private storage." },
        400,
      );
    }

    // Find the latest customer before-cleaning photo, if available.
    const { data: beforePhotos, error: beforeError } = await admin
      .from("clothing_photos")
      .select("storage_path")
      .eq("order_id", orderId)
      .eq("photo_stage", "before")
      .order("created_at", { ascending: false })
      .limit(1);

    if (beforeError) throw beforeError;

    const beforeImage = beforePhotos?.[0]?.storage_path ?? null;

    // Reuse the latest inspection record if one exists.
    const { data: existing, error: existingError } = await admin
      .from("ai_inspections")
      .select("id")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingError) throw existingError;

    const inspectionData = {
      order_id: orderId,
      before_image: beforeImage,
      after_image: afterImage,
      ai_status: "awaiting_customer",
      customer_decision: "pending",
      reclean_status: null,
      ai_explanation: null,
    };

    let inspectionId: string;

    if (existing) {
      const { data, error } = await admin
        .from("ai_inspections")
        .update(inspectionData)
        .eq("id", existing.id)
        .select("id")
        .single();

      if (error) throw error;
      inspectionId = data.id;
    } else {
      const { data, error } = await admin
        .from("ai_inspections")
        .insert(inspectionData)
        .select("id")
        .single();

      if (error) throw error;
      inspectionId = data.id;
    }

    return jsonResponse({
      success: true,
      message: "Garment inspection submitted successfully.",
      inspection_id: inspectionId,
      order_id: orderId,
      before_image: beforeImage,
      after_image: afterImage,
      status: "awaiting_customer",
      human_review_required: true,
    });
  } catch (error) {
    console.error("inspect-garment error:", error);

    return jsonResponse(
      {
        error: error instanceof Error
          ? error.message
          : "Garment inspection failed.",
      },
      500,
    );
  }
});
