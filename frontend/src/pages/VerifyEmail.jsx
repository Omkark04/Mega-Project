import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import * as authService from '@/services/auth.service'
import Spinner from '@/components/common/Spinner'

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const [state, setState] = useState('loading')
  const started = useRef(false) // avoid double request in React StrictMode

  useEffect(() => {
    if (started.current) return
    started.current = true
    const token = params.get('token')
    if (!token) { setState('error'); return }
    authService.verifyEmail(token).then(() => setState('ok')).catch(() => setState('error'))
  }, [params])

  if (state === 'loading') return <Spinner />
  const ok = state === 'ok'
  return (
    <div className="animate-scale-in py-4 text-center">
      <div className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${ok ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
        {ok ? <CheckCircle2 size={28} /> : <XCircle size={28} />}
      </div>
      <h2 className="text-xl font-semibold">{ok ? 'Email verified' : 'Verification failed'}</h2>
      <p className="mt-2 text-sm text-slate-500">{ok ? 'Your account is active. You can sign in now.' : 'This link is invalid or has expired. Request a new one from the sign in page.'}</p>
      <Link to="/login" className="mt-5 inline-block font-medium text-brand-600 hover:underline">Go to sign in</Link>
    </div>
  )
}
