import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Le client Supabase est simulé : on contrôle l'utilisateur renvoyé par
 * getUser() et les cookies que Supabase demande d'écrire (rafraîchissement).
 */
const mockState: {
  user: { id: string } | null
  refreshedCookies: { name: string; value: string; options?: object }[]
} = { user: null, refreshedCookies: [] }

vi.mock('@supabase/ssr', () => ({
  createServerClient: (
    _url: string,
    _key: string,
    { cookies }: { cookies: { setAll: (c: typeof mockState.refreshedCookies) => void } },
  ) => ({
    auth: {
      getUser: async () => {
        if (mockState.refreshedCookies.length > 0) cookies.setAll(mockState.refreshedCookies)
        return { data: { user: mockState.user }, error: null }
      },
    },
  }),
}))

vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abcdefgh.supabase.co')
vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'cle-anonyme-de-test-suffisamment-longue')

const { updateSession } = await import('@/lib/supabase/middleware')

function request(path: string) {
  return new NextRequest(new URL(path, 'https://budget.exemple.fr'))
}

beforeEach(() => {
  mockState.user = null
  mockState.refreshedCookies = []
})

describe('updateSession', () => {
  it('conserve les cookies rafraîchis quand il redirige un utilisateur connecté', async () => {
    mockState.user = { id: 'u1' }
    mockState.refreshedCookies = [{ name: 'sb-abcdefgh-auth-token', value: 'nouveau-jeton' }]

    const response = await updateSession(request('/connexion'))

    expect(response.headers.get('location')).toBe('https://budget.exemple.fr/tableau-de-bord')
    expect(response.cookies.get('sb-abcdefgh-auth-token')?.value).toBe('nouveau-jeton')
  })

  it('conserve les cookies posés par Supabase quand il redirige vers la connexion', async () => {
    // Session invalide : Supabase efface ses cookies. Il faut transmettre cet
    // effacement au navigateur, sinon il renverra indéfiniment un jeton mort.
    mockState.refreshedCookies = [{ name: 'sb-abcdefgh-auth-token', value: '' }]

    const response = await updateSession(request('/operations'))

    expect(response.headers.get('location')).toBe(
      'https://budget.exemple.fr/connexion?suivant=%2Foperations',
    )
    expect(response.cookies.get('sb-abcdefgh-auth-token')?.value).toBe('')
  })

  it("envoie l'utilisateur connecté de l'accueil vers son tableau de bord", async () => {
    // L'application installée (PWA) démarre sur « / » : sans cela, elle affiche
    // la page de présentation comme si l'utilisateur était déconnecté.
    mockState.user = { id: 'u1' }

    const response = await updateSession(request('/'))

    expect(response.headers.get('location')).toBe('https://budget.exemple.fr/tableau-de-bord')
  })

  it("laisse la page d'accueil aux visiteurs non connectés", async () => {
    const response = await updateSession(request('/'))

    expect(response.headers.get('location')).toBeNull()
  })

  it("redirige un code d'authentification arrivé sur l'accueil vers /auth/callback", async () => {
    // Supabase renvoie sur la « Site URL » quand l'adresse de retour demandée
    // n'est pas dans la liste autorisée : le code ne doit pas être perdu.
    const response = await updateSession(request('/?code=abc123'))

    expect(response.headers.get('location')).toBe(
      'https://budget.exemple.fr/auth/callback?code=abc123',
    )
  })
})
