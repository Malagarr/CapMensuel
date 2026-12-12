import { describe, expect, it, vi } from 'vitest'

const signOut = vi.fn().mockResolvedValue({ error: null })

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { signOut } }),
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

const { signOutAction } = await import('@/app/(auth)/actions')

describe('signOutAction', () => {
  it("ne ferme que la session de l'appareil courant", async () => {
    await signOutAction()

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
