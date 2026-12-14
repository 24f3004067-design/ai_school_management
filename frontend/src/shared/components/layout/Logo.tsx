import { Link } from 'react-router-dom'
import { GraduationCap } from 'lucide-react'

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
        <GraduationCap className="h-5 w-5" />
      </span>
      <span className={`text-lg font-bold ${light ? 'text-white' : 'text-slate-900'}`}>
        EduAI
      </span>
    </Link>
  )
}
