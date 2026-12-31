import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json(405, { success: false, error: 'Method not allowed.' })

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return json(500, { success: false, error: 'Supabase Edge Function secrets are not configured.' })
    }

    const authorization = request.headers.get('Authorization')
    if (!authorization?.startsWith('Bearer ')) {
      return json(401, { success: false, error: 'Authentication is required.' })
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData.user) return json(401, { success: false, error: 'Your session is invalid. Please sign in again.' })
    const user = authData.user

    const payload = await request.json().catch(() => null)
    const orderId = typeof payload?.order_id === 'string' ? payload.order_id : ''
    const afterImage = typeof payload?.after_image === 'string' ? payload.after_image : ''
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidPattern.test(orderId)) return json(400, { success: false, error: 'A valid order ID is required.' })
    if (!afterImage.startsWith(`orders/${orderId}/after/`)) {
      return json(400, { success: false, error: 'The after-treatment image path does not match this order.' })
    }

    const { data: order, error: orderError } = await adminClient
      .from('orders').select('id,shop_id,customer_id').eq('id', orderId).maybeSingle()
    if (orderError) throw orderError
    if (!order) return json(404, { success: false, error: 'Order not found.' })

    const { data: shop, error: shopError } = await adminClient
      .from('shop_profiles').select('id,owner_id').eq('id', order.shop_id).maybeSingle()
    if (shopError) throw shopError
    if (!shop || shop.owner_id !== user.id) {
      return json(403, { success: false, error: 'Only the shop assigned to this order can submit its after-treatment inspection.' })
    }

    const { data: afterPhoto, error: photoError } = await adminClient
      .from('clothing_photos')
      .select('id,storage_path,photo_stage,uploaded_by')
      .eq('order_id', orderId)
      .eq('storage_path', afterImage)
      .eq('photo_stage', 'after')
      .maybeSingle()
    if (photoError) throw photoError
    if (!afterPhoto || afterPhoto.uploaded_by !== user.id) {
      return json(403, { success: false, error: 'The uploaded after-treatment photo could not be verified.' })
    }

    const { data: signedFile, error: storageError } = await adminClient.storage
      .from('garment-inspections').createSignedUrl(afterImage, 60)
    if (storageError || !signedFile?.signedUrl) {
      return json(400, { success: false, error: 'The uploaded photograph is not available in private storage.' })
    }

    const { data: beforeRows, error: beforeError } = await adminClient
      .from('clothing_photos')
      .select('storage_path')
      .eq('order_id', orderId)
      .eq('photo_stage', 'before')
      .order('created_at', { ascending: false })
      .limit(1)
    if (beforeError) throw beforeError

    const values = {
      order_id: orderId,
      before_image: beforeRows?.[0]?.storage_path ?? null,
      after_image: afterImage,
      inspection_status: 'awaiting_customer',
      customer_decision: 'pending',
      reclean_status: null,
    }

    const { data: existing, error: existingError } = await adminClient
      .from('garment_inspections')
      .select('id')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (existingError) throw existingError

    const write = existing
      ? await adminClient.from('garment_inspections').update(values).eq('id', existing.id).select('id').single()
      : await adminClient.from('garment_inspections').insert(values).select('id').single()
    if (write.error) throw write.error

    const { error: notificationError } = await adminClient.from('notifications').insert({
      user_id: order.customer_id,
      title: 'Garment photos ready for review',
      body: 'Your shop has uploaded after-treatment photographs. Open Garment inspection to review the result.',
    })
    if (notificationError) console.error('Inspection notification could not be created:', notificationError.message)

    return json(200, {
      success: true,
      inspection_id: write.data.id,
      order_id: orderId,
      inspection_status: 'awaiting_customer',
      customer_decision: 'pending',
      human_review_required: true,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected inspection error.'
    console.error('inspect-garment:', message)
    return json(500, { success: false, error: message })
  }
})
