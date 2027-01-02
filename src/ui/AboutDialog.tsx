import { useEffect, useRef } from 'react'

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close() }} aria-labelledby="about-title">
      <div className="body">
        <header><h1 id="about-title">About Dial Stroll</h1><button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></header>
        <p>An atlas of the streets where luxury watches are sold, and a study of how to show such places on a map. It runs entirely in your browser.</p>
        <h2>Where the shops come from</h2>
        <p>The shops were collected by <a href="https://www.alltheplaces.xyz/" target="_blank" rel="noreferrer noopener">All the Places</a> on 26 December 2026 and released under CC0. Shops named as “reported” come from Overture Maps, and nobody has checked them. Not affiliated with any of the brands.</p>
        <h2>Where the map comes from</h2>
        <p>The world is Natural Earth. When you zoom in, your browser loads streets and buildings from OpenFreeMap, made from OpenStreetMap data.</p>
        <footer>
          <a href="./case-study.html">Read the case study</a>
          <a href="https://github.com/datawarsaw/dial-stroll" target="_blank" rel="noreferrer noopener">See the code</a>
          <a href="https://wds.quest/dial-stroll/" target="_blank" rel="noreferrer noopener">A Warsaw Digital Studio project</a>
          {import.meta.env.PROD && <a href="./data/watches.geojson" download>Download the shops</a>}
          {import.meta.env.PROD && <a href="./third-party-licences.txt" target="_blank" rel="noreferrer">Licences of the parts</a>}
          {import.meta.env.PROD && <a href="./NOTICE.txt" target="_blank" rel="noreferrer">Credits and notice</a>}
        </footer>
      </div>
    </dialog>
  )
}
