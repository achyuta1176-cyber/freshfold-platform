import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
})

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return reply(405, { success: false, error: 'Method not allowed.' })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const keyId = Deno.env.get('RAZORPAY_KEY_ID')
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')
    if (!url || !anon || !service || !keyId || !keySecret) {
      return reply(500, { success: false, error: 'Supabase or Razorpay server secrets are not configured.' })
    }
    const auth = request.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return reply(401, { success: false, error: 'Sign in to continue.' })
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
    const admin = createClient(url, service, { auth: { persistSession: false } })
    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData.user) return reply(401, { success: false, error: 'Your session is invalid.' })
    const body = await request.json().catch(() => ({}))
    const orderId = typeof body.order_id === 'string' ? body.order_id : ''
    if (!orderId) return reply(400, { success: false, error: 'Order ID is required.' })
    const { data: order, error: orderError } = await admin.from('orders')
      .select('id,customer_id,estimated_total,final_total,currency,payment_status')
      .eq('id', orderId).maybeSingle()
    if (orderError) throw orderError
    if (!order || order.customer_id !== authData.user.id) return reply(403, { success: false, error: 'This order does not belong to your account.' })
    if (order.payment_status === 'paid') return reply(409, { success: false, error: 'This order is already paid.' })
    const amountRupees = Number(order.final_total ?? order.estimated_total ?? 0)
    const amountPaise = Math.round(amountRupees * 100)
    if (!Number.isFinite(amountPaise) || amountPaise < 100) return reply(400, { success: false, error: 'The order total must be at least ₹1.00 before payment.' })
    const currency = String(order.currency || 'INR').trim().toUpperCase()
    const razorpayResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: amountPaise, currency, receipt: `ff-${order.id.slice(0, 24)}` }),
    })
    const razorpayOrder = await razorpayResponse.json()
    if (!razorpayResponse.ok) return reply(502, { success: false, error: razorpayOrder?.error?.description || 'Razorpay could not create the order.' })
    const { data: payment, error: paymentError } = await admin.from('payments').insert({
      order_id: order.id,
      customer_id: authData.user.id,
      provider: 'razorpay',
      provider_order_id: razorpayOrder.id,
      amount: amountRupees,
      currency,
      status: 'created',
    }).select('id').single()
    if (paymentError) throw paymentError
    const { error: orderUpdateError } = await admin.from('orders').update({ payment_status: 'pending' }).eq('id', order.id)
    if (orderUpdateError) throw orderUpdateError
    return reply(200, {
      success: true,
      payment_id: payment.id,
      razorpay_order_id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency,
      key_id: keyId,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to create payment order.'
    console.error('create-payment-order:', message)
    return reply(500, { success: false, error: message })
  }
})
