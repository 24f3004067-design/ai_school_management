import { Link } from 'react-router-dom'
import { LuGraduationCap } from 'react-icons/lu'

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
        <LuGraduationCap className="h-5 w-5" />
      </span>
      <span className="text-lg font-bold text-slate-900">AI School OS</span>
    </Link>
  )
}
