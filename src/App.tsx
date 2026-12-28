import { useEffect, useState } from 'react'
import {
  ArrowRight, ArrowLeft, Shirt, Store, Truck, ShieldCheck, MapPin, Sparkles,
  Clock3, PackageCheck, Search, Menu, Bell, Settings, LogOut, ChevronRight,
  WashingMachine, CreditCard, ClipboardList, Users, Camera, Globe2, CheckCircle2,
  AlertCircle, LockKeyhole, Map, UserRound, Languages
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Role, Screen, Language } from './lib/types'
import { roleLabels, roleDescriptions } from './lib/types'

const roleIcons = { customer: UserRound, shop_owner: Store, delivery: Truck, admin: ShieldCheck }
const roleImages: Record<Role, string> = {
  customer: 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?auto=format&fit=crop&w=900&q=85',
  shop_owner: 'https://images.unsplash.com/photo-1604335399105-a0c585fd81a1?auto=format&fit=crop&w=900&q=85',
  delivery: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=85',
  admin: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=900&q=85'
}
const wardrobeItems = [
  { label: 'Everyday shirts', pos: '0% 50%', color: 'cream' },
  { label: 'Tailored suits', pos: '17% 50%', color: 'blue' },
  { label: 'Dresses', pos: '34% 50%', color: 'rose' },
  { label: 'Traditional sarees', pos: '51% 50%', color: 'gold' },
  { label: 'Jackets', pos: '68% 50%', color: 'slate' },
  { label: 'Trousers', pos: '85% 50%', color: 'green' }
]
const sareeBands = [
  ['#7e2438', 'paisley'], ['#b58b42', 'woven'], ['#244d48', 'floral'],
  ['#343c70', 'checks'], ['#8e4d70', 'lotus'], ['#a34d2d', 'temple'], ['#52634a', 'woven']
]
const countryOptions = [
  { name: 'India', currency: 'INR', code: 'IN' }, { name: 'United States', currency: 'USD', code: 'US' },
  { name: 'United Kingdom', currency: 'GBP', code: 'GB' }, { name: 'Canada', currency: 'CAD', code: 'CA' },
  { name: 'Australia', currency: 'AUD', code: 'AU' }, { name: 'United Arab Emirates', currency: 'AED', code: 'AE' }
]
const copy = {
  en: { start: 'Start', welcome: 'WELCOME TO OUR LAUNDRY', tagline: 'Care for every thread. Time back for you.', intro: 'Premium laundry and dry cleaning, thoughtfully handled from pickup to delivery.', choose: 'Make FreshFold yours', language: 'Choose your language', country: 'Choose your country', role: 'How would you like to use FreshFold?', continue: 'Continue', back: 'Back', login: 'Sign in', register: 'Create account' },
  hi: { start: 'शुरू करें', welcome: 'हमारी लॉन्ड्री में आपका स्वागत है', tagline: 'हर कपड़े की देखभाल, आपके समय की बचत।', intro: 'पिकअप से डिलीवरी तक भरोसेमंद लॉन्ड्री और ड्राई क्लीनिंग सेवा।', choose: 'FreshFold का उपयोग शुरू करें', language: 'अपनी भाषा चुनें', country: 'अपना देश चुनें', role: 'आप FreshFold का उपयोग कैसे करना चाहते हैं?', continue: 'आगे बढ़ें', back: 'वापस', login: 'लॉग इन', register: 'खाता बनाएं' }
}

function App() {
  const [screen, setScreen] = useState<Screen>('welcome')
  const [role, setRole] = useState<Role>('customer')
  const [language, setLanguage] = useState<Language>('en')
  const [country, setCountry] = useState('India')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [userEmail, setUserEmail] = useState('')
  const [pendingRole, setPendingRole] = useState<Role>('shop_owner')
  const [pendingStatus, setPendingStatus] = useState('pending')
  const [businessName, setBusinessName] = useState('')
  const [shopAddress, setShopAddress] = useState('')
  const [shopCity, setShopCity] = useState('')
  const [shopPostal, setShopPostal] = useState('')
  const [vehicleType, setVehicleType] = useState('')
  const [vehicleRegistration, setVehicleRegistration] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('Overview')
  const t = copy[language]

  const loadAccount = async (user: { id: string; email?: string }) => {
    if (!supabase) return
    setUserEmail(user.email ?? '')
    const { data: roleRow, error: roleError } = await supabase
      .from('user_roles').select('role,status').eq('user_id', user.id).maybeSingle()
    if (roleError || !roleRow) {
      setMessage('Your account profile is not ready yet. Please refresh in a moment or contact support.')
      setScreen('welcome')
      return
    }
    const actualRole = roleRow.role as Role
    setRole(actualRole)
    setActiveNav('Overview')
    if (actualRole === 'customer') {
      const { data: application } = await supabase.from('role_applications')
        .select('requested_role,status').eq('user_id', user.id).maybeSingle()
      if (application && application.status === 'pending') {
        setPendingRole(application.requested_role as Role)
        setPendingStatus(application.status)
        setScreen('pending')
        return
      }
      if (application && application.status === 'rejected') {
        setPendingRole(application.requested_role as Role)
        setPendingStatus('rejected')
        setScreen('pending')
        return
      }
    }
    setScreen('dashboard')
  }

  useEffect(() => {
    if (!supabase) return
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (alive && data.session?.user) void loadAccount(data.session.user)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return
      if (!session) { setUserEmail(''); setScreen('welcome'); setRole('customer') }
      else { window.setTimeout(() => { if (alive) void loadAccount(session.user) }, 0) }
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  const startRole = (selected: Role) => {
    setRole(selected)
    setMessage(selected === 'admin'
      ? 'Administrator accounts cannot be registered publicly. Use the secure invitation created by the platform owner.'
      : '')
    setAuthMode(selected === 'admin' ? 'login' : 'register')
    setScreen('auth')
  }

  const authenticate = async () => {
    setMessage('')
    if (!isSupabaseConfigured || !supabase) {
      setMessage('Supabase is not configured. Complete the setup guide and add your project URL and publishable key to .env.local.')
      return
    }
    if (!email.trim() || !password) { setMessage('Enter your email address and password.'); return }
    if (authMode === 'register' && !fullName.trim()) { setMessage('Please enter your full name.'); return }
    if (authMode === 'register' && password.length < 8) { setMessage('Use a password with at least 8 characters.'); return }
    if (authMode === 'register' && role === 'shop_owner' && (!businessName.trim() || !shopAddress.trim() || !shopCity.trim())) {
      setMessage('For a shop application, enter the business name, full shop address and city.'); return
    }
    if (authMode === 'register' && role === 'delivery' && !vehicleType.trim()) {
      setMessage('Enter your vehicle type to submit a delivery partner application.'); return
    }
    setBusy(true)
    try {
      if (authMode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: {
            full_name: fullName.trim(), requested_role: role, country, phone, preferred_language: language,
            business_name: businessName, shop_address: shopAddress, shop_city: shopCity,
            shop_postal: shopPostal, vehicle_type: vehicleType, vehicle_registration: vehicleRegistration
          } }
        })
        if (error) throw error
        if (data.session?.user) {
          await loadAccount(data.session.user)
          setMessage(role === 'customer' ? 'Your customer account has been created.' : 'Your application has been submitted for administrator review.')
        } else {
          setMessage('Account created. Check your email and click the verification link. Your shop or delivery application is saved and will be reviewed after verification.')
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        if (data.user) await loadAccount(data.user)
      }
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Authentication failed.'
      setMessage(raw.toLowerCase().includes('invalid login credentials')
        ? 'Email or password is incorrect. Check both fields, or use password recovery in Supabase to reset your password.'
        : raw.toLowerCase().includes('rate limit')
          ? 'Email sending limit reached. Wait before retrying, or configure custom SMTP in Supabase Authentication settings.'
          : raw)
    } finally { setBusy(false) }
  }

  const signOut = async () => { if (supabase) await supabase.auth.signOut(); setScreen('welcome') }

  if (screen === 'welcome') return <Welcome onStart={() => setScreen('wardrobe')} t={t} />
  if (screen === 'wardrobe') return <Wardrobe
    language={language} setLanguage={setLanguage} country={country} setCountry={setCountry}
    selectedRole={role} onSelect={setRole} onBack={() => setScreen('welcome')}
    onContinue={() => startRole(role)} t={t}
  />
  if (screen === 'pending') return <PendingApplication role={pendingRole} status={pendingStatus} email={userEmail} onSignOut={signOut} />
  if (screen === 'auth') return <AuthScreen
    role={role} country={country} authMode={authMode} setAuthMode={setAuthMode}
    email={email} setEmail={setEmail} password={password} setPassword={setPassword}
    fullName={fullName} setFullName={setFullName} phone={phone} setPhone={setPhone}
    businessName={businessName} setBusinessName={setBusinessName} shopAddress={shopAddress} setShopAddress={setShopAddress}
    shopCity={shopCity} setShopCity={setShopCity} shopPostal={shopPostal} setShopPostal={setShopPostal}
    vehicleType={vehicleType} setVehicleType={setVehicleType} vehicleRegistration={vehicleRegistration} setVehicleRegistration={setVehicleRegistration}
    message={message} busy={busy} onSubmit={authenticate} onBack={() => setScreen('wardrobe')}
    t={t}
  />
  return <Dashboard role={role} email={userEmail} activeNav={activeNav} setActiveNav={setActiveNav}
    menuOpen={menuOpen} setMenuOpen={setMenuOpen} onSignOut={signOut} />
}

function Brand({ light = false }: { light?: boolean }) {
  return <div className={`brand ${light ? 'brand-light' : ''}`}><span className="brand-mark"><WashingMachine size={19}/></span><span>fresh<span>fold</span></span></div>
}

function Welcome({ onStart, t }: { onStart: () => void, t: typeof copy.en }) {
  return <main className="welcome-page">
    <div className="saree-ribbon" aria-label="Seven Indian textile-inspired decorative panels">
      {sareeBands.map(([color, pattern], i) => <div key={i} className={`saree-band pattern-${pattern}`} style={{ backgroundColor: color }}><span>✦</span><i>❖</i><span>✦</span></div>)}
    </div>
    <header className="welcome-header"><Brand/><span className="header-note">LAUNDRY, BEAUTIFULLY HANDLED</span></header>
    <section className="hero-grid">
      <div className="hero-copy">
        <div className="eyebrow"><span/> PREMIUM LAUNDRY & CARE</div>
        <h1>{t.welcome.split(' ').slice(0, -1).join(' ')} <em>{t.welcome.split(' ').slice(-1)}</em></h1>
        <p className="hero-tagline">{t.tagline}</p>
        <p className="hero-description">{t.intro}</p>
        <button className="button button-gold" onClick={onStart}>{t.start}<ArrowRight size={18}/></button>
        <div className="hero-assurances">
          <span><CheckCircle2 size={15}/> Careful garment handling</span>
          <span><CheckCircle2 size={15}/> Convenient pickup</span>
        </div>
      </div>
      <div className="hero-photo-wrap">
        <img className="hero-photo" src="https://images.unsplash.com/photo-1604335399105-a0c585fd81a1?auto=format&fit=crop&w=1400&q=90" alt="Professional laundry room with neatly handled garments" />
        <div className="photo-caption"><span className="caption-icon"><Sparkles size={18}/></span><div><strong>Freshness, restored.</strong><small>Thoughtful care for the clothes you love.</small></div></div>
        <div className="photo-index">01 / 07</div>
      </div>
    </section>
    <footer className="welcome-footer"><span>FRESHFOLD · EST. FOR EVERYDAY EASE</span><span>WASH · CARE · DELIVER</span></footer>
  </main>
}

function Wardrobe({ language, setLanguage, country, setCountry, selectedRole, onSelect, onBack, onContinue, t }: {
  language: Language, setLanguage: (v: Language) => void, country: string, setCountry: (v: string) => void,
  selectedRole: Role, onSelect: (v: Role) => void, onBack: () => void, onContinue: () => void, t: typeof copy.en
}) {
  const [countrySearch, setCountrySearch] = useState('')
  const roles: Role[] = ['customer', 'shop_owner', 'delivery', 'admin']
  return <main className="wardrobe-page">
    <div className="wardrobe-backdrop">
      <div className="wardrobe-rail"><span>FRESHFOLD WARDROBE</span><div className="hanging-items">{wardrobeItems.map((item, i) => <div key={item.label} className={`hanging-item hanger-${i}`}><div className="hanger-hook"/><div className={`garment garment-${i}`}><span>{item.label}</span></div></div>)}</div></div>
      <div className="wardrobe-vignette"/>
    </div>
    <header className="wardrobe-header"><button className="icon-button" onClick={onBack} aria-label="Go back"><ArrowLeft/></button><Brand/><span className="header-note">YOUR CLOTHING CARE, YOUR WAY</span></header>
    <section className="selection-panel">
      <div className="panel-heading"><div className="eyebrow"><span/> PERSONALISE YOUR EXPERIENCE</div><h1>{t.choose}</h1><p>Just a few details before we get started.</p></div>
      <div className="preference-row">
        <label className="field-label"><Languages size={16}/>{t.language}
          <select value={language} onChange={e => setLanguage(e.target.value as Language)}><option value="en">English</option><option value="hi">हिन्दी — Hindi</option></select>
        </label>
        <label className="field-label"><Globe2 size={16}/>{t.country}
          <input list="countries" value={country} onChange={e => setCountry(e.target.value)} onFocus={() => setCountrySearch('')} placeholder="Search country"/>
          <datalist id="countries">{countryOptions.filter(c => c.name.toLowerCase().includes(countrySearch.toLowerCase())).map(c => <option key={c.code} value={c.name}>{c.currency}</option>)}</datalist>
        </label>
      </div>
      <div className="role-heading"><span className="eyebrow">CHOOSE YOUR SPACE</span><h2>{t.role}</h2></div>
      <div className="role-grid">
        {roles.map(r => {
          const Icon = roleIcons[r]
          return <button key={r} className={`role-card ${selectedRole === r ? 'selected' : ''}`} onClick={() => onSelect(r)}>
            <img src={roleImages[r]} alt="" />
            <div className="role-shade"/>
            <div className="role-card-content"><span className="role-icon"><Icon size={19}/></span><strong>{roleLabels[r]}</strong><small>{roleDescriptions[r]}</small></div>
            {selectedRole === r && <span className="role-check"><CheckCircle2 size={19}/></span>}
          </button>
        })}
      </div>
      <div className="panel-bottom"><span className="secure-note"><LockKeyhole size={14}/> Your information is protected</span><button className="button button-gold" onClick={onContinue}>{t.continue}<ArrowRight size={17}/></button></div>
    </section>
    <div className="wardrobe-bottom">A LITTLE MORE CARE IN EVERY THREAD <span>✦</span></div>
  </main>
}

function AuthScreen(props: {
  role: Role, country: string, authMode: 'login'|'register', setAuthMode: (v:'login'|'register')=>void,
  email: string, setEmail:(v:string)=>void, password:string, setPassword:(v:string)=>void,
  fullName:string,setFullName:(v:string)=>void,phone:string,setPhone:(v:string)=>void,
  businessName:string,setBusinessName:(v:string)=>void,shopAddress:string,setShopAddress:(v:string)=>void,shopCity:string,setShopCity:(v:string)=>void,shopPostal:string,setShopPostal:(v:string)=>void,
  vehicleType:string,setVehicleType:(v:string)=>void,vehicleRegistration:string,setVehicleRegistration:(v:string)=>void,
  message:string,busy:boolean,onSubmit:()=>void,onBack:()=>void,t:typeof copy.en
}) {
  const Icon = roleIcons[props.role]
  const admin = props.role === 'admin'
  return <main className="auth-page">
    <div className="auth-image"><img src="https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=1200&q=85" alt="Freshly cleaned garments in a premium laundry environment"/><div className="auth-image-overlay"><Brand light/><h2>Care that fits<br/><em>your life.</em></h2><p>One thoughtful service. Every garment. Every time.</p></div></div>
    <section className="auth-side">
      <button className="back-link" onClick={props.onBack}><ArrowLeft size={16}/>{props.t.back}</button>
      <div className="auth-form-wrap">
        <div className="role-pill"><Icon size={16}/>{roleLabels[props.role]}</div>
        <h1>{admin ? 'Administrator access' : props.authMode === 'register' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="muted">{admin ? 'Administrator accounts are invitation-only.' : 'Sign in securely to continue with FreshFold.'}</p>
        <div className="auth-tabs">{!admin && <button className={props.authMode==='register'?'active':''} onClick={()=>props.setAuthMode('register')}>{props.t.register}</button>}<button className={props.authMode==='login'?'active':''} onClick={()=>props.setAuthMode('login')}>{props.t.login}</button></div>
        {admin && <div className="notice notice-info"><ShieldCheck size={18}/><span>Administrator registration is disabled. Sign in only if the platform owner has already provisioned your account.</span></div>}
        {( !admin || props.authMode === 'login') && <div className="form-stack">
          {props.authMode==='register' && <><label>Full name<input value={props.fullName} onChange={e=>props.setFullName(e.target.value)} placeholder="Your full name" autoComplete="name" required/></label><label>Mobile number<input value={props.phone} onChange={e=>props.setPhone(e.target.value)} placeholder="+91 98765 43210" autoComplete="tel" required/></label>{props.role==='shop_owner' && <><label>Business / shop name<input value={props.businessName} onChange={e=>props.setBusinessName(e.target.value)} placeholder="FreshFold Laundry Centre" required/></label><label>Full shop address<input value={props.shopAddress} onChange={e=>props.setShopAddress(e.target.value)} placeholder="House, street, landmark" required/></label><label>City<input value={props.shopCity} onChange={e=>props.setShopCity(e.target.value)} placeholder="Ara" required/></label><label>Postal code<input value={props.shopPostal} onChange={e=>props.setShopPostal(e.target.value)} placeholder="Postal code"/></label></>}{props.role==='delivery' && <><label>Vehicle type<input value={props.vehicleType} onChange={e=>props.setVehicleType(e.target.value)} placeholder="Bicycle / motorcycle / scooter" required/></label><label>Vehicle registration (if applicable)<input value={props.vehicleRegistration} onChange={e=>props.setVehicleRegistration(e.target.value)} placeholder="Registration number"/></label></>}</>}
          <label>Email address<input type="email" value={props.email} onChange={e=>props.setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email"/></label>
          <label>Password<input type="password" value={props.password} onChange={e=>props.setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={props.authMode==='register'?'new-password':'current-password'}/></label>
          <div className="form-hint">Country selected: {props.country}. {props.role==='shop_owner' || props.role==='delivery' ? 'This account will require administrator approval before operating.' : ''}</div>
          <button className="button button-gold full-button" disabled={props.busy} onClick={props.onSubmit}>{props.busy?'Please wait…':props.authMode==='register'?'Create account':'Sign in'}<ArrowRight size={17}/></button>
        </div>}
        {props.message && <div className={`notice ${props.message.includes('submitted')?'notice-success':'notice-info'}`}><AlertCircle size={18}/><span>{props.message}</span></div>}
        {!isSupabaseConfigured && <div className="setup-inline"><strong>Backend setup required</strong><span>Authentication is intentionally unavailable until you connect your Supabase project. No fake account or demo login is created.</span></div>}
        <p className="terms-note">By continuing, you agree to FreshFold's Terms of Service and Privacy Policy. Publish final legal documents before accepting real customers.</p>
      </div>
    </section>
  </main>
}

function PendingApplication({ role, status, email, onSignOut }: { role: Role; status: string; email: string; onSignOut: () => void }) {
  const rejected = status === 'rejected'
  return <main className="auth-page"><section className="auth-side" style={{ width: '100%', maxWidth: 760, margin: 'auto' }}><div className="auth-form-wrap"><Brand/><div className="role-pill"><Clock3 size={16}/>{roleLabels[role]} application</div><h1>{rejected ? 'Application not approved' : 'Application under review'}</h1><p className="muted">Signed in as {email}</p><div className={`notice ${rejected ? 'notice-info' : 'notice-success'}`}><ShieldCheck size={20}/><span>{rejected ? 'Your application was not approved. Please contact FreshFold support for the reason and next steps.' : 'Your account is secure, but this role is not active yet. An administrator must verify your details before you can access the shop or delivery workspace.'}</span></div><p className="terms-note">You can sign out safely. Once the administrator approves your application, sign in again and FreshFold will open the correct role dashboard automatically.</p><button className="button button-gold full-button" onClick={onSignOut}>Sign out <LogOut size={17}/></button></div></section></main>
}

const navByRole: Record<Role, {label:string, icon:any}[]> = {
  customer: [{label:'Overview',icon:ClipboardList},{label:'Find laundry',icon:Search},{label:'Dry cleaning',icon:Shirt},{label:'My orders',icon:PackageCheck},{label:'Pickup & delivery',icon:Truck},{label:'Payments',icon:CreditCard},{label:'AI clothing inspection',icon:Camera},{label:'My addresses',icon:MapPin},{label:'Profile & settings',icon:Settings}],
  shop_owner: [{label:'Overview',icon:ClipboardList},{label:'Business profile',icon:Store},{label:'Shop verification',icon:ShieldCheck},{label:'Services & pricing',icon:WashingMachine},{label:'Incoming orders',icon:PackageCheck},{label:'Pickup management',icon:Truck},{label:'Quality inspection',icon:Camera},{label:'Employees',icon:Users},{label:'Revenue & reports',icon:CreditCard}],
  delivery: [{label:'Overview',icon:ClipboardList},{label:'New assignments',icon:PackageCheck},{label:'Pickup tasks',icon:Truck},{label:'Delivery tasks',icon:MapPin},{label:'Navigation',icon:Map},{label:'Earnings',icon:CreditCard},{label:'Availability',icon:Clock3},{label:'Profile',icon:UserRound}],
  admin: [{label:'Overview',icon:ClipboardList},{label:'Shop approvals',icon:Store},{label:'Delivery approvals',icon:Truck},{label:'Customers',icon:Users},{label:'All orders',icon:PackageCheck},{label:'Payments & refunds',icon:CreditCard},{label:'Complaints',icon:AlertCircle},{label:'Audit & security',icon:ShieldCheck},{label:'Platform settings',icon:Settings}]
}
function AdminApplications({ requestedRole }: { requestedRole: 'shop_owner' | 'delivery' }) {
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const refresh = async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const { data, error: queryError } = await supabase.from('role_applications')
      .select('id,user_id,requested_role,status,details,created_at')
      .eq('requested_role', requestedRole).eq('status', 'pending').order('created_at', { ascending: true })
    if (queryError) setError(queryError.message)
    setRows(data ?? []); setLoading(false)
  }
  useEffect(() => { void refresh() }, [requestedRole])
  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    if (!supabase) return
    const note = decision === 'rejected' ? window.prompt('Reason for rejection (shown to applicant):') : null
    if (decision === 'rejected' && note === null) return
    setBusyId(id); setError('')
    const { error: rpcError } = await supabase.rpc('review_role_application', {
      p_application_id: id, p_decision: decision, p_review_note: note
    })
    if (rpcError) setError(rpcError.message)
    else await refresh()
    setBusyId('')
  }
  return <div className="panel-card" style={{ marginBottom: 22 }}><div className="panel-title"><div><span className="panel-icon"><ShieldCheck size={18}/></span><h2>Pending {requestedRole==='shop_owner'?'shop':'delivery'} applications</h2></div><button className="back-link" onClick={()=>void refresh()}>Refresh</button></div>
    {loading ? <p className="muted">Loading applications…</p> : rows.length===0 ? <p className="muted">No applications found in this category.</p> : rows.map(row=><div key={row.id} className="application-row" style={{display:'flex',justifyContent:'space-between',gap:18,padding:'16px 0',borderTop:'1px solid rgba(255,255,255,.1)',flexWrap:'wrap'}}><div><strong>{row.details?.business_name || row.details?.vehicle_type || roleLabels[requestedRole]}</strong><p className="muted">User ID: {row.user_id}</p><small>{JSON.stringify(row.details || {})}</small><div><span className="status-label">{row.status}</span></div></div>{row.status==='pending' && <div style={{display:'flex',gap:8,alignItems:'center'}}><button className="button button-gold" disabled={busyId===row.id} onClick={()=>void decide(row.id,'approved')}>Approve</button><button className="button" disabled={busyId===row.id} onClick={()=>void decide(row.id,'rejected')}>Reject</button></div>}</div>)}
    {error && <div className="notice notice-info"><AlertCircle size={17}/><span>{error}</span></div>}
  </div>
}

function Dashboard({ role, email, activeNav, setActiveNav, menuOpen, setMenuOpen, onSignOut }: {
  role:Role,email:string,activeNav:string,setActiveNav:(v:string)=>void,menuOpen:boolean,setMenuOpen:(v:boolean)=>void,onSignOut:()=>void
}) {
  const [profileName,setProfileName]=useState('')
  useEffect(()=>{ if(supabase) supabase.auth.getUser().then(({data})=>setProfileName(String(data.user?.user_metadata?.full_name??''))) },[])
  const nav = navByRole[role]
  const selected = nav.find(n=>n.label===activeNav) ?? nav[0]
  const SelectedIcon = selected.icon
  const roleTitle = roleLabels[role]
  return <main className="dashboard-shell">
    <aside className={`sidebar ${menuOpen?'sidebar-open':''}`}>
      <div className="sidebar-brand"><Brand/><button className="icon-button mobile-only" onClick={()=>setMenuOpen(false)}><ArrowLeft/></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav>{nav.map(item=>{const Icon=item.icon;return <button key={item.label} onClick={()=>{setActiveNav(item.label);setMenuOpen(false)}} className={activeNav===item.label?'nav-active':''}><Icon size={17}/><span>{item.label}</span>{activeNav===item.label&&<ChevronRight size={15}/>}</button>})}</nav>
      <div className="sidebar-bottom"><div className="help-card"><Sparkles size={17}/><strong>Need a hand?</strong><small>FreshFold support is here to help.</small></div><button className="logout-button" onClick={onSignOut}><LogOut size={17}/>Sign out</button></div>
    </aside>
    <section className="dashboard-main">
      <header className="dashboard-topbar"><button className="icon-button mobile-only" onClick={()=>setMenuOpen(!menuOpen)}><Menu/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/><strong>{activeNav}</strong></div><div className="top-actions"><button className="icon-button" aria-label="Notifications"><Bell/></button><div className="user-chip"><span>{(profileName||email||'F').slice(0,1).toUpperCase()}</span><div><strong>{profileName||roleTitle}</strong><small>{email||'Signed-in account'}</small></div></div></div></header>
      <div className="dashboard-content">
        <div className="dashboard-welcome"><div><div className="eyebrow"><span/> {roleTitle.toUpperCase()} WORKSPACE</div><h1>{activeNav==='Overview'?'Good to have you here.':activeNav}</h1><p>Manage your FreshFold activity from one place.</p></div><div className="date-chip"><Clock3 size={15}/> Live workspace</div></div>
        {!isSupabaseConfigured && <div className="notice notice-info"><AlertCircle size={18}/><span>Supabase is not configured. Connect the backend to load and save real account data.</span></div>}
        {role==='admin' && (activeNav==='Shop approvals' || activeNav==='Delivery approvals') && <AdminApplications requestedRole={activeNav==='Shop approvals'?'shop_owner':'delivery'} />}
        <div className="stat-grid">
          {(role==='customer'?[['Active orders','—','Orders in progress'],['Completed orders','—','Your service history'],['Saved addresses','—','Pickup locations'],['Payments','—','Secure transactions']]:
            role==='shop_owner'?[['New orders','—','Awaiting review'],['In progress','—','Active garments'],['Completed','—','Finished orders'],['Revenue','—','Verified transactions']]:
            role==='delivery'?[['New tasks','—','Available assignments'],['Active pickups','—','Assigned collections'],['Deliveries','—','Assigned drop-offs'],['Earnings','—','Recorded payouts']]:
            [['Customers','—','Registered accounts'],['Shop applications','—','Awaiting verification'],['Delivery partners','—','Partner applications'],['Orders','—','Platform-wide activity']]
          ).map(([title,value,sub])=><div className="stat-card" key={title}><span>{title}</span><strong>{value}</strong><small>{sub}</small></div>)}
        </div>
        <div className="content-grid">
          <div className="panel-card main-panel"><div className="panel-title"><div><span className="panel-icon"><SelectedIcon size={18}/></span><h2>{activeNav}</h2></div><span className="status-label">CONNECTED UI</span></div>
            <div className="empty-state"><div className="empty-icon"><SelectedIcon size={25}/></div><h3>{activeNav==='Overview'?'Your workspace is ready':'This workspace section is ready to configure'}</h3><p>Live records will appear here after the relevant Supabase tables, policies and service integrations are configured. This starter does not invent orders, shops, payments or assignments.</p></div>
          </div>
          <div className="panel-card side-panel"><div className="panel-title"><h2>Quick access</h2></div>
            {(role==='customer'?['Find a laundry','Place an order','Track an order']:role==='shop_owner'?['Manage services','Review incoming orders','Update shop status']:role==='delivery'?['View assignments','Update availability','Open navigation']:['Review shop applications','Review delivery applications','View audit log']).map((item,i)=><button className="quick-link" key={item} onClick={()=>setActiveNav(nav[Math.min(i+1,nav.length-1)].label)}><span>{item}</span><ArrowRight size={15}/></button>)}
          </div>
        </div>
        <div className="dashboard-footnote"><LockKeyhole size={14}/> Your access is controlled by your authenticated account and database permissions.</div>
      </div>
    </section>
  </main>
}

export default App
