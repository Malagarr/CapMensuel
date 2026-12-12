import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = {
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth }),
}))

const { GET } = await import('@/app/auth/confirm/route')

function request(path: string) {
  return new NextRequest(new URL(path, 'https://budget.exemple.fr'))
}

beforeEach(() => {
  auth.verifyOtp.mockReset().mockResolvedValue({ error: null })
  auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null })
})

describe('/auth/confirm', () => {
  it('valide un lien token_hash', async () => {
    const response = await GET(request('/auth/confirm?token_hash=th&type=email&next=/bienvenue'))

    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: 'email', token_hash: 'th' })
    expect(response.headers.get('location')).toBe('https://budget.exemple.fr/bienvenue')
  })

  it("accepte aussi un lien « code » (modèle d'e-mail Supabase par défaut)", async () => {
    // Le modèle par défaut, {{ .ConfirmationURL }}, renvoie ici avec ?code=…
    // et non ?token_hash=… : le lien était rejeté comme « incomplet ».
    const response = await GET(request('/auth/confirm?next=/bienvenue&code=abc'))

    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc')
    expect(response.headers.get('location')).toBe('https://budget.exemple.fr/bienvenue')
  })

  it('signale un lien expiré renvoyé en erreur par Supabase', async () => {
    const response = await GET(
      request('/auth/confirm?error=access_denied&error_code=otp_expired&error_description=x'),
    )

    expect(response.headers.get('location')).toBe(
      'https://budget.exemple.fr/connexion?erreur=lien_expire',
    )
  })

  it('signale un lien incomplet', async () => {
    const response = await GET(request('/auth/confirm'))

    expect(response.headers.get('location')).toBe(
      'https://budget.exemple.fr/connexion?erreur=lien_invalide',
    )
  })
})
