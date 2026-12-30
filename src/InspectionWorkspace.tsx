import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, ImagePlus, RefreshCw, RotateCcw, ShieldCheck, Upload, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Role } from '../lib/types'

type OrderRow = { id: string; order_number: number; status: string; created_at: string }
type PhotoRow = { id: string; order_id: string; storage_path: string; photo_stage: 'before'|'after'|'damage'; view_side?: 'front'|'back'|'detail'; created_at: string; uploaded_by: string|null }
type GalleryPhoto = PhotoRow & { url: string }
type Side = 'front'|'back'|'detail'
const sides: Side[] = ['front','back','detail']

export default function InspectionWorkspace({ role }: { role: Role }) {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [selectedOrder, setSelectedOrder] = useState('')
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [side, setSide] = useState<Side>('front')
  const [file, setFile] = useState<File|null>(null)
  const [preview, setPreview] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [webcamOpen, setWebcamOpen] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [decisionBusy, setDecisionBusy] = useState(false)
  const videoRef = useRef<HTMLVideoElement|null>(null)
  const streamRef = useRef<MediaStream|null>(null)
  const isCustomer = role === 'customer'
  const stage: 'before'|'after' = isCustomer ? 'before' : 'after'

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setWebcamOpen(false)
  }, [])

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach(track => track.stop())
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  const refreshOrders = useCallback(async () => {
    if (!supabase) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setMessage('Please sign in again.'); return }
    let result: any
    if (isCustomer) {
      result = await supabase.from('orders').select('id,order_number,status,created_at').eq('customer_id', user.id).order('created_at', { ascending: false })
    } else if (role === 'shop_owner') {
      const { data: shop, error: shopError } = await supabase.from('shop_profiles').select('id').eq('owner_id', user.id).maybeSingle()
      if (shopError) throw shopError
      if (!shop) { setMessage('Your approved shop profile was not found.'); return }
      result = await supabase.from('orders').select('id,order_number,status,created_at').eq('shop_id', shop.id).order('created_at', { ascending: false })
    } else {
      setMessage('Inspection uploads are available to customer and laundry-shop accounts.')
      return
    }
    if (result.error) throw result.error
    const rows = (result.data ?? []) as OrderRow[]
    setOrders(rows)
    setSelectedOrder(current => rows.some(row => row.id === current) ? current : (rows[0]?.id ?? ''))
  }, [isCustomer, role])

  const refreshPhotos = useCallback(async () => {
    if (!supabase || !selectedOrder) { setPhotos([]); return }
    const { data, error } = await supabase.from('clothing_photos')
      .select('id,order_id,storage_path,photo_stage,view_side,created_at,uploaded_by')
      .eq('order_id', selectedOrder).order('created_at', { ascending: false })
    if (error) throw error
    const rows = (data ?? []) as PhotoRow[]
    const signed = await Promise.all(rows.map(async row => {
      const { data: urlData, error: urlError } = await supabase!.storage.from('garment-inspections').createSignedUrl(row.storage_path, 60 * 20)
      return urlError || !urlData ? null : { ...row, url: urlData.signedUrl }
    }))
    setPhotos(signed.filter(Boolean) as GalleryPhoto[])
  }, [selectedOrder])

  useEffect(() => { void refreshOrders().catch(error => setMessage(error.message || 'Could not load orders.')) }, [refreshOrders])
  useEffect(() => { void refreshPhotos().catch(error => setMessage(error.message || 'Could not load garment photos.')) }, [refreshPhotos])

  const chooseFile = (picked?: File) => {
    if (!picked) return
    if (!picked.type.startsWith('image/')) { setMessage('Please choose an image.'); return }
    if (picked.size > 12 * 1024 * 1024) { setMessage('Choose an image smaller than 12 MB.'); return }
    if (preview) URL.revokeObjectURL(preview)
    setFile(picked)
    setPreview(URL.createObjectURL(picked))
    setMessage('')
  }

  const openCamera = async () => {
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Webcam capture is unavailable in this browser. Use Upload Photo or Take Photo instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      streamRef.current = stream
      setWebcamOpen(true)
      window.setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play() } }, 50)
    } catch {
      setCameraError('Camera access was blocked or unavailable. Allow camera permission, use HTTPS, or choose Upload Photo.')
    }
  }

  const captureFrame = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) { setCameraError('Camera is still starting. Please wait a moment.'); return }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) { setCameraError('Could not capture this frame.'); return }
    context.drawImage(video, 0, 0)
    canvas.toBlob(blob => {
      if (!blob) { setCameraError('Could not create the photograph.'); return }
      chooseFile(new File([blob], `freshfold-${side}-${Date.now()}.jpg`, { type: 'image/jpeg' }))
      stopCamera()
    }, 'image/jpeg', 0.9)
  }

  const upload = async () => {
    if (!supabase || !file || !selectedOrder) return
    setBusy(true); setMessage('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Please sign in again.')
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const path = `orders/${selectedOrder}/${stage}/${side}/${Date.now()}-${crypto.randomUUID()}.${ext}`
      const { error: storageError } = await supabase.storage.from('garment-inspections').upload(path, file, { upsert: false, contentType: file.type })
      if (storageError) throw storageError
      const { error: rowError } = await supabase.from('clothing_photos').insert({
        order_id: selectedOrder, storage_path: path, photo_stage: stage, view_side: side, uploaded_by: user.id
      })
      if (rowError) {
        await supabase.storage.from('garment-inspections').remove([path])
        throw rowError
      }
      if (stage === 'after') {
        const { data: existing, error: inspectionReadError } = await supabase.from('ai_inspections')
          .select('id').eq('order_id', selectedOrder).order('created_at', { ascending: false }).limit(1).maybeSingle()
        if (inspectionReadError) throw inspectionReadError
        const { data: beforeRows, error: beforeReadError } = await supabase.from('clothing_photos')
          .select('storage_path').eq('order_id', selectedOrder).eq('photo_stage', 'before')
          .order('created_at', { ascending: false }).limit(1)
        if (beforeReadError) throw beforeReadError
        const inspectionValues = {
          order_id: selectedOrder,
          before_image: beforeRows?.[0]?.storage_path ?? null,
          after_image: path,
          ai_status: 'awaiting_customer',
          customer_decision: 'pending',
          reclean_status: null
        }
        const inspectionWrite = existing
          ? await supabase.from('ai_inspections').update(inspectionValues).eq('id', existing.id)
          : await supabase.from('ai_inspections').insert(inspectionValues)
        if (inspectionWrite.error) throw inspectionWrite.error
      }
      setFile(null); if (preview) URL.revokeObjectURL(preview); setPreview('')
      setMessage('Photograph uploaded securely.')
      await refreshPhotos()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Upload failed. Check the private bucket and its Storage policies.')
    } finally { setBusy(false) }
  }

  const customerDecision = async (decision: 'approved'|'reclean_requested') => {
    if (!supabase || !selectedOrder) return
    setDecisionBusy(true); setMessage('')
    try {
      const { data: row, error: readError } = await supabase.from('ai_inspections')
        .select('id').eq('order_id', selectedOrder).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (readError) throw readError
      if (!row) throw new Error('The shop has not submitted an inspection record for this order yet.')
      const update = decision === 'approved'
        ? { customer_decision: 'approved' }
        : { customer_decision: 'reclean_requested', reclean_status: 'requested' }
      const { error } = await supabase.from('ai_inspections').update(update).eq('id', row.id)
      if (error) throw error
      setMessage(decision === 'approved' ? 'You approved the inspection.' : 'Your re-cleaning request was sent to the shop.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save your decision. Check the ai_inspections table policies.') }
    finally { setDecisionBusy(false) }
  }

  const cancelPreview = () => {
    if (preview) URL.revokeObjectURL(preview)
    setPreview(''); setFile(null)
  }

  return <div className="inspection-workspace">
    <section className="feature-panel">
      <div className="feature-heading"><div><span className="panel-icon"><Camera size={18}/></span><div><h2>{isCustomer ? 'Customer garment inspection' : 'Shop quality inspection'}</h2><p>{isCustomer ? 'Photograph your garment before handing it over.' : 'Photograph the garment after cleaning for customer review.'}</p></div></div><span className="demo-tag">SECURE PHOTO WORKFLOW</span></div>
      {!supabase && <div className="notice notice-info">Connect Supabase to use garment photo uploads.</div>}
      <label className="inspection-label">Select an order</label>
      <select className="inspection-select" value={selectedOrder} onChange={event => { setSelectedOrder(event.target.value); cancelPreview() }}>
        <option value="">Choose an order</option>
        {orders.map(order => <option key={order.id} value={order.id}>Order #{order.order_number} · {order.status}</option>)}
      </select>
      {orders.length === 0 && <p className="feature-muted">No live orders are available for this account yet. Demo orders are not shown here.</p>}
      <div className="inspection-side-tabs">{sides.map(item => <button type="button" key={item} className={side===item?'inspection-tab active':'inspection-tab'} onClick={()=>setSide(item)}>{item[0].toUpperCase()+item.slice(1)}</button>)}</div>
      <div className="inspection-actions">
        <button type="button" className="button button-gold" disabled={!selectedOrder || busy} onClick={()=>void openCamera()}><Camera size={16}/> Take Photo</button>
        <label className="button button-outline upload-label"><ImagePlus size={16}/> Upload Photo<input type="file" accept="image/*" onChange={event=>chooseFile(event.target.files?.[0])}/></label>
        <label className="button button-outline upload-label mobile-capture"><Camera size={16}/> Phone camera<input type="file" accept="image/*" capture="environment" onChange={event=>chooseFile(event.target.files?.[0])}/></label>
      </div>
      {cameraError && <div className="notice notice-info">{cameraError}</div>}
      {webcamOpen && <div className="camera-preview"><video ref={videoRef} autoPlay playsInline muted/><div className="inspection-actions"><button className="button button-gold" onClick={captureFrame}><Camera size={16}/> Capture</button><button className="button button-outline" onClick={stopCamera}><X size={16}/> Cancel</button></div></div>}
      {preview && <div className="photo-review"><img src={preview} alt="Garment photograph preview"/><div><strong>Review photograph · {side}</strong><p className="feature-muted">This photo has not been uploaded yet. Retake or upload when ready.</p><div className="inspection-actions"><button className="button button-gold" disabled={busy} onClick={()=>void upload()}><Upload size={16}/>{busy?'Uploading…':'Confirm & upload'}</button><button className="button button-outline" disabled={busy} onClick={cancelPreview}><RotateCcw size={16}/> Retake / discard</button></div></div></div>}
      {message && <div className="notice notice-info" role="status">{message}</div>}
      <p className="feature-muted"><ShieldCheck size={15}/> Photos are stored in the private <strong>garment-inspections</strong> bucket. Access depends on your Supabase Storage and table policies.</p>
    </section>
    <section className="feature-panel">
      <div className="feature-heading"><div><span className="panel-icon"><ImagePlus size={18}/></span><div><h2>Inspection photo gallery</h2><p>Before-cleaning and after-cleaning photographs for this order.</p></div></div><button className="icon-button" title="Refresh photos" onClick={()=>void refreshPhotos()}><RefreshCw size={16}/></button></div>
      {!selectedOrder ? <p className="feature-muted">Select an order to view its photographs.</p> : photos.length===0 ? <p className="feature-muted">No inspection photographs have been uploaded for this order yet.</p> : <div className="inspection-gallery">{photos.map(photo=><article className="inspection-photo" key={photo.id}><img src={photo.url} alt={`${photo.photo_stage} ${photo.view_side||'garment'} photograph`}/><div><strong>{photo.photo_stage==='before'?'Before cleaning':'After cleaning'} · {photo.view_side||'Photo'}</strong><small>{new Date(photo.created_at).toLocaleString()}</small></div></article>)}</div>}
      {isCustomer && <div className="inspection-decision"><h3>Review the shop's result</h3><p className="feature-muted">After the shop uploads its after-cleaning photographs and inspection record, approve the result or request re-cleaning.</p><div className="inspection-actions"><button className="button button-gold" disabled={!selectedOrder||decisionBusy} onClick={()=>void customerDecision('approved')}><CheckCircle2 size={16}/> Approve</button><button className="button button-outline" disabled={!selectedOrder||decisionBusy} onClick={()=>void customerDecision('reclean_requested')}><RotateCcw size={16}/> Request re-cleaning</button></div></div>}
    </section>
  </div>
}
