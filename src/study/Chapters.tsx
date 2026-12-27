import { Mark } from '../ui/Logo.tsx'

const CHAPTERS = [['./case-study.html', 'Three maps'], ['./next-door.html', 'Next door']] as const

/** One header for the whole study, so that its pages read as one. */
export function StudyHeader({ here }: { here: (typeof CHAPTERS)[number][1] }) {
  return (
    <header className="top">
      <a className="home" href="./" aria-label="Dial Stroll, open the atlas"><Mark size={24} /><span className="logo">Dial <span>Stroll</span></span></a>
      <nav aria-label="Case study">
        {CHAPTERS.map(([href, name]) => <a key={name} href={href} aria-current={name === here ? 'page' : undefined}>{name}</a>)}
        <a href="./">Atlas</a>
      </nav>
    </header>
  )
}
