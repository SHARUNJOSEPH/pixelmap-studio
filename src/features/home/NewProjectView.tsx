import { useState, type FormEvent } from 'react'

type NewProjectViewProps = {
  onCancel: () => void
  onCreate: (name: string) => void
}

export function NewProjectView({ onCancel, onCreate }: NewProjectViewProps) {
  const [name, setName] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onCreate(name)
  }
  return (
    <section className="new-project-view" aria-labelledby="new-project-title">
      <div className="view-heading"><div><p className="app-kicker">Project setup · local-first</p><h2 id="new-project-title">Create a new project</h2></div></div>
      <form className="new-project-form" onSubmit={submit}>
        <label htmlFor="projectName">Project name<input id="projectName" name="projectName" autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Marina facade – P3.9" /></label>
        <p className="form-help">Your project stays on this device until you explicitly export or sync it.</p>
        <div className="form-actions"><button type="button" onClick={onCancel}>Cancel</button><button className="primary-action" type="submit">Create project</button></div>
      </form>
    </section>
  )
}

