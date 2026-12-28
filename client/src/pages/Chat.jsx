import { Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useParams } from 'react-router-dom'
import { ago, api, useApp, useLoad } from '../lib'
import { Empty, Loaded, Notice } from '../parts'

const time = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export function Chat() {
  const { id } = useParams()
  const { onLive } = useApp()
  const chats = useLoad('/chats')
  const { reload } = chats
  useEffect(() => onLive((event) => { if (event !== 'notice') reload() }), [onLive, reload])
  return (
    <div className={`chat ${id ? 'open' : ''}`}>
      <div className="chat-list">
        <h1>Chat</h1>
        <Loaded state={chats}>
          {(list) => list.length ? (
            <ul>
              {list.map((c) => (
                <li key={c.id}>
                  <NavLink to={`/chat/${c.id}`}>
                    <b>{c.other}</b>
                    {c.unread > 0 && String(c.id) !== id && <span className="count">{c.unread}</span>}
                    <span className="soft small">{c.title}, {ago(c.last.createdAt)}</span>
                    <span className="last">{c.last.body}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          ) : <p className="soft">No messages yet. Open a job and ask a question.</p>}
        </Loaded>
      </div>
      <div className="chat-room">{id ? <Room key={id} id={id} onSent={reload} /> : <Empty title="Choose a chat" />}</div>
    </div>
  )
}

function Room({ id, onSent }) {
  const { user, setUnread, onLive } = useApp()
  const [chat, setChat] = useState(null)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)

  const load = useCallback(() => api('GET', `/chats/${id}`).then((c) => { setChat(c); setUnread(c.unread) }, setError), [id, setUnread])
  useEffect(() => { load() }, [load])
  const add = useCallback((m) => setChat((c) => (!c || c.messages.some((x) => x.id === m.id) ? c : { ...c, messages: [...c.messages, m] })), [])

  useEffect(() => onLive((event, data) => {
    if (event === 'again') load()
    if (String(data.chatId) !== id) return false
    if (event === 'seen') setChat((c) => c && { ...c, messages: c.messages.map((m) => ({ ...m, seen: true })) })
    if (event === 'message') {
      add(data)
      if (data.senderId !== user.id) api('POST', `/chats/${id}/seen`).then((r) => setUnread(r.unread), () => {})
      return true
    }
    return false
  }), [onLive, id, user.id, add, load, setUnread])

  const count = chat?.messages.length
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [count])

  const send = async (e) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError(null)
    try {
      add(await api('POST', `/chats/${id}`, { body }))
      setText('')
      onSent()
    } catch (err) {
      setError(err)
    }
    setBusy(false)
  }

  if (!chat) return error ? <Notice tone="bad">{error.message}</Notice> : <p className="soft pad">Loading…</p>
  const lastMine = chat.messages.findLast((m) => m.senderId === user.id)
  return (
    <>
      <header>
        <Link className="back" to="/chat">All chats</Link>
        <h2>{chat.other}</h2>
        <Link to={user.role === 'employer' ? `/hire/${chat.jobId}` : `/jobs/${chat.jobId}`}>{chat.title}</Link>
      </header>
      <ol className="messages" aria-live="polite">
        {!chat.messages.length && <li className="hint">Say hello. {chat.other} gets your message at once.</li>}
        {chat.messages.map((m) => (
          <li key={m.id} className={m.senderId === user.id ? 'mine' : ''}>
            <p>{m.body}</p>
            <span>{time(m.createdAt)}{m === lastMine && (m.seen ? ', seen' : ', sent')}</span>
          </li>
        ))}
        <li ref={end} className="end" aria-hidden="true" />
      </ol>
      {error && <Notice tone="bad">{error.message}</Notice>}
      <form onSubmit={send}>
        <label className="grow"><span className="sr">Message</span><input value={text} maxLength={1000} autoComplete="off" onChange={(e) => setText(e.target.value)} placeholder="Write a message" /></label>
        <button className="btn" aria-label="Send" disabled={busy || !text.trim()}><Send size={20} /></button>
      </form>
    </>
  )
}
