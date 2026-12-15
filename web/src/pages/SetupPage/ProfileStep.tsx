import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { showAccent } from '../../lib/theme.ts'
import ProfileForm, { type ProfileDraft } from '../../views/profiles/ProfileForm.tsx'
import { StepHeader } from '../SetupParts.tsx'
import styles from '../SetupPage.module.css'

interface ProfileStepProps {
  step: number
  total: number
  profile: ProfileDraft | null
  onBack: () => void
  onSave: (next: ProfileDraft) => Promise<void>
}

// The household admin's profile.
const ProfileStep = ({ step, total, profile, onBack, onSave }: ProfileStepProps) => {
  const { t } = useTranslation()
  // The colour being picked is the app's at once; leaving without saving it puts back the one saved, or none.
  const saved = profile?.color ?? null
  useEffect(() => () => showAccent(saved), [saved])
  return (
    <div className={styles.form}>
      <StepHeader step={step} total={total} title={t('setup.profile.title')} intro={t('setup.profile.intro')} />
      <ProfileForm
        initial={profile ?? undefined}
        withHandle={{}}
        className={styles.profileForm}
        submitLabel={
          <>
            {t('common.continue')}
            <ArrowRight size={16} aria-hidden="true" />
          </>
        }
        cancelLabel={
          <>
            <ArrowLeft size={16} aria-hidden="true" />
            {t('common.back')}
          </>
        }
        onCancel={onBack}
        onSave={onSave}
        onColor={showAccent}
      />
    </div>
  )
}

export default ProfileStep
