import type { Metadata } from 'next'
import { AuthPanel } from '@/components/auth-panel'

export const metadata: Metadata = { title: 'Sign in — The Late Hour' }

export default function SignInPage() {
  return <AuthPanel mode="sign-in" />
}
