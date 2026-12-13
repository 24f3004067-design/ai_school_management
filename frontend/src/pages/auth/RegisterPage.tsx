
import { Form, Link, useActionData, useNavigation } from "react-router-dom";

export function RegisterPage() {
  const actionData = useActionData() as { error?: string } | undefined;
  const navigation = useNavigation();

  const isSubmitting = navigation.state === "submitting";

  return (
    <section className="relative flex min-h-screen items-center justify-center bg-slate-50 px-5">

      {/* Back to Home */}
      <Link
        to="/"
        className="absolute right-6 top-6 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:-translate-x-1 hover:border-blue-300 hover:text-blue-600"
      >
        ← Back
      </Link>

      <Form
        method="post"
        className="w-full max-w-sm animate-[fadeIn_0.6s_ease-out] rounded-2xl border border-slate-200 bg-white p-7 shadow-lg transition-all duration-300 hover:shadow-xl"
      >
        <div className="mb-7 text-center">
          <h1 className="text-3xl font-bold text-slate-900">
            Create Account
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Join SchoolOS today
          </p>
        </div>

        {actionData?.error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {actionData.error}
          </p>
        )}

        <div className="space-y-4">
          <input
            name="username"
            required
            maxLength={100}
            placeholder="Username"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          <input
            name="email"
            type="email"
            required
            placeholder="Email address"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          <input
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={72}
            placeholder="Password"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-6 w-full rounded-lg bg-blue-600 py-3 font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-blue-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Creating account..." : "Create Account"}
        </button>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-800">
            Login
          </Link>
        </p>
      </Form>
    </section>
  );
}
