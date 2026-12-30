import { useEffect, useState } from 'react'
import JoinPage, { CODE_LINK } from '../pages/JoinPage.tsx'

const linkCode = () => CODE_LINK.exec(window.location.hash)?.[1] ?? null

// A code's link (#/code/…), as the e-mail of an invitation brings it: also on a device already signed in. A device
// holds several accounts (« Qui lit ? »), so the new one joins the others there.
export const useCodeLink = () => {
  const [code, setCode] = useState(linkCode)
  // A link pasted into a tab already open on Hodi changes the address without loading the page again.
  useEffect(() => {
    const changed = () => setCode(linkCode())
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  return code
}

// « J'ai un code » over the signed-in app: back returns to it, and once done the app opens again on the new account's
// profile, or on « Qui lit ? » for an account that signs in with its app's code.
const CodeLinkJoin = ({ code }: { code: string }) => {
  const leave = () => {
    window.history.replaceState(null, '', '/')
    window.location.reload()
  }
  return <JoinPage initialCode={code} onBack={leave} onDone={leave} />
}

export default CodeLinkJoin
