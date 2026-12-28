import { FileText, Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { findSkills } from '../../shared/skills.js'
import { api, useApp } from './lib'

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition

/** Speaking instead of typing. The browser turns the voice into text, Hire-Hub never gets the sound. */
export function VoiceButton({ onText }) {
  const { toast } = useApp()
  const [listening, setListening] = useState(false)
  const running = useRef(null)
  useEffect(() => () => running.current?.abort(), [])
  if (!Recognition) return null
  const start = () => {
    if (listening) return running.current.stop()
    const r = new Recognition()
    running.current = r
    r.lang = 'en-IN'
    r.interimResults = true
    r.onresult = (e) => {
      const text = [...e.results].map((x) => x[0].transcript).join('')
      onText(text, e.results[e.results.length - 1].isFinal)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed') toast('Allow the microphone in your browser to search by voice.')
      else if (e.error === 'no-speech') toast('Nothing was heard. Try again a little louder.')
      else if (e.error !== 'aborted') toast('Voice search is not available right now.')
    }
    r.onend = () => setListening(false)
    setListening(true)
    r.start()
  }
  return (
    <button type="button" className={`icon mic ${listening ? 'on' : ''}`} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Search by voice'} title="Search by voice. Your browser's speech service turns your voice into text." onClick={start}>
      <Mic size={21} />
    </button>
  )
}

/** Suggests skills from a text while the person writes, and from a resume. Nothing is added without a tap. */
export function SkillReader({ text, skills, onAdd, resume = false }) {
  const { toast } = useApp()
  const [fromText, setFromText] = useState([])
  const [fromFile, setFromFile] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    const wait = setTimeout(() => {
      if (text.trim().length < 12) return setFromText([])
      api('POST', '/skills', { text }).then(
        (r) => current && setFromText(r.skills),
        () => current && setFromText(findSkills(text).map((name) => ({ name, from: 'words' }))),
      )
    }, 700)
    return () => { current = false; clearTimeout(wait) }
  }, [text])

  const upload = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 3e6) return toast('Choose a PDF smaller than 3 MB.')
    setBusy(true)
    try {
      const res = await fetch('/api/resume', { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: file })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'This PDF could not be read')
      setFromFile(data.skills)
    } catch (err) {
      toast(err.message)
    }
    setBusy(false)
  }

  const all = new Map([...fromText, ...(fromFile ?? [])].map((s) => [s.name, s]))
  const open = [...all.values()].filter((s) => !skills.includes(s.name))
  return (
    <div className="reader">
      {resume && (
        <p>
          <label className="btn plain file"><FileText size={18} />{busy ? 'Reading…' : 'Read skills from my resume'}<input type="file" accept="application/pdf" disabled={busy} onChange={upload} /></label>
          <span className="soft small"> PDF. It is read once and not saved.</span>
        </p>
      )}
      {fromFile && !fromFile.length && <p className="soft small">No known skill was found in this resume.</p>}
      {open.length > 0 && (
        <div className="found-skills" role="group" aria-label="Suggested skills">
          <span>Found in your {fromFile ? 'resume and text' : 'text'}:</span>
          {open.map((s) => (
            <button type="button" key={s.name} className="chip-btn" onClick={() => onAdd(s.name)}>
              Add {s.name}{s.from === 'meaning' && <span className="soft small"> from “{s.quote}”</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
