'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { authClient } from '@/lib/auth-client'

export function AuthPanel({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isSignup = mode === 'sign-up'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email') ?? '')
    const password = String(data.get('password') ?? '')
    const result = isSignup
      ? await authClient.signUp.email({ email, password, name: String(data.get('name') ?? '') })
      : await authClient.signIn.email({ email, password })
    setBusy(false)
    if (result.error) {
      setError('Those credentials could not be verified. Check your details and try again.')
      return
    }
    router.push('/')
    router.refresh()
  }

  return (
    <div className="auth-layout">
      <section className="auth-art" aria-label="The Late Hour archive">
        <Link className="brand" href="/"><span className="brand-mark">LH</span><span>Private records / Est. 1932</span></Link>
        <h1>The Late<br />Hour.</h1>
        <span className="type-label">An investigator&apos;s working archive</span>
      </section>
      <section className="auth-card">
        <span className="type-label">Restricted reading room</span>
        <h2>{isSignup ? 'Open a new file' : 'Return to the archive'}</h2>
        <p>{isSignup ? 'Create your private investigator account.' : 'Sign in to continue your research.'}</p>
        <form onSubmit={submit}>
          {isSignup && <div className="field"><label htmlFor="name">Investigator name</label><input id="name" name="name" autoComplete="name" required maxLength={80} /></div>}
          <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={8} maxLength={128} /></div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="action-button" disabled={busy} type="submit" style={{ width: '100%', marginTop: 12 }}>{busy ? 'Checking the record…' : isSignup ? 'Create private account' : 'Unlock the archive'}</button>
        </form>
        <p style={{ marginTop: 22, fontSize: 16 }}>{isSignup ? 'Already have a file here?' : 'New to the reading room?'}{' '}
          <Link href={isSignup ? '/sign-in' : '/sign-up'} style={{ color: 'var(--blood)' }}>{isSignup ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </section>
    </div>
  )
}
