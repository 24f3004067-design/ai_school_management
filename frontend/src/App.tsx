
import { Link } from "react-router-dom";

function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">

      {/* Navbar */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-slate-800">
        <h1 className="text-2xl font-bold text-blue-400">
          SchoolOS
        </h1>

        <div className="flex items-center gap-4">
          <Link
            to="/login"
            className="px-5 py-2 rounded-lg hover:bg-slate-800"
          >
            Login
          </Link>

          <Link
            to="/register"
            className="px-5 py-2 bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Register
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-7xl mx-auto px-8 py-24 grid md:grid-cols-2 gap-12 items-center">

        <div>
          <p className="text-blue-400 font-semibold mb-4">
            SMART SCHOOL MANAGEMENT
          </p>

          <h2 className="text-5xl font-bold leading-tight">
            Manage Your School
            <span className="text-blue-400"> Smarter.</span>
          </h2>

          <p className="text-slate-400 mt-6 text-lg">
            One platform to manage students, teachers,
            attendance, examinations and school activities.
            Powered by intelligent AI.
          </p>

          <div className="flex gap-4 mt-8">
            <Link
              to="/register"
              className="bg-blue-600 px-7 py-3 rounded-lg font-semibold hover:bg-blue-700"
            >
              Get Started
            </Link>

            <Link
              to="/login"
              className="border border-slate-600 px-7 py-3 rounded-lg hover:bg-slate-800"
            >
              Login
            </Link>
          </div>
        </div>

        {/* Dashboard Preview */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-2xl">
          <h3 className="text-xl font-semibold mb-6">
            School Dashboard
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-800 p-5 rounded-xl">
              <p className="text-slate-400">Students</p>
              <h2 className="text-3xl font-bold mt-2">1,250</h2>
            </div>

            <div className="bg-slate-800 p-5 rounded-xl">
              <p className="text-slate-400">Teachers</p>
              <h2 className="text-3xl font-bold mt-2">85</h2>
            </div>

            <div className="bg-slate-800 p-5 rounded-xl">
              <p className="text-slate-400">Attendance</p>
              <h2 className="text-3xl font-bold mt-2">94%</h2>
            </div>

            <div className="bg-slate-800 p-5 rounded-xl">
              <p className="text-slate-400">Classes</p>
              <h2 className="text-3xl font-bold mt-2">32</h2>
            </div>
          </div>

          <div className="mt-5 bg-blue-600/10 border border-blue-500/30 p-5 rounded-xl">
            <p className="text-blue-400 font-semibold">
              AI School Assistant
            </p>
            <p className="text-slate-300 mt-2">
              Your school data, simplified with AI.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-slate-900 py-20 px-8">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-3xl font-bold text-center">
            Everything Your School Needs
          </h2>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-12">
            {[
              ["Student Management", "Manage student records and profiles."],
              ["Attendance", "Track daily student attendance."],
              ["Examinations", "Manage exams, marks and report cards."],
              ["AI Assistant", "Get intelligent school insights."]
            ].map(([title, description]) => (
              <div
                key={title}
                className="bg-slate-800 p-6 rounded-xl border border-slate-700"
              >
                <h3 className="font-semibold text-lg text-blue-400">
                  {title}
                </h3>
                <p className="text-slate-400 mt-3">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="text-center py-8 text-slate-500">
        © 2026 SchoolOS. All rights reserved.
      </footer>

    </div>
  );
}

export default App;
