import { Languages } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from '../../ui/Button.tsx'
import Menu, { MenuItem } from '../../ui/Menu.tsx'
import styles from './Catalogue.module.css'

interface LanguageMenuProps {
  // The languages the sources write in, by name; null for every one of them.
  languages: { code: string; name: string }[]
  value: string | null
  onChange: (code: string | null) => void
  // Another place's class, for its layout.
  className?: string
}

// « Toutes les langues » or one of the languages the catalogue's sources are in, whichever they are.
const LanguageMenu = ({ languages, value, onChange, className }: LanguageMenuProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const current = languages.find(language => language.code === value)?.name ?? t('catalogue.language.all')
  const choose = (code: string | null) => {
    setOpen(false)
    onChange(code)
  }
  return (
    <span className={className ? `${styles.sort} ${className}` : styles.sort}>
      <Button
        icon={Languages}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('catalogue.language.label', { language: current })}
        onClick={() => setOpen(!open)}
      >
        {current}
      </Button>
      <Menu open={open} onClose={() => setOpen(false)} label={t('catalogue.language.title')} align="end">
        <MenuItem checked={value === null} onClick={() => choose(null)}>
          {t('catalogue.language.all')}
        </MenuItem>
        {languages.map(language => (
          <MenuItem key={language.code} checked={language.code === value} onClick={() => choose(language.code)}>
            {language.name}
          </MenuItem>
        ))}
      </Menu>
    </span>
  )
}

export default LanguageMenu
