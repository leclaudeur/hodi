import { useEffect } from 'react'
import { showAccent } from '../lib/theme.ts'
import { JoinAiStep, JoinDoneStep } from './JoinLastSteps.tsx'
import { SetupFrame } from './SetupParts.tsx'
import { AccountStep, CodeStep, ResetStep, WhoStep } from './JoinSteps.tsx'
import { type Join, useJoin } from './use-join.ts'

interface JoinPageProps {
  // From a link (#/code/<digits>): the code typed already, checked at once.
  initialCode?: string
  // Back to the Connexion page.
  onBack: () => void
  // The account is made and this device signed in with it, on its profile.
  // signedIn false: the account asks for its app's code, so the device signs in on Connexion.
  onDone: (signedIn: boolean) => void
}

// The link a code comes with: the Connexion page opens on "Entre le code", filled in.
export const CODE_LINK = /^#\/code\/([A-HJKMNP-Z2-9]{8})$/

// The step shown, once the code is known.
const stepContent = (join: Join, onBack: () => void) => {
  const { step, use } = join
  if (step === 'code' || !use) return <CodeStep join={join} onBack={onBack} />
  if (use.kind === 'reset') return <ResetStep join={join} use={use} />
  if (step === 'account') return <AccountStep join={join} use={use} />
  if (step === 'who') return <WhoStep join={join} />
  if (step === 'ai') return <JoinAiStep join={join} use={use} />
  return <JoinDoneStep join={join} use={use} />
}

// "J'ai un code": the code an adult gave, then the person's own account, the same steps as the first install. An
// invitation adds them as a new adult (account, "Et toi, c'est qui ?", AI, "Tout est prêt"); a code for a profile hands
// them that profile ("Ton profil t'attend", AI, "Tout est prêt"). The admin's code for an adult who forgot their
// password opens "Nouveau mot de passe".
const JoinPage = ({ initialCode = '', onBack, onDone }: JoinPageProps) => {
  const join = useJoin(initialCode, onDone)
  // Back on Connexion, or in the app with the profile's own colour: the default one meanwhile.
  useEffect(() => () => showAccent(null), [])
  // The colour picked on "who" stays the app's for the steps after it, as in the first install. On "who" itself, the
  // form shows the one ticked.
  const color = join.answers.profile?.color ?? null
  useEffect(() => {
    if (join.step !== 'who') showAccent(color)
  }, [color, join.step])
  return <SetupFrame>{stepContent(join, onBack)}</SetupFrame>
}

export default JoinPage
