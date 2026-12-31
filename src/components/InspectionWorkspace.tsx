import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
  Sparkles,
  AlertCircle
} from 'lucide-react'

import { supabase } from '../lib/supabase'
import type { Role } from '../lib/types'

type OrderRow = {
  id: string
  order_number: number
  status: string
  created_at: string
}

type PhotoRow = {
  id: string
  order_id: string
  storage_path: string
  photo_stage: 'before' | 'after' | 'damage'
  view_side?: 'front' | 'back' | 'detail'
  created_at: string
  uploaded_by: string | null
}

type GalleryPhoto = PhotoRow & {
  url: string
}

type Side = 'front' | 'back' | 'detail'

type AIReport = {
  garment_category?: string
  fabric_estimate?: string
  visible_condition?: string
  summary?: string
  recommended_care?: string
  confidence?: number
  detected_stains?: Array<{
    description: string
    location: string
    certainty: string
  }>
  visible_damage?: Array<{
    description: string
    location: string
    certainty: string
  }>
}

const sides: Side[] = ['front', 'back', 'detail']
const MAX_FILE_SIZE = 12 * 1024 * 1024

export default function InspectionWorkspace({
  role
}: {
  role: Role
}) {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [selectedOrder, setSelectedOrder] = useState('')
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [side, setSide] = useState<Side>('front')

  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')

  const [message, setMessage] = useState('')
  const [cameraError, setCameraError] = useState('')
  const [busy, setBusy] = useState(false)
  const [decisionBusy, setDecisionBusy] = useState(false)
  const [webcamOpen, setWebcamOpen] = useState(false)

  const [aiReport, setAiReport] = useState<AIReport | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const previewRef = useRef('')

  const isCustomer = role === 'customer'

  const stage: 'before' | 'after' = isCustomer
    ? 'before'
    : 'after'

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }

    setWebcamOpen(false)
  }, [])

  const clearPreview = useCallback(() => {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current)
      previewRef.current = ''
    }

    setPreview('')
    setFile(null)
  }, [])

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(track => track.stop())

      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current)
      }
    }
  }, [])

  // LOAD CUSTOMER OR SHOP ORDERS
  const refreshOrders = useCallback(async () => {
    if (!supabase) {
      setMessage('Supabase is not configured.')
      return
    }

    const {
      data: { user },
      error: authError
    } = await supabase.auth.getUser()

    if (authError) throw authError

    if (!user) {
      setMessage('Please sign in again.')
      return
    }

    let result: any

    if (isCustomer) {
      result = await supabase
        .from('orders')
        .select('id,order_number,status,created_at')
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false })
    } else if (role === 'shop_owner') {
      const { data: shop, error: shopError } = await supabase
        .from('shop_profiles')
        .select('id')
        .eq('owner_id', user.id)
        .maybeSingle()

      if (shopError) throw shopError

      if (!shop) {
        setMessage('Your approved shop profile was not found.')
        setOrders([])
        return
      }

      result = await supabase
        .from('orders')
        .select('id,order_number,status,created_at')
        .eq('shop_id', shop.id)
        .order('created_at', { ascending: false })
    } else {
      setMessage(
        'Inspection is available to customer and laundry-shop accounts.'
      )
      setOrders([])
      return
    }

    if (result.error) throw result.error

    const rows = (result.data ?? []) as OrderRow[]

    setOrders(rows)

    setSelectedOrder(current =>
      rows.some(row => row.id === current)
        ? current
        : (rows[0]?.id ?? '')
    )
  }, [isCustomer, role])

  // LOAD PHOTOGRAPHS
  const refreshPhotos = useCallback(async () => {
    // Store Supabase in a local constant so TypeScript
    // can safely verify it is not null inside async callbacks.
    const client = supabase

    if (!client || !selectedOrder) {
      setPhotos([])
      return
    }

    const { data, error } = await client
      .from('clothing_photos')
      .select(
        'id,order_id,storage_path,photo_stage,view_side,created_at,uploaded_by'
      )
      .eq('order_id', selectedOrder)
      .order('created_at', { ascending: false })

    if (error) throw error

    const rows = (data ?? []) as PhotoRow[]

    const signed = await Promise.all(
      rows.map(async (row): Promise<GalleryPhoto | null> => {
        const { data: urlData, error: urlError } =
          await client.storage
            .from('garment-inspections')
            .createSignedUrl(row.storage_path, 60 * 20)

        if (urlError || !urlData) {
          console.error('Photo URL error:', urlError)
          return null
        }

        return {
          ...row,
          url: urlData.signedUrl
        }
      })
    )

    setPhotos(signed.filter(
      (photo): photo is GalleryPhoto => photo !== null
    ))
  }, [selectedOrder])

  useEffect(() => {
    void refreshOrders().catch(error => {
      console.error('Order loading error:', error)
      setMessage(error.message || 'Could not load orders.')
    })
  }, [refreshOrders])

  useEffect(() => {
    void refreshPhotos().catch(error => {
      console.error('Photo loading error:', error)
      setMessage(error.message || 'Could not load photographs.')
    })
  }, [refreshPhotos])

  // SELECT AND VALIDATE PHOTOGRAPH
  const chooseFile = (picked?: File) => {
    if (!picked) return

    if (!picked.type.startsWith('image/')) {
      setMessage('Please select a valid image.')
      return
    }

    if (picked.size > MAX_FILE_SIZE) {
      setMessage('Please choose an image smaller than 12 MB.')
      return
    }

    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current)
    }

    const nextPreview = URL.createObjectURL(picked)

    previewRef.current = nextPreview
    setFile(picked)
    setPreview(nextPreview)
    setMessage('')
    setAiError('')
  }

  // OPEN DESKTOP WEBCAM
  const openCamera = async () => {
    setCameraError('')

    if (!selectedOrder) {
      setCameraError('Please select an order first.')
      return
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera unavailable. Use Upload Photo or Phone Camera.'
      )
      return
    }

    stopCamera()

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' }
        },
        audio: false
      })

      streamRef.current = stream
      setWebcamOpen(true)
    } catch (error) {
      console.error('Camera error:', error)

      setCameraError(
        'Camera permission denied or camera unavailable. Allow camera access and try again.'
      )
    }
  }

  // CONNECT WEBCAM STREAM AFTER VIDEO ELEMENT RENDERS
  useEffect(() => {
    if (!webcamOpen || !videoRef.current || !streamRef.current) return

    videoRef.current.srcObject = streamRef.current

    void videoRef.current.play().catch(error => {
      console.error('Video playback error:', error)
      setCameraError('Could not start webcam preview.')
    })
  }, [webcamOpen])

  // CAPTURE WEBCAM PHOTO
  const captureFrame = () => {
    const video = videoRef.current

    if (!video || !video.videoWidth) {
      setCameraError('Camera is still starting. Please wait.')
      return
    }

    const canvas = document.createElement('canvas')

    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    const context = canvas.getContext('2d')

    if (!context) {
      setCameraError('Could not capture photograph.')
      return
    }

    context.drawImage(video, 0, 0)

    canvas.toBlob(blob => {
      if (!blob) {
        setCameraError('Could not create photograph.')
        return
      }

      chooseFile(
        new File(
          [blob],
          `freshfold-${side}-${Date.now()}.jpg`,
          { type: 'image/jpeg' }
        )
      )

      stopCamera()
    }, 'image/jpeg', 0.9)
  }

  // UPLOAD PHOTO AND REQUEST AI INSPECTION
  const upload = async () => {
    if (!supabase || !file || !selectedOrder || busy) return

    setBusy(true)
    setMessage('')
    setAiError('')
    setAiReport(null)

    let uploadedPath = ''

    // IMPORTANT:
    // Prevent deleting a photo after its database record
    // has already been saved successfully.
    let photoRecordSaved = false

    try {
      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser()

      if (authError) throw authError

      if (!user) {
        throw new Error('Please sign in again.')
      }

      const ext =
        file.type === 'image/png'
          ? 'png'
          : file.type === 'image/webp'
            ? 'webp'
            : 'jpg'

      const path =
        `orders/${selectedOrder}/${stage}/${side}/${Date.now()}-${crypto.randomUUID()}.${ext}`

      // STEP 1: UPLOAD IMAGE TO PRIVATE STORAGE
      const { error: storageError } = await supabase.storage
        .from('garment-inspections')
        .upload(path, file, {
          upsert: false,
          contentType: file.type
        })

      if (storageError) throw storageError

      uploadedPath = path

      // STEP 2: SAVE PHOTO RECORD
      const { error: rowError } = await supabase
        .from('clothing_photos')
        .insert({
          order_id: selectedOrder,
          storage_path: path,
          photo_stage: stage,
          view_side: side,
          uploaded_by: user.id
        })

      if (rowError) {
        throw rowError
      }

      // DATABASE RECORD SAVED SUCCESSFULLY.
      // DO NOT DELETE THIS PHOTO IN LATER ERROR HANDLING.
      photoRecordSaved = true

      setMessage('Photograph uploaded successfully.')
      clearPreview()

      // STEP 3: RUN GEMINI ONLY FOR AFTER-CLEANING PHOTOS
      if (stage === 'after') {
        setAiLoading(true)
        setMessage('Photograph saved. Starting AI inspection...')

        try {
          const { data: aiResult, error: aiInvokeError } =
            await supabase.functions.invoke('inspect-garment', {
              body: {
                order_id: selectedOrder,
                storage_path: uploadedPath,
                photo_stage: stage,
                view_side: side
              }
            })

          if (aiInvokeError) throw aiInvokeError

          if (!aiResult?.success || !aiResult?.report) {
            throw new Error(
              aiResult?.error ||
              'The AI inspection service did not return a valid report.'
            )
          }

          setAiReport(aiResult.report as AIReport)

          setMessage(
            'Photograph saved and AI garment inspection completed.'
          )
        } catch (error) {
          console.error('Gemini inspection error:', error)

          setAiError(
            error instanceof Error
              ? error.message
              : 'AI inspection failed.'
          )

          setMessage(
            'Photograph saved successfully, but AI inspection needs attention.'
          )
        } finally {
          setAiLoading(false)
        }
      } else {
        setMessage(
          'Before-cleaning photograph uploaded successfully.'
        )
      }

      // STEP 4: REFRESH GALLERY
      // If this fails, the already-saved photo is preserved.
      await refreshPhotos()
    } catch (error) {
      console.error('Photo upload error:', error)

      // DELETE THE STORAGE FILE ONLY IF ITS DATABASE
      // RECORD WAS NOT SAVED.
      if (uploadedPath && supabase && !photoRecordSaved) {
        await supabase.storage
          .from('garment-inspections')
          .remove([uploadedPath])
          .catch(cleanupError => {
            console.error('Storage cleanup error:', cleanupError)
          })
      }

      setMessage(
        error instanceof Error
          ? error.message
          : 'Upload failed. Check your Supabase permissions.'
      )
    } finally {
      setBusy(false)
    }
  }

  // CUSTOMER APPROVAL OR RE-CLEANING REQUEST
  const customerDecision = async (
    decision: 'approved' | 'reclean_requested'
  ) => {
    if (!supabase || !selectedOrder || decisionBusy) return

    setDecisionBusy(true)
    setMessage('')

    try {
      const { data: row, error: readError } = await supabase
        .from('ai_inspections')
        .select('id')
        .eq('order_id', selectedOrder)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (readError) throw readError

      if (!row) {
        throw new Error(
          'The shop has not submitted an AI inspection for this order yet.'
        )
      }

      const update =
        decision === 'approved'
          ? { customer_decision: 'approved' }
          : {
              customer_decision: 'reclean_requested',
              reclean_status: 'requested'
            }

      const { error } = await supabase
        .from('ai_inspections')
        .update(update)
        .eq('id', row.id)

      if (error) throw error

      setMessage(
        decision === 'approved'
          ? 'Inspection approved successfully.'
          : 'Re-cleaning request sent successfully.'
      )
    } catch (error) {
      console.error('Customer decision error:', error)

      setMessage(
        error instanceof Error
          ? error.message
          : 'Could not save your decision.'
      )
    } finally {
      setDecisionBusy(false)
    }
  }

  const changeOrder = (orderId: string) => {
    stopCamera()
    clearPreview()

    setSelectedOrder(orderId)
    setAiReport(null)
    setAiError('')
    setMessage('')
    setCameraError('')
  }

  return (
    <div className="inspection-workspace">

      {/* MAIN INSPECTION PANEL */}
      <section className="feature-panel">

        <div className="feature-heading">
          <div>
            <span className="panel-icon">
              <Camera size={18} />
            </span>

            <div>
              <h2>
                {isCustomer
                  ? 'Customer garment inspection'
                  : 'Shop quality inspection'}
              </h2>

              <p>
                {isCustomer
                  ? 'Photograph your garment before handing it over.'
                  : 'Photograph the garment after cleaning for customer review.'}
              </p>
            </div>
          </div>

          <span className="demo-tag">
            SECURE PHOTO WORKFLOW
          </span>
        </div>

        {!supabase && (
          <div className="notice notice-info">
            Supabase is not configured.
          </div>
        )}

        <label className="inspection-label">
          Select an order
        </label>

        <select
          className="inspection-select"
          value={selectedOrder}
          onChange={event => changeOrder(event.target.value)}
        >
          <option value="">Choose an order</option>

          {orders.map(order => (
            <option key={order.id} value={order.id}>
              Order #{order.order_number} · {order.status}
            </option>
          ))}
        </select>

        {orders.length === 0 && (
          <p className="feature-muted">
            No live orders are available for this account.
          </p>
        )}

        <div className="inspection-side-tabs">
          {sides.map(item => (
            <button
              type="button"
              key={item}
              className={
                side === item
                  ? 'inspection-tab active'
                  : 'inspection-tab'
              }
              disabled={busy}
              onClick={() => setSide(item)}
            >
              {item[0].toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>

        <div className="inspection-actions">

          <button
            type="button"
            className="button button-gold"
            disabled={!selectedOrder || busy}
            onClick={() => void openCamera()}
          >
            <Camera size={16} />
            Take Photo
          </button>

          <label className="button button-outline upload-label">
            <ImagePlus size={16} />
            Upload Photo

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={!selectedOrder || busy}
              onChange={event => {
                chooseFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>

          <label className="button button-outline upload-label mobile-capture">
            <Camera size={16} />
            Phone camera

            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={!selectedOrder || busy}
              onChange={event => {
                chooseFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>

        </div>

        {cameraError && (
          <div className="notice notice-info">
            {cameraError}
          </div>
        )}

        {webcamOpen && (
          <div className="camera-preview">

            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
            />

            <div className="inspection-actions">

              <button
                type="button"
                className="button button-gold"
                onClick={captureFrame}
              >
                <Camera size={16} />
                Capture
              </button>

              <button
                type="button"
                className="button button-outline"
                onClick={stopCamera}
              >
                <X size={16} />
                Cancel
              </button>

            </div>
          </div>
        )}

        {preview && (
          <div className="photo-review">

            <img
              src={preview}
              alt="Garment photograph preview"
            />

            <div>
              <strong>
                Review photograph · {side}
              </strong>

              <p className="feature-muted">
                Check the image before uploading.
              </p>

              <div className="inspection-actions">

                <button
                  type="button"
                  className="button button-gold"
                  disabled={busy}
                  onClick={() => void upload()}
                >
                  <Upload size={16} />
                  {busy ? 'Uploading…' : 'Confirm & upload'}
                </button>

                <button
                  type="button"
                  className="button button-outline"
                  disabled={busy}
                  onClick={clearPreview}
                >
                  <RotateCcw size={16} />
                  Retake / discard
                </button>

              </div>
            </div>
          </div>
        )}

        {message && (
          <div className="notice notice-info" role="status">
            {message}
          </div>
        )}

        {/* AI PROCESSING STATUS */}
        {aiLoading && (
          <div className="notice notice-info">
            <Sparkles size={17} />
            Gemini AI is analysing the uploaded garment photograph.
            Please wait...
          </div>
        )}

        {/* AI ERROR */}
        {aiError && (
          <div className="notice notice-info" role="alert">
            <AlertCircle size={17} />
            AI inspection error: {aiError}
          </div>
        )}

        {/* AI REPORT */}
        {aiReport && (
          <div className="feature-panel">

            <div className="feature-heading">
              <div>
                <span className="panel-icon">
                  <Sparkles size={18} />
                </span>

                <div>
                  <h3>AI Garment Inspection Report</h3>
                  <p>Gemini-assisted visual assessment</p>
                </div>
              </div>
            </div>

            <p>
              <strong>Garment:</strong>{' '}
              {aiReport.garment_category || 'Not identified'}
            </p>

            <p>
              <strong>Fabric estimate:</strong>{' '}
              {aiReport.fabric_estimate || 'Not determined'}
            </p>

            <p>
              <strong>Visible condition:</strong>{' '}
              {aiReport.visible_condition || 'Not specified'}
            </p>

            <p>
              <strong>Summary:</strong>{' '}
              {aiReport.summary || 'No summary returned.'}
            </p>

            <p>
              <strong>Recommended care:</strong>{' '}
              {aiReport.recommended_care || 'Manual review required.'}
            </p>

            <p>
              <strong>AI confidence:</strong>{' '}
              {typeof aiReport.confidence === 'number'
                ? `${aiReport.confidence}%`
                : 'Not provided'}
            </p>

            <h4>Detected stains</h4>

            {aiReport.detected_stains?.length ? (
              aiReport.detected_stains.map((item, index) => (
                <p key={index}>
                  {item.description} — {item.location}
                  {' '}({item.certainty})
                </p>
              ))
            ) : (
              <p>No visible stains identified.</p>
            )}

            <h4>Visible damage</h4>

            {aiReport.visible_damage?.length ? (
              aiReport.visible_damage.map((item, index) => (
                <p key={index}>
                  {item.description} — {item.location}
                  {' '}({item.certainty})
                </p>
              ))
            ) : (
              <p>No visible damage identified.</p>
            )}

            <p className="feature-muted">
              <ShieldCheck size={15} />
              AI-assisted visual assessment only. Findings are
              limited to visible areas and require human review.
            </p>

          </div>
        )}

        <p className="feature-muted">
          <ShieldCheck size={15} />
          Photographs are stored in the private
          garment-inspections bucket.
        </p>

      </section>

      {/* PHOTO GALLERY */}
      <section className="feature-panel">

        <div className="feature-heading">

          <div>
            <span className="panel-icon">
              <ImagePlus size={18} />
            </span>

            <div>
              <h2>Inspection photo gallery</h2>
              <p>
                Before-cleaning and after-cleaning photographs.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="icon-button"
            title="Refresh photos"
            onClick={() => {
              void refreshPhotos().catch(error => {
                setMessage(error.message || 'Could not refresh photos.')
              })
            }}
          >
            <RefreshCw size={16} />
          </button>

        </div>

        {!selectedOrder ? (
          <p className="feature-muted">
            Select an order to view its photographs.
          </p>
        ) : photos.length === 0 ? (
          <p className="feature-muted">
            No inspection photographs uploaded yet.
          </p>
        ) : (
          <div className="inspection-gallery">

            {photos.map(photo => (
              <article
                className="inspection-photo"
                key={photo.id}
              >
                <img
                  src={photo.url}
                  alt={`${photo.photo_stage} ${photo.view_side || 'garment'} photograph`}
                />

                <div>
                  <strong>
                    {photo.photo_stage === 'before'
                      ? 'Before cleaning'
                      : photo.photo_stage === 'after'
                        ? 'After cleaning'
                        : 'Damage'}{' '}
                    · {photo.view_side || 'Photo'}
                  </strong>

                  <small>
                    {new Date(photo.created_at).toLocaleString()}
                  </small>
                </div>
              </article>
            ))}

          </div>
        )}

        {/* CUSTOMER DECISION */}
        {isCustomer && (
          <div className="inspection-decision">

            <h3>Review the shop's result</h3>

            <p className="feature-muted">
              Once the shop uploads its after-cleaning photographs
              and inspection report, approve the result or request
              re-cleaning.
            </p>

            <div className="inspection-actions">

              <button
                type="button"
                className="button button-gold"
                disabled={!selectedOrder || decisionBusy}
                onClick={() => void customerDecision('approved')}
              >
                <CheckCircle2 size={16} />
                Approve
              </button>

              <button
                type="button"
                className="button button-outline"
                disabled={!selectedOrder || decisionBusy}
                onClick={() => void customerDecision('reclean_requested')}
              >
                <RotateCcw size={16} />
                Request re-cleaning
              </button>

            </div>

          </div>
        )}

      </section>

    </div>
  )
}
