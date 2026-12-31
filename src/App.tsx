import { useEffect, useState } from 'react'
import {
  ArrowRight, ArrowLeft, Shirt, Store, Truck, ShieldCheck, MapPin, Sparkles, RefreshCw,
  Clock3, PackageCheck, Search, Menu, Bell, Settings, LogOut, ChevronRight,
  WashingMachine, CreditCard, ClipboardList, Users, Camera, Globe2, CheckCircle2,
  AlertCircle, LockKeyhole, Map, UserRound, Languages
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import InspectionWorkspace from './components/InspectionWorkspace'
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
  return <div className={`brand freshfold-brand ${light ? 'brand-light' : ''}`} aria-label="FreshFold">
    <span className="brand-bulbs" aria-hidden="true">{Array.from({length:7},(_,i)=><i key={i}><b/></i>)}</span>
    <span className="brand-mark"><WashingMachine size={19}/></span><span className="brand-word">fresh<span>fold</span></span>
  </div>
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
  customer: [{label:'Overview',icon:ClipboardList},{label:'Find laundry',icon:Search},{label:'Dry cleaning',icon:Shirt},{label:'My orders',icon:PackageCheck},{label:'Pickup & delivery',icon:Truck},{label:'Payments',icon:CreditCard},{label:'Garment inspection',icon:Camera},{label:'My addresses',icon:MapPin},{label:'Profile & settings',icon:Settings}],
  shop_owner: [{label:'Overview',icon:ClipboardList},{label:'Business profile',icon:Store},{label:'Shop verification',icon:ShieldCheck},{label:'Services & pricing',icon:WashingMachine},{label:'Incoming orders',icon:PackageCheck},{label:'Pickup management',icon:Truck},{label:'Quality inspection',icon:Camera},{label:'Employees',icon:Users},{label:'Revenue & reports',icon:CreditCard},{label:'Profile & settings',icon:Settings}],
  delivery: [{label:'Overview',icon:ClipboardList},{label:'New assignments',icon:PackageCheck},{label:'Pickup tasks',icon:Truck},{label:'Delivery tasks',icon:MapPin},{label:'Navigation',icon:Map},{label:'Earnings',icon:CreditCard},{label:'Availability',icon:Clock3},{label:'Profile',icon:UserRound}],
  admin: [{label:'Overview',icon:ClipboardList},{label:'Shop approvals',icon:Store},{label:'Delivery approvals',icon:Truck},{label:'Customers',icon:Users},{label:'All orders',icon:PackageCheck},{label:'Payments & refunds',icon:CreditCard},{label:'Complaints',icon:AlertCircle},{label:'Audit & security',icon:ShieldCheck},{label:'Platform settings',icon:Settings},{label:'Profile & settings',icon:UserRound}]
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
  const [nickname,setNickname]=useState('')
  const [phone,setPhone]=useState('')
  const [avatarUrl,setAvatarUrl]=useState('')
  const [profileBusy,setProfileBusy]=useState(false)
  const [profileMessage,setProfileMessage]=useState('')
  const [profileMenu,setProfileMenu]=useState(false)
  const [demoExpanded,setDemoExpanded]=useState(true)
  const [notificationOpen,setNotificationOpen]=useState(false)
  const [notifications,setNotifications]=useState<Array<{id:string,title:string,body:string,read_at:string|null,created_at:string}>>([])
  const [notificationError,setNotificationError]=useState('')
  const [notificationBusy,setNotificationBusy]=useState(false)

  const loadNotifications=async()=>{
    if(!supabase){setNotificationError('Connect Supabase to load notifications.');return}
    setNotificationBusy(true);setNotificationError('')
    const {data,error}=await supabase.from('notifications').select('id,title,body,read_at,created_at').order('created_at',{ascending:false}).limit(20)
    if(error)setNotificationError(error.message);else setNotifications(data??[])
    setNotificationBusy(false)
  }
  const markNotificationRead=async(id:string)=>{
    if(!supabase)return
    const {error}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id)
    if(error){setNotificationError(error.message);return}
    setNotifications(rows=>rows.map(row=>row.id===id?{...row,read_at:new Date().toISOString()}:row))
  }
  const unreadCount=notifications.filter(item=>!item.read_at).length
  const nav = navByRole[role]
  const selected = nav.find(n=>n.label===activeNav) ?? nav[0]
  const SelectedIcon = selected.icon
  const roleTitle = roleLabels[role]

  useEffect(()=>{
    let alive=true
    const load=async()=>{
      if(!supabase) return
      const {data:{user}}=await supabase.auth.getUser()
      if(!alive||!user) return
      const name=String(user.user_metadata?.nickname||user.user_metadata?.full_name||'')
      setProfileName(name);setNickname(name);setPhone(String(user.user_metadata?.phone||''));setAvatarUrl(String(user.user_metadata?.avatar_url||''))
    }
    void load()
    return ()=>{alive=false}
  },[])

  const saveProfile=async()=>{
    if(!supabase){setProfileMessage('Connect Supabase to save profile changes.');return}
    setProfileBusy(true);setProfileMessage('')
    try{
      const {data:{user},error:getError}=await supabase.auth.getUser()
      if(getError||!user) throw getError||new Error('Please sign in again.')
      const {error:metaError}=await supabase.auth.updateUser({data:{nickname:nickname.trim(),full_name:nickname.trim(),phone:phone.trim(),avatar_url:avatarUrl}})
      if(metaError) throw metaError
      const {error:rowError}=await supabase.from('profiles').update({full_name:nickname.trim(),nickname:nickname.trim(),phone:phone.trim(),avatar_url:avatarUrl||null}).eq('id',user.id)
      if(rowError) setProfileMessage('Profile updated in your sign-in account. Apply the included profile migration to also save the profile-table fields: '+rowError.message)
      else setProfileMessage('Your profile has been updated.')
      setProfileName(nickname.trim())
    }catch(error){setProfileMessage(error instanceof Error?error.message:'Could not update profile.')}
    finally{setProfileBusy(false)}
  }

  const uploadAvatar=async(file?:File)=>{
    if(!file)return
    if(!supabase){setProfileMessage('Connect Supabase before uploading a profile photo.');return}
    if(!file.type.startsWith('image/')){setProfileMessage('Choose an image file.');return}
    if(file.size>5*1024*1024){setProfileMessage('Choose an image smaller than 5 MB.');return}
    setProfileBusy(true);setProfileMessage('')
    try{
      const {data:{user}}=await supabase.auth.getUser()
      if(!user)throw new Error('Please sign in again.')
      const ext=file.name.split('.').pop()?.toLowerCase()||'jpg'
      const path=`${user.id}/avatar-${Date.now()}.${ext}`
      const {error:uploadError}=await supabase.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type})
      if(uploadError)throw uploadError
      const {data}=supabase.storage.from('avatars').getPublicUrl(path)
      setAvatarUrl(data.publicUrl)
      const {error:updateError}=await supabase.auth.updateUser({data:{avatar_url:data.publicUrl}})
      if(updateError)throw updateError
      setProfileMessage('Photo uploaded. Select Save profile to update your profile record.')
    }catch(error){setProfileMessage(error instanceof Error?error.message:'Photo upload failed. Check the avatars storage bucket and its policies.')}
    finally{setProfileBusy(false)}
  }

  const demoCustomer = <div className="demo-order-card">
    <div className="demo-card-top"><span className="demo-tag">DEMO DATA · NOT A REAL ORDER</span><span className="demo-status">Cleaning in progress</span></div>
    <div className="demo-order-heading"><div className="demo-garment-icon"><Shirt size={25}/></div><div><h3>Achyuta's garment care</h3><p>Order FF-DEMO-001 · Royal Garment Care, Patna (fictional shop)</p></div></div>
    <div className="demo-order-grid"><div><small>Garment</small><strong>1 formal shirt</strong></div><div><small>Service</small><strong>Premium dry cleaning</strong></div><div><small>Sample total</small><strong>₹180</strong></div><div><small>Expected return</small><strong>After 2 days</strong></div></div>
    <div className="demo-timeline"><span className="done">Order placed</span><span className="done">Received by shop</span><span className="current">Garment review</span><span>Cleaning</span><span>Ready for delivery</span></div>
  </div>

  const renderPage=()=>{
    if(activeNav==='Profile' || activeNav==='Profile & settings') return <div className="feature-grid profile-layout">
      <section className="feature-panel profile-editor"><div className="feature-heading"><div><span className="panel-icon"><UserRound size={18}/></span><div><h2>Your profile</h2><p>Update how your details appear across FreshFold.</p></div></div></div>
        <div className="avatar-editor"><div className="avatar-large">{avatarUrl?<img src={avatarUrl} alt="Profile"/>:(nickname||profileName||'F').slice(0,1).toUpperCase()}</div><div><strong>Profile photograph</strong><p>JPG, PNG or WebP · Maximum 5 MB</p><label className="button button-outline upload-label">Upload photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void uploadAvatar(e.target.files?.[0])}/></label></div></div>
        <label className="profile-field">Nickname<input value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="Enter your nickname"/></label>
        <label className="profile-field">Registered email<input value={email} readOnly/></label>
        <label className="profile-field">Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="Enter phone number"/></label>
        <div className="profile-actions"><button className="button button-gold" disabled={profileBusy} onClick={()=>void saveProfile()}>{profileBusy?'Saving…':'Save profile'}</button><button className="button button-outline" onClick={onSignOut}>Sign out</button></div>
        {profileMessage&&<div className="notice notice-info">{profileMessage}</div>}
      </section>
      <aside className="feature-panel"><span className="demo-tag">ACCOUNT SECURITY</span><h3>Account information</h3><p className="feature-muted">Your account role is <strong>{roleTitle}</strong>. Access to orders and business data is controlled by your signed-in identity and Supabase policies.</p><div className="detail-line"><span>Account email</span><strong>{email||'Not available'}</strong></div><div className="detail-line"><span>Account type</span><strong>{roleTitle}</strong></div><div className="detail-line"><span>Authentication</span><strong>{isSupabaseConfigured?'Supabase Auth':'Not configured'}</strong></div></aside>
    </div>

    if(role==='customer' && activeNav==='Overview') return <><div className="feature-grid"><section className="feature-panel"><div className="feature-heading"><div><span className="panel-icon"><ClipboardList size={18}/></span><div><h2>Your FreshFold overview</h2><p>Your services and recent garment-care activity.</p></div></div><span className="demo-tag">SAMPLE PREVIEW</span></div>{demoCustomer}</section><aside className="feature-panel overview-visual"><img src="/assets/freshfold-laundry-team.webp" alt="FreshFold laundry team working together"/><div className="overview-visual-caption"><span className="demo-tag">FRESHFOLD CARE TEAM</span><h2>Every garment, thoughtfully cared for.</h2><p>From careful inspection to a fresh delivery.</p></div><div className="overview-quick-actions">{['Find laundry','My orders','Garment inspection'].map(label=><button className="quick-link" key={label} onClick={()=>setActiveNav(label)}><span>{label}</span><ArrowRight size={15}/></button>)}</div></aside></div><DemoReceipt/></>

    if(role==='customer' && activeNav==='Dry cleaning') return <><section className="feature-panel service-hero"><div><span className="demo-tag">GARMENT CARE COLLECTION</span><h2>Thoughtful care for every fabric.</h2><p>Choose a garment category to explore the dry-cleaning service. Prices shown below are illustrative and must be confirmed by a participating shop.</p></div><img src="https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85" alt="Garments on hangers"/></section><div className="garment-grid">{[{name:'Formal shirts',price:'From ₹120 / piece',img:'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=500&q=80'},{name:'Sarees',price:'Shop quotation required',img:'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=500&q=80'},{name:'Suits & blazers',price:'Shop quotation required',img:'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=500&q=80'},{name:'Dresses & delicate wear',price:'Shop quotation required',img:'https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=500&q=80'}].map(item=><article className="garment-card" key={item.name}><img src={item.img} alt={item.name}/><div><h3>{item.name}</h3><p>{item.price}</p><button className="text-action" onClick={()=>setActiveNav('Find laundry')}>Find a shop <ArrowRight size={14}/></button></div></article>)}</div></>

    if((role==='customer' && activeNav==='Garment inspection') || (role==='shop_owner' && activeNav==='Quality inspection')) return <InspectionWorkspace role={role}/>
    if(role==='customer' && activeNav==='Payments') return <div className="feature-grid billing-layout"><PaymentWorkspace/><aside className="feature-panel platinum-panel"><span className="demo-tag">SECURE BILLING EXPERIENCE</span><div className="platinum-card-art"><div className="card-chip"></div><span className="card-contactless">)))</span><strong>FRESHFOLD</strong><small>PLATINUM MEMBER</small><b>•••• &nbsp; •••• &nbsp; •••• &nbsp; 2048</b><em>VISA</em></div><h3>Premium, protected payments</h3><p className="feature-muted">Payments open Razorpay Checkout. Confirmation is accepted only after the server verifies the Razorpay signature.</p></aside></div>

    if(role==='customer' && activeNav==='My orders') return <section className="feature-panel"><h2>Order history</h2><p className="feature-muted">Your actual orders will appear here after booking. The sample order is kept separate from your real account records.</p>{demoCustomer}</section>

    if(role==='customer' && activeNav==='Find laundry') return <section className="feature-panel"><span className="demo-tag">GOOGLE MAPS DISCOVERY</span><h2>Find a laundry near you</h2><p className="feature-muted">Search the map for laundry services. Add a restricted Google Maps Embed API key in your environment settings to activate the live map.</p><GoogleLaundryMap/><div className="notice notice-info">Map search uses Google Maps Embed. Live FreshFold shop listings and booking still require approved shop records and a Places/search backend.</div></section>

    if(role==='customer' && activeNav==='Pickup & delivery') return <section className="feature-panel"><h2>Pickup & delivery</h2><p className="feature-muted">Manage collection and return addresses, preferred time slots and delivery progress.</p><div className="detail-line"><span>Sample collection</span><strong>Customer address · Demo only</strong></div><div className="detail-line"><span>Sample return</span><strong>Expected after 2 days</strong></div><div className="notice notice-info">Live scheduling and driver assignment will appear when pickup and delivery records are connected.</div></section>

    if(role==='customer' && activeNav==='My addresses') return <section className="feature-panel"><h2>Saved addresses</h2><p className="feature-muted">Your pickup and delivery addresses will be saved to your account. No sample address is presented as a real address.</p><div className="notice notice-info">Address management requires the addresses table and its user-specific Row Level Security policies.</div></section>

    if(role==='shop_owner' && activeNav==='Overview') return <div className="feature-grid"><section className="feature-panel"><span className="demo-tag">DEMO WORKSPACE · NOT REAL REVENUE</span><h2>Shop operations preview</h2><p className="feature-muted">Example shop workflow for Royal Garment Care, a fictional Patna business.</p><div className="demo-order-card"><div className="demo-card-top"><span className="demo-tag">SAMPLE ORDER FF-DEMO-001</span><span className="demo-status">Awaiting shop processing</span></div><h3>Achyuta · 1 formal shirt</h3><p>Premium dry cleaning · Sample return after 2 days · Sample value ₹180</p><div className="demo-timeline"><span className="done">Received</span><span className="current">Inspect</span><span>Clean</span><span>Quality check</span><span>Dispatch</span></div></div></section><aside className="feature-panel overview-visual"><img src="/assets/freshfold-laundry-team.webp" alt="FreshFold laundry professionals at work"/><div className="overview-visual-caption"><span className="demo-tag">SHOP FLOOR</span><h2>Care, craft and consistency.</h2><p>Your team’s daily garment-care hub.</p></div><div className="overview-quick-actions">{['Incoming orders','Pickup management','Quality inspection'].map(label=><button className="quick-link" key={label} onClick={()=>setActiveNav(label)}>{label}<ArrowRight size={15}/></button>)}</div></aside></div>

    if(role==='delivery' && activeNav==='Overview') return <div className="feature-grid"><section className="feature-panel"><span className="demo-tag">DEMO ASSIGNMENT · NOT DISPATCHED</span><h2>Delivery workspace preview</h2><div className="demo-order-card"><div className="demo-order-heading"><div className="demo-garment-icon"><Truck size={24}/></div><div><h3>Sample garment return</h3><p>FF-DEMO-001 · Royal Garment Care, Patna (fictional)</p></div></div><div className="demo-order-grid"><div><small>Task</small><strong>Return delivery</strong></div><div><small>Customer</small><strong>Achyuta (demo)</strong></div><div><small>Schedule</small><strong>After 2 days</strong></div><div><small>Task status</small><strong>Example only</strong></div></div></div></section><aside className="feature-panel overview-visual"><img src="/assets/freshfold-laundry-team.webp" alt="FreshFold team preparing garments for delivery"/><div className="overview-visual-caption"><span className="demo-tag">DELIVERY PARTNER</span><h2>From our hands to their home.</h2><p>Keep every pickup and return moving.</p></div><div className="overview-quick-actions">{['New assignments','Pickup tasks','Delivery tasks','Navigation'].map(label=><button className="quick-link" key={label} onClick={()=>setActiveNav(label)}>{label}<ArrowRight size={15}/></button>)}</div></aside></div>

    const copyByNav:Record<string,{title:string,description:string,steps:string[]}>={
      'Services & pricing':{title:'Services & pricing',description:'Create and maintain the services offered by your laundry business.',steps:['Add garment categories and service descriptions','Set price per piece, kg, pair or set','Publish only services your shop can fulfil']},
      'Incoming orders':{title:'Incoming orders',description:'Review customer requests and manage each garment through your shop.',steps:['Review customer and garment details','Accept or reject a genuine order','Update cleaning and quality-check status']},
      'Pickup management':{title:'Pickup management',description:'Coordinate approved collections and handover records.',steps:['View assigned pickup requests','Confirm collection with timestamp','Update the order handover status']},
      'Quality inspection':{title:'Quality inspection',description:'Record garment condition before and after cleaning.',steps:['Review customer-uploaded photographs','Record stains, damage and garment condition','Complete final quality checks']},
      'Business profile':{title:'Business profile',description:'Maintain your shop identity and customer-facing information.',steps:['Business name, address and contact','Shop images, hours and service area','Verification and listing status']},
      'New assignments':{title:'New assignments',description:'View delivery work assigned to your authenticated account.',steps:['Review pickup and return tasks','Accept only available assignments','Follow the permitted route and status workflow']},
      'Pickup tasks':{title:'Pickup tasks',description:'Manage garment collections assigned to you.',steps:['Confirm arrival','Record collection','Update handover status']},
      'Delivery tasks':{title:'Delivery tasks',description:'Manage completed garments ready for customer return.',steps:['Review delivery details','Confirm handover securely','Mark delivery complete']},
      'Navigation':{title:'Navigation',description:'Route guidance will be connected through Google Maps Platform.',steps:['Open an assigned destination','View route and estimated travel time','Share status updates with the order']},
      'Earnings':{title:'Earnings',description:'Only verified completed work and approved payouts belong here.',steps:['View completed delivery records','Review earnings calculation','Track payout status']},
      'Availability':{title:'Availability',description:'Manage whether you can receive new delivery assignments.',steps:['Set available or unavailable','Review active tasks before going offline','Keep profile and vehicle details current']},
      'Shop verification':{title:'Shop verification',description:'Track the review status of your shop application.',steps:['Complete business information','Submit required verification details','Wait for administrator approval']},
      'Employees':{title:'Employees',description:'Manage authorized staff members for your shop.',steps:['Invite team members securely','Assign limited operational permissions','Review active staff access']},
      'Revenue & reports':{title:'Revenue & reports',description:'Business reporting will use verified orders and payments only.',steps:['Review completed orders','Reconcile verified payments','Export operational reports']},
      'Customers':{title:'Customers',description:'Customer records are accessible only according to platform permissions.',steps:['Find customer-linked orders','Review permitted contact information','Resolve service questions']},
      'All orders':{title:'All orders',description:'Platform-wide order oversight for authorized administrators.',steps:['Search order references','Review order status history','Investigate exceptions']},
      'Payments & refunds':{title:'Payments & refunds',description:'Review payment confirmations and refund requests.',steps:['Verify gateway events','Review refund eligibility','Record authorized resolutions']},
      'Complaints':{title:'Complaints',description:'Track service concerns and resolutions.',steps:['Review reported issue','Assign responsible team','Record resolution']},
      'Audit & security':{title:'Audit & security',description:'Review security and operational events.',steps:['Inspect access events','Review role changes','Monitor sensitive operations']},
      'Platform settings':{title:'Platform settings',description:'Manage platform configuration with appropriate administrative access.',steps:['Review platform configuration','Maintain support information','Keep integrations and policies secure']}
    }
    const page=copyByNav[activeNav]||{title:activeNav,description:'This workspace is ready for its dedicated data and actions.',steps:['Connect the relevant Supabase records','Apply role-specific access policies','Enable the corresponding workflow actions']}
    return <div className="feature-grid"><section className="feature-panel"><div className="feature-heading"><div><span className="panel-icon"><SelectedIcon size={18}/></span><div><h2>{page.title}</h2><p>{page.description}</p></div></div></div><div className="workflow-list">{page.steps.map((step,i)=><div className="workflow-step" key={step}><span>{i+1}</span><p>{step}</p></div>)}</div><div className="notice notice-info">This section now has its own dedicated layout and workflow guide. Live actions require the matching database records, policies and service integration; no fake transactions are created.</div></section><aside className="feature-panel"><span className="demo-tag">SAMPLE EXPERIENCE</span><h3>Achyuta demonstration</h3><p className="feature-muted">A permanent read-only sample helps every account understand how FreshFold works. Sample records never become real assignments, revenue or payments.</p><button className="quick-link" onClick={()=>setActiveNav('Overview')}>View workspace overview <ArrowRight size={15}/></button></aside></div>
  }

  return <main className="dashboard-shell">
    <aside className={`sidebar ${menuOpen?'sidebar-open':''}`}>
      <div className="sidebar-brand"><Brand/><button className="icon-button mobile-only" onClick={()=>setMenuOpen(false)}><ArrowLeft/></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav>{nav.map(item=>{const Icon=item.icon;return <button key={item.label} onClick={()=>{setActiveNav(item.label);setMenuOpen(false)}} className={activeNav===item.label?'nav-active':''}><Icon size={17}/><span>{item.label}</span>{activeNav===item.label&&<ChevronRight size={15}/>}</button>})}</nav>
      <div className="sidebar-bottom"><div className="help-card"><Sparkles size={17}/><strong>Need a hand?</strong><small>FreshFold support is here to help.</small></div><button className="logout-button" onClick={onSignOut}><LogOut size={17}/>Sign out</button></div>
    </aside>
    <section className="dashboard-main">
      <header className="dashboard-topbar"><button className="icon-button mobile-only" onClick={()=>setMenuOpen(!menuOpen)}><Menu/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/><strong>{activeNav}</strong></div><div className="top-actions"><div className="notification-wrap"><button className="icon-button notification-trigger" aria-label="Notifications" aria-expanded={notificationOpen} onClick={()=>{setNotificationOpen(open=>!open);if(!notificationOpen)void loadNotifications()}}><Bell/>{unreadCount>0&&<span className="notification-count">{unreadCount>9?'9+':unreadCount}</span>}</button>{notificationOpen&&<div className="notification-popover"><div className="notification-head"><strong>Notifications</strong><button onClick={()=>void loadNotifications()}>Refresh</button></div>{notificationError&&<p className="notification-empty">{notificationError}</p>}{notificationBusy?<p className="notification-empty">Loading notifications…</p>:notifications.length===0?<p className="notification-empty">You’re all caught up. New order and account updates will appear here.</p>:notifications.map(item=><button className={`notification-item ${item.read_at?'is-read':''}`} key={item.id} onClick={()=>void markNotificationRead(item.id)}><strong>{item.title}</strong><span>{item.body}</span><small>{new Date(item.created_at).toLocaleString()} · {item.read_at?'Read':'Mark as read'}</small></button>)}</div>}</div><div className="profile-menu-wrap"><button className="user-chip profile-trigger" onClick={()=>setProfileMenu(!profileMenu)} aria-expanded={profileMenu}><span>{avatarUrl?<img src={avatarUrl} alt=""/>:(profileName||email||'F').slice(0,1).toUpperCase()}</span><div><strong>{profileName||roleTitle}</strong><small>{email||'Signed-in account'}</small></div><ChevronRight size={13}/></button>{profileMenu&&<div className="profile-dropdown"><button onClick={()=>{setActiveNav(role==='delivery'?'Profile':'Profile & settings');setProfileMenu(false)}}><UserRound size={15}/> Edit profile</button><button onClick={()=>{setProfileMenu(false);onSignOut()}}><LogOut size={15}/> Sign out</button></div>}</div></div></header>
      <div className="dashboard-content">
        <div className="dashboard-welcome"><div><div className="eyebrow"><span/> {roleTitle.toUpperCase()} WORKSPACE</div><h1>{activeNav==='Overview'?'Good to have you here.':activeNav}</h1><p>Manage your FreshFold activity from one place.</p></div><div className="date-chip"><Clock3 size={15}/> Live workspace</div></div>
        {!isSupabaseConfigured&&<div className="notice notice-info"><AlertCircle size={18}/><span>Supabase is not configured. The demonstration experience is available, but real accounts and transactions require your Supabase environment settings.</span></div>}
        {role==='admin'&&(activeNav==='Shop approvals'||activeNav==='Delivery approvals')&&<AdminApplications requestedRole={activeNav==='Shop approvals'?'shop_owner':'delivery'}/>}
        <div className="stat-grid">{(role==='customer'?[['Active orders','1','Includes sample preview'],['Completed orders','0','Real account records'],['Saved addresses','0','Add your locations'],['Payments','—','Verified payments only']]:role==='shop_owner'?[['New orders','1 demo','Not a real order'],['In progress','1 demo','Sample garments'],['Completed','0','Real shop records'],['Revenue','₹0','No demo revenue']]:role==='delivery'?[['New tasks','1 demo','Not a real assignment'],['Active pickups','0','Real assignments'],['Deliveries','1 demo','Sample only'],['Earnings','₹0','Verified payouts only']]:[['Customers','—','Live records'],['Shop applications','—','Awaiting verification'],['Delivery partners','—','Partner applications'],['Orders','1 demo','Sample only']]).map(([title,value,sub])=><div className="stat-card" key={title}><span>{title}</span><strong>{value}</strong><small>{sub}</small></div>)}</div>
        {renderPage()}
        <div className="dashboard-footnote"><LockKeyhole size={14}/> Demo examples are clearly labelled and are never treated as real orders, payments, revenue or assignments.</div>
      </div>
    </section>
  </main>
}

type PayableOrder={id:string,order_number:number,status:string,estimated_total:number,final_total:number|null,currency:string,payment_status:string}
function PaymentWorkspace(){
  const [orders,setOrders]=useState<PayableOrder[]>([])
  const [loading,setLoading]=useState(true)
  const [busyOrder,setBusyOrder]=useState('')
  const [message,setMessage]=useState('')
  const loadOrders=async()=>{
    if(!supabase){setLoading(false);setMessage('Connect Supabase to load payable orders.');return}
    setLoading(true)
    const {data:{user}}=await supabase.auth.getUser()
    if(!user){setLoading(false);setMessage('Please sign in again.');return}
    const {data,error}=await supabase.from('orders').select('id,order_number,status,estimated_total,final_total,currency,payment_status').eq('customer_id',user.id).order('created_at',{ascending:false})
    if(error)setMessage(error.message);else setOrders((data??[]) as PayableOrder[])
    setLoading(false)
  }
  useEffect(()=>{void loadOrders()},[])
  const pay=async(order:PayableOrder)=>{
    if(!supabase)return
    let checkoutOpened=false
    setBusyOrder(order.id);setMessage('Preparing secure payment…')
    try{
      const {data:created,error:createError}=await supabase.functions.invoke('create-payment-order',{body:{order_id:order.id}})
      if(createError)throw createError
      if(!created?.success)throw new Error(created?.error||'Could not create payment order.')
      const win=window as any
      if(!win.Razorpay){
        await new Promise<void>((resolve,reject)=>{
          const script=document.createElement('script')
          script.src='https://checkout.razorpay.com/v1/checkout.js'
          script.onload=()=>resolve();script.onerror=()=>reject(new Error('Razorpay Checkout could not be loaded. Check your network or content-security policy.'))
          document.body.appendChild(script)
        })
      }
      const checkout=new win.Razorpay({
        key:created.key_id,
        amount:created.amount,
        currency:created.currency,
        name:'FreshFold',
        description:`Payment for order #${order.order_number}`,
        order_id:created.razorpay_order_id,
        theme:{color:'#c7a66b'},
        handler:async(response:any)=>{
          try{
            setMessage('Verifying payment securely…')
            const {data:verified,error:verifyError}=await supabase!.functions.invoke('verify-payment',{body:{payment_id:created.payment_id,razorpay_order_id:response.razorpay_order_id,razorpay_payment_id:response.razorpay_payment_id,razorpay_signature:response.razorpay_signature}})
            if(verifyError)throw verifyError
            if(!verified?.success)throw new Error(verified?.error||'Payment verification failed.')
            setMessage('Payment verified successfully. Your order is marked paid.')
            await loadOrders()
          }catch(error){setMessage(error instanceof Error?error.message:'Payment verification failed.')}
          finally{setBusyOrder('')}
        },
        modal:{ondismiss:()=>{setBusyOrder('');setMessage('Payment window closed. Your order has not been marked paid.')}}
      })
      checkout.on('payment.failed',(failure:any)=>{setBusyOrder('');setMessage(failure?.error?.description||'Payment failed. You can try again.')})
      checkout.open()
      checkoutOpened=true
      setMessage('Complete payment in the Razorpay secure checkout window.')
    }catch(error){setMessage(error instanceof Error?error.message:'Payment could not be started.')}
    finally{if(!checkoutOpened)setBusyOrder('')}
  }
  return <section className="feature-panel payment-workspace"><div className="feature-heading"><div><span className="panel-icon"><CreditCard size={18}/></span><div><h2>Payments & receipts</h2><p>Pay only for your authenticated FreshFold orders.</p></div></div><button className="icon-button" onClick={()=>void loadOrders()} aria-label="Refresh orders"><RefreshCw size={16}/></button></div>
    {loading?<p className="feature-muted">Loading your orders…</p>:orders.length===0?<p className="feature-muted">No orders are available for payment yet. Orders will appear here after they are created.</p>:<div className="payable-order-list">{orders.map(order=>{const amount=Number(order.final_total??order.estimated_total??0);return <article className="payable-order" key={order.id}><div><span className="demo-tag">ORDER #{order.order_number}</span><h3>{order.status.replaceAll('_',' ')}</h3><p>{new Intl.NumberFormat('en-IN',{style:'currency',currency:order.currency||'INR'}).format(amount)}</p></div><div className="payable-action">{order.payment_status==='paid'?<span className="paid-pill"><CheckCircle2 size={14}/> Paid</span>:<button className="button button-gold" disabled={busyOrder===order.id||amount<=0} onClick={()=>void pay(order)}>{busyOrder===order.id?'Preparing…':'Pay securely'} <ArrowRight size={15}/></button>}</div></article>})}</div>}
    {message&&<div className="notice notice-info" role="status">{message}</div>}
    <p className="feature-muted">Payment status is updated only after server-side Razorpay signature verification. The order total is calculated from the database, not from browser input.</p>
  </section>
}

function GoogleLaundryMap(){
  const [query,setQuery]=useState('laundry near me')
  const [location,setLocation]=useState<{lat:number,lng:number}|null>(null)
  const [message,setMessage]=useState('')
  const key=(import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string|undefined)?.trim()
  const useMyLocation=()=>{
    if(!navigator.geolocation){setMessage('Location is not available in this browser.');return}
    setMessage('Requesting your location…')
    navigator.geolocation.getCurrentPosition(
      position=>{setLocation({lat:position.coords.latitude,lng:position.coords.longitude});setMessage('Showing map around your current location.')},
      ()=>setMessage('Location permission was not granted. Search by area instead.'),
      {enableHighAccuracy:true,timeout:10000,maximumAge:60000}
    )
  }
  const mapUrl=key?`https://www.google.com/maps/embed/v1/search?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query||'laundry near me')}${location?`&center=${location.lat},${location.lng}&zoom=13`:''}`:''
  return <div className="google-map-panel"><div className="map-search-row"><input value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter')setQuery(event.currentTarget.value)}} placeholder="Search laundry, dry cleaning or area"/><button className="button button-gold" onClick={useMyLocation}><MapPin size={15}/> Use my location</button></div>{message&&<p className="feature-muted" role="status">{message}</p>}{key?<iframe title="Google Maps laundry search" src={mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/>:<div className="map-key-placeholder"><Map size={34}/><strong>Google Maps key required</strong><span>Add VITE_GOOGLE_MAPS_API_KEY to .env.local and enable Maps Embed API in Google Cloud.</span></div>}</div>
}

function DemoReceipt(){
  return <section className="feature-panel receipt-panel"><div className="receipt-top"><div><span className="receipt-brand">freshfold</span><small>GARMENT CARE & DRY CLEANING</small></div><span className="demo-tag">DEMO RECEIPT · NOT PAYABLE</span></div><div className="receipt-meta"><span>Order FF-DEMO-001</span><span>Customer: Achyuta</span><span>Shop: Royal Garment Care (fictional)</span></div><div className="receipt-row"><span>Formal shirt dry cleaning</span><strong>₹120</strong></div><div className="receipt-row"><span>Sample pickup charge</span><strong>₹30</strong></div><div className="receipt-row"><span>Sample delivery charge</span><strong>₹30</strong></div><div className="receipt-total"><span>Sample total</span><strong>₹180</strong></div><div className="receipt-bottom"><div><strong>Sample payment: UNPAID</strong><small>Expected garment return: after 2 days</small></div><div className="qr-placeholder"><div className="fake-qr"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div><small>NOT A PAYMENT QR</small></div></div></section>
}

export default App
