import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ago, statusName, useApp, useLoad } from '../lib'
import { Empty, JobRow, Loaded } from '../parts'

export function Activity() {
  const state = useLoad('/activity')
  const { onLive } = useApp()
  const { reload } = state
  useEffect(() => onLive((event) => { if (event !== 'message') reload() }), [onLive, reload])
  return (
    <div className="wrap">
      <h1>Your activity</h1>
      <Loaded state={state}>
        {({ applications, tokens, saved }) => {
          const next = tokens.filter((j) => j.walkin.state !== 'over')
          if (!applications.length && !next.length && !saved.length) return <Empty title="Nothing here yet"><p>Jobs you apply for or save will be listed here.</p><Link className="btn" to="/jobs">Find jobs</Link></Empty>
          return (
            <>
              {next.length > 0 && <section><h2>Interviews</h2><ul className="jobs">{next.map((j) => <JobRow key={j.id} job={j}><p><b>Token {j.token}.</b> {j.walkin.place}</p></JobRow>)}</ul></section>}
              {applications.length > 0 && <section><h2>Applications</h2><ul className="jobs">{applications.map((j) => <JobRow key={j.id} job={j}><p><span className={`status ${j.status}`}>{statusName[j.status]}</span> You applied {ago(j.appliedAt)}.</p></JobRow>)}</ul></section>}
              {saved.length > 0 && <section><h2>Saved</h2><ul className="jobs">{saved.map((j) => <JobRow key={j.id} job={j} />)}</ul></section>}
            </>
          )
        }}
      </Loaded>
    </div>
  )
}
