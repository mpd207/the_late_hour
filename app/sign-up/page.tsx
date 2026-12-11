import type { Metadata } from 'next'
import { AuthPanel } from '@/components/auth-panel'

export const metadata: Metadata = { title: 'Create account — The Late Hour' }

export default function SignUpPage() {
  return <AuthPanel mode="sign-up" />
}
