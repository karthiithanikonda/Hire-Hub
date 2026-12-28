import { Briefcase, LogOut, MessageCircle, Plus, Radar as RadarIcon, Search, UserRound } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { io } from 'socket.io-client'
import { areas } from '../../shared/areas.js'
import { api, AppContext, useApp } from './lib'
import { Empty } from './parts'
import { Home } from './pages/Home'
import { Job } from './pages/Job'
import { Jobs } from './pages/Jobs'
import { Radar } from './pages/Radar'

// The start page and the search load at once, the other pages when they are opened.
const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })))
const account = () => import('./pages/Account')
const hire = () => import('./pages/Hire')
const Activity = page(() => import('./pages/Activity'), 'Activity')
const Chat = page(() => import('./pages/Chat'), 'Chat')
const PostJob = page(() => import('./pages/PostJob'), 'PostJob')
const [Login, Profile, Signup] = ['Login', 'Profile', 'Signup'].map((n) => page(account, n))
const [Hire, HireJob] = ['Hire', 'HireJob'].map((n) => page(hire, n))

const readPlace = () => {
  try {
    const p = JSON.parse(localStorage.getItem('place'))
    if (Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && typeof p.area === 'string') return p
  } catch { /* nothing saved, or the browser blocks storage */ }
  const { name, lat, lng } = areas[0]
  return { area: name, lat, lng }
}

export function App() {
  const [session, setSession] = useState(null)
  const [error, setError] = useState(null)
  const [place, setPlaceState] = useState(readPlace)
  const [notes, setNotes] = useState([])
  const listeners = useRef(new Set())
  const { pathname } = useLocation()
  const user = session?.user ?? null

  const enter = useCallback((next) => {
    setSession(next)
    if (next.user) setPlaceState({ area: next.user.area, lat: next.user.lat, lng: next.user.lng })
  }, [])
  const setPlace = useCallback((p) => {
    setPlaceState(p)
    try { localStorage.setItem('place', JSON.stringify(p)) } catch { /* works without it */ }
  }, [])
  const setUnread = useCallback((unread) => setSession((s) => ({ ...s, unread })), [])
  const toast = useCallback((text, to) => {
    const id = Math.random()
    setNotes((n) => [...n.slice(-2), { id, text, to }])
    setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), 6000)
  }, [])
  /** Pages listen to live events here. The returned function stops listening. */
  const onLive = useCallback((fn) => {
    listeners.current.add(fn)
    return () => listeners.current.delete(fn)
  }, [])

  useEffect(() => { api('GET', '/session').then(enter, setError) }, [enter])

  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    const socket = io()
    let first = true
    socket.on('connect', () => {
      // After a lost connection, open pages load again so that nothing is missed.
      if (!first) for (const fn of listeners.current) fn('again', {})
      first = false
    })
    socket.onAny((event, data) => {
      const handled = [...listeners.current].map((fn) => fn(event, data)).some(Boolean)
      if (event === 'notice') toast(data.text, data.to)
      if (event === 'message' && data.senderId !== userId && !handled) {
        setSession((s) => ({ ...s, unread: s.unread + 1 }))
        toast(`${data.from}: ${data.body.slice(0, 80)}`, `/chat/${data.chatId}`)
      }
    })
    return () => { socket.disconnect() }
  }, [userId, toast])

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  const value = useMemo(() => ({ user, unread: session?.unread ?? 0, enter, place, setPlace, setUnread, toast, onLive }), [user, session, enter, place, setPlace, setUnread, toast, onLive])
  if (error) return <main className="wrap"><Empty title="Hire-Hub is not answering"><p>{error.message}</p></Empty></main>
  if (!session) return null

  const only = (role, view) => (!user ? <Navigate to="/login" state={{ from: pathname }} replace /> : role && user.role !== role ? <Navigate to="/" replace /> : view)
  return (
    <AppContext.Provider value={value}>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">
        <Suspense fallback={null}><Routes>
          <Route path="/" element={user ? <Navigate to={user.role === 'employer' ? '/hire' : '/jobs'} replace /> : <Home />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:id" element={<Job />} />
          <Route path="/radar" element={<Radar />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/me" element={only(null, <Profile />)} />
          <Route path="/activity" element={only('seeker', <Activity />)} />
          <Route path="/chat/:id?" element={only(null, <Chat />)} />
          <Route path="/hire" element={only('employer', <Hire />)} />
          <Route path="/hire/new" element={only('employer', <PostJob />)} />
          <Route path="/hire/:id" element={only('employer', <HireJob />)} />
          <Route path="*" element={<Empty title="This page does not exist"><Link className="btn" to="/">Go to the start page</Link></Empty>} />
        </Routes></Suspense>
      </main>
      <div className="toasts" role="status">
        {notes.map((n) => (n.to ? <Link key={n.id} to={n.to} onClick={() => setNotes((all) => all.filter((x) => x.id !== n.id))}>{n.text}</Link> : <p key={n.id}>{n.text}</p>))}
      </div>
    </AppContext.Provider>
  )
}

function Header() {
  const { user, unread } = useApp()
  const seeker = user?.role !== 'employer'
  const logout = async () => {
    await api('POST', '/logout').catch(() => {})
    window.location.assign('/') // a fresh page, so nothing of this person stays in memory
  }
  return (
    <header className="top">
      <Link className="logo" to="/"><img src="/favicon.svg" alt="" width="30" height="30" />Hire-Hub</Link>
      <nav aria-label="Main">
        {seeker && <NavLink to="/jobs"><Search />Jobs</NavLink>}
        {seeker && <NavLink to="/radar"><RadarIcon />Walk-ins</NavLink>}
        {user && seeker && <NavLink to="/activity"><Briefcase />Activity</NavLink>}
        {!seeker && <NavLink to="/hire" end><Briefcase />My jobs</NavLink>}
        {!seeker && <NavLink to="/hire/new"><Plus />Post a job</NavLink>}
        {user && <NavLink to="/chat"><MessageCircle />Chat{unread > 0 && <b className="count" aria-label={`${unread} unread`}>{unread}</b>}</NavLink>}
        {user && <NavLink to="/me"><UserRound />Profile</NavLink>}
      </nav>
      {user
        ? <button className="icon" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={20} /></button>
        : <span className="entry"><Link to="/login">Sign in</Link><Link className="btn dark" to="/signup">Join free</Link></span>}
    </header>
  )
}
