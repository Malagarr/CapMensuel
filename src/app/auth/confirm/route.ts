import { NextResponse, type NextRequest } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'

import { createClient } from '@/lib/supabase/server'

/**
 * Point d'arrivée des liens envoyés par e-mail :
 * confirmation d'inscription, réinitialisation de mot de passe, invitation.
 *
 * Supabase ajoute au lien un « token_hash » à usage unique, échangé ici contre
 * une session déposée dans les cookies.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl

  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = searchParams.get('next')

  // On n'accepte qu'un chemin interne : « next » vient de l'URL et pourrait
  // sinon rediriger vers un site tiers après authentification.
  const destination =
    next && next.startsWith('/') && !next.startsWith('//') ? next : '/tableau-de-bord'

  // Supabase signale lui-même un lien expiré ou déjà utilisé par ces paramètres.
  if (searchParams.get('error') || searchParams.get('error_code')) {
    return NextResponse.redirect(new URL('/connexion?erreur=lien_expire', origin))
  }

  const supabase = await createClient()

  // Deux formats de lien coexistent :
  //  - ?token_hash=…&type=… : modèle d'e-mail personnalisé (recommandé, car il
  //    fonctionne même si le lien est ouvert dans un autre navigateur que
  //    celui de l'inscription, typiquement l'application installée) ;
  //  - ?code=… : modèle d'e-mail par défaut de Supabase. Il n'était pas pris
  //    en charge, et chaque lien était rejeté comme « incomplet ».
  const code = searchParams.get('code')
  let error: unknown = null

  if (tokenHash && type) {
    ;({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }))
  } else if (code) {
    ;({ error } = await supabase.auth.exchangeCodeForSession(code))
  } else {
    return NextResponse.redirect(new URL('/connexion?erreur=lien_invalide', origin))
  }

  if (error) {
    return NextResponse.redirect(new URL('/connexion?erreur=lien_expire', origin))
  }

  return NextResponse.redirect(new URL(destination, origin))
}
