import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
export default function ThemeToggle() {
  const [dark,setDark]=useState(()=>localStorage.getItem('northstar-theme')==='dark')
  useEffect(()=>{document.documentElement.classList.toggle('dark',dark);localStorage.setItem('northstar-theme',dark?'dark':'light')},[dark])
  return <button type="button" onClick={()=>setDark(v=>!v)} className="theme-toggle" title={dark?'Switch to light mode':'Switch to dark mode'} aria-label={dark?'Switch to light mode':'Switch to dark mode'}>{dark?<Sun size={17}/>:<Moon size={17}/>}</button>
}
