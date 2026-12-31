import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
})
const toHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes)).map(byte => byte.toString(16).padStart(2, '0')).join('')
const constantTimeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return reply(405, { success: false, error: 'Method not allowed.' })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const keyId = Deno.env.get('RAZORPAY_KEY_ID')
    const secret = Deno.env.get('RAZORPAY_KEY_SECRET')
    if (!url || !anon || !service || !keyId || !secret) return reply(500, { success: false, error: 'Supabase or Razorpay verification secret is missing.' })
    const auth = request.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ')) return reply(401, { success: false, error: 'Sign in to continue.' })
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
    const admin = createClient(url, service, { auth: { persistSession: false } })
    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData.user) return reply(401, { success: false, error: 'Your session is invalid.' })
    const body = await request.json().catch(() => ({}))
    const paymentId = typeof body.payment_id === 'string' ? body.payment_id : ''
    const razorpayOrderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id : ''
    const razorpayPaymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id : ''
    const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature : ''
    if (!paymentId || !razorpayOrderId || !razorpayPaymentId || !signature) return reply(400, { success: false, error: 'Payment verification fields are incomplete.' })
    const { data: payment, error: paymentError } = await admin.from('payments')
      .select('id,order_id,customer_id,provider_order_id,status')
      .eq('id', paymentId).maybeSingle()
    if (paymentError) throw paymentError
    if (!payment || payment.customer_id !== authData.user.id || payment.provider_order_id !== razorpayOrderId) {
      return reply(403, { success: false, error: 'Payment does not match your account or order.' })
    }
    if (payment.status === 'captured') return reply(200, { success: true, already_verified: true })
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${razorpayOrderId}|${razorpayPaymentId}`))
    const expected = toHex(signed)
    if (!constantTimeEqual(expected, signature.toLowerCase())) return reply(400, { success: false, error: 'Razorpay signature verification failed.' })

    // Confirm the provider's payment record as well; a valid checkout signature
    // alone must not be treated as proof that funds were captured.
    const providerResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
      headers: { Authorization: `Basic ${btoa(`${keyId}:${secret}`)}` },
    })
    const providerPayment = await providerResponse.json()
    if (!providerResponse.ok || providerPayment?.order_id !== razorpayOrderId) {
      return reply(400, { success: false, error: 'Razorpay payment could not be confirmed against this order.' })
    }
    if (providerPayment.status !== 'captured') {
      return reply(409, { success: false, error: `Razorpay payment status is ${providerPayment.status || 'unknown'}; the order has not been marked paid.` })
    }

    const now = new Date().toISOString()
    const { error: updatePaymentError } = await admin.from('payments').update({
      provider_payment_id: razorpayPaymentId,
      status: 'captured',
      verified_at: now,
    }).eq('id', payment.id)
    if (updatePaymentError) throw updatePaymentError
    const { error: updateOrderError } = await admin.from('orders').update({ payment_status: 'paid' }).eq('id', payment.order_id)
    if (updateOrderError) throw updateOrderError
    await admin.from('notifications').insert({
      user_id: authData.user.id,
      title: 'Payment confirmed',
      body: 'Your FreshFold order payment has been verified successfully.',
    })
    return reply(200, { success: true, payment_status: 'captured', order_payment_status: 'paid' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Payment verification failed.'
    console.error('verify-payment:', message)
    return reply(500, { success: false, error: message })
  }
})
